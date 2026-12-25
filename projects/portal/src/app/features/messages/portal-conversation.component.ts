import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { filter, map, Subscription, timer } from 'rxjs';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { portalErrorMessage } from '@portal/app/core/errors/portal-errors';
import { formatPortalDate, formatPortalTime, formatPortalWeekday } from '@portal/app/shared/format/portal-date';
import { PortalErrorState, PortalSkeleton } from '@portal/app/shared/ui/portal-states.component';
import { PortalEmergencyBand } from './portal-emergency-band.component';
import { PortalMessageAttachments } from './portal-message-attachments.component';
import { PortalMessageDraft } from './portal-message-draft';
import { PortalMessageFileComponent } from './portal-message-file.component';
import { PortalConversationDetail, PortalConversationEntry, PortalMessagesApi } from './portal-messages.api';
import { closedClinicNotice, conversationTitle, groupEntriesByDay, mergeEntries, PORTAL_MESSAGE_ERRORS, PORTAL_MESSAGE_FILE_ACCEPT, PORTAL_MESSAGE_TEXT_MAX, replyExpectation } from './portal-messages.format';
import { PortalMessagingState } from './portal-messaging.state';

/** Yazışma açıkken yeni yanıt bu aralıkla yoklanır; sekme gizliyken atlanır. */
const REFRESH_INTERVAL_MS = 20_000;

/**
 * Hasta sahibinin bir yazışması (ADR-060): tam ekran baloncuklar, sabit acil uyarısı ve yazma kutusu. Kapanmış yazışmaya yazılınca sunucu
 * onu yeniden açar ya da (7 günü geçtiyse) yenisini başlatır; yanıtın kimliği farklıysa o yazışmaya geçilir. "Görüldü" bilgisi gösterilmez.
 */
@Component({
    selector: 'portal-conversation',
    standalone: true,
    imports: [RouterLink, PortalEmergencyBand, PortalErrorState, PortalMessageAttachments, PortalMessageFileComponent, PortalSkeleton],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './portal-conversation.component.html',
    styleUrls: ['./portal-conversation.component.scss', './portal-conversation-entries.scss']
})
export class PortalConversationComponent {
    protected readonly session = inject(PortalSessionService);
    protected readonly messaging = inject(PortalMessagingState);
    private readonly api = inject(PortalMessagesApi);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);
    private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

    protected readonly accept = PORTAL_MESSAGE_FILE_ACCEPT;
    protected readonly textMax = PORTAL_MESSAGE_TEXT_MAX;
    protected readonly time = formatPortalTime;

    private readonly conversationId = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('conversationId') ?? '')), { requireSync: true });
    readonly draft = new PortalMessageDraft();
    readonly detail = signal<PortalConversationDetail | null>(null);
    readonly entries = signal<readonly PortalConversationEntry[]>([]);
    readonly hasEarlier = signal(false);
    readonly loadingEarlier = signal(false);
    readonly loadError = signal<string | null>(null);
    readonly sending = signal(false);
    readonly sendError = signal<string | null>(null);

    readonly title = computed(() => (this.detail() ? conversationTitle(this.detail()!.conversation) : 'Yazışma'));
    readonly days = computed(() => groupEntriesByDay(this.entries(), new Date()));
    readonly expectation = computed(() => replyExpectation(this.messaging.status(), new Date()));

    private request: Subscription | null = null;
    private readSequence = 0;
    /** Kullanıcı yazışmanın sonunda: yeni mesajda ve fotoğraf çizilince sonda kalınır. */
    private atEnd = true;

    constructor() {
        effect(() => {
            this.conversationId();
            this.session.activeLink();
            untracked(() => {
                this.detail.set(null);
                this.entries.set([]);
                this.readSequence = 0;
                this.atEnd = true;
                this.load();
            });
        });
        timer(REFRESH_INTERVAL_MS, REFRESH_INTERVAL_MS)
            .pipe(
                filter(() => !document.hidden && !this.sending()),
                takeUntilDestroyed()
            )
            .subscribe(() => this.load());
        this.destroyRef.onDestroy(() => this.request?.unsubscribe());
    }

    load(): void {
        const linkId = this.session.activeLink()?.linkId;

        if (!linkId) {
            return;
        }

        this.messaging.refresh(linkId);
        this.request?.unsubscribe();
        this.loadError.set(null);
        this.request = this.api.conversation(linkId, this.conversationId()).subscribe({
            next: (detail) => this.apply(linkId, detail),
            // Arka plan yenilemesi başarısızsa ekrandaki yazışma kalır.
            error: (err: unknown) => !this.detail() && this.loadError.set(portalErrorMessage(err, PORTAL_MESSAGE_ERRORS))
        });
    }

    loadEarlier(): void {
        const linkId = this.session.activeLink()?.linkId;
        const id = this.conversationId();
        const first = this.entries()[0];

        if (!linkId || !first || this.loadingEarlier()) {
            return;
        }

        this.loadingEarlier.set(true);
        this.api
            .conversation(linkId, id, first.sequence)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (page) => {
                    this.loadingEarlier.set(false);

                    if (id === this.conversationId()) {
                        const box = this.scroller().nativeElement;
                        const fromBottom = box.scrollHeight - box.scrollTop;

                        this.entries.update((current) => mergeEntries(page.entries, current));
                        this.hasEarlier.set(page.hasEarlier);
                        // Okunan yer kaymaz: eski mesajlar üste eklenir.
                        setTimeout(() => (box.scrollTop = box.scrollHeight - fromBottom));
                    }
                },
                error: (err: unknown) => {
                    this.loadingEarlier.set(false);
                    this.sendError.set(portalErrorMessage(err, PORTAL_MESSAGE_ERRORS));
                }
            });
    }

    send(): void {
        const linkId = this.session.activeLink()?.linkId;
        const conversationId = this.conversationId();

        if (!linkId || this.draft.isEmpty() || this.sending()) {
            return;
        }

        this.sending.set(true);
        this.sendError.set(null);
        this.request?.unsubscribe();
        this.api
            .send(linkId, { conversationId }, this.draft.requestId, this.draft.text(), this.draft.files())
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (detail) => {
                    this.sending.set(false);
                    this.draft.clear();

                    if (detail.conversation.id === conversationId) {
                        this.apply(linkId, detail, true);
                    } else {
                        void this.router.navigate(['/messages', detail.conversation.id], { replaceUrl: true });
                    }
                },
                error: (err: unknown) => {
                    this.sending.set(false);
                    this.sendError.set(portalErrorMessage(err, PORTAL_MESSAGE_ERRORS));
                    this.messaging.refresh(linkId);
                }
            });
    }

    onScroll(): void {
        const box = this.scroller().nativeElement;

        this.atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    }

    keepAtEnd(): void {
        if (this.atEnd) {
            const box = this.scroller().nativeElement;

            box.scrollTop = box.scrollHeight;
        }
    }

    /** "Pazartesi, 28 Aralık 2026 · 16:30" */
    when(utc: string | null): string {
        return utc ? `${formatPortalWeekday(utc)}, ${formatPortalDate(utc)} · ${formatPortalTime(utc)}` : '';
    }

    afterHours(entry: PortalConversationEntry): string {
        return closedClinicNotice(entry.eventAtUtc, entry.createdAtUtc);
    }

    private apply(linkId: string, detail: PortalConversationDetail, own = false): void {
        const merged = mergeEntries(this.entries(), detail.entries);

        this.detail.set(detail);
        this.entries.set(merged);

        if (merged.length === detail.entries.length) {
            this.hasEarlier.set(detail.hasEarlier);
        }

        this.atEnd ||= own;
        setTimeout(() => this.keepAtEnd());

        if (detail.lastSequence > this.readSequence) {
            this.readSequence = detail.lastSequence;
            this.api.markRead(linkId, detail.conversation.id, detail.lastSequence).subscribe({ next: () => this.messaging.refresh(linkId), error: () => (this.readSequence = 0) });
        }
    }
}
