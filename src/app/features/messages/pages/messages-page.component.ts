import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, OnInit, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { filter, finalize, type Observable, type Subscription, timer } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { APPOINTMENTS_CREATE_CLAIM, CLIENT_CONTACT_NOTES_CREATE_CLAIM, CLINICS_UPDATE_CLAIM, MESSAGES_REPLY_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { MESSAGES_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ConversationThreadComponent } from '@/app/entities/messaging/components/conversation-thread.component';
import { emptyMessageDraft, MessageComposerComponent } from '@/app/entities/messaging/components/message-composer.component';
import { MessagingSettingsSwitchesComponent } from '@/app/entities/messaging/components/messaging-settings-switches.component';
import type { ConversationDetail, ConversationEntry, ConversationFilter, ConversationListItem, ConversationStatus, MessageDraft } from '@/app/entities/messaging/models/messaging.model';
import { type MessagingError, MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { MessagingSummaryState } from '@/app/entities/messaging/services/messaging-summary.state';
import { awaitingHeadline, awaitingLabel, mergeEntries } from '@/app/entities/messaging/utils/messaging.utils';
import { NotificationService } from '@/app/entities/notification/notification.service';
import { petAgeLabel } from '@/app/entities/patient/utils/pet-card.utils';
import { ConversationActionPopoverComponent } from '@/app/features/messages/components/conversation-action-popover.component';
import { ConversationInfoComponent } from '@/app/features/messages/components/conversation-info.component';
import { ConversationListComponent } from '@/app/features/messages/components/conversation-list.component';
import { NewMessageDialogComponent } from '@/app/features/messages/components/new-message-dialog.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { joinPresent } from '@/app/shared/utils/labels.utils';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';

/** Sayfa açıkken yeni mesajlar bu aralıkla yoklanır (panelin öbür sayaçları 60 sn); sekme gizliyken atlanır. */
const REFRESH_INTERVAL_MS = 20_000;
const PAGE_SIZE = 50;
/** Sunucu bu sayıdan büyük sayfa vermez; "daha fazla" yüklenmiş liste yenilenirken en çok bu kadar satır tazelenir. */
const MAX_PAGE_SIZE = 100;

/** Konuşma başkası tarafından değiştirildi: güncel hâli yeniden yüklenir, kullanıcı ne olduğunu iletiden okur. */
const STALE_CODES: ReadonlySet<string> = new Set(['Messaging.NewMessageArrived', 'Messaging.ConversationClosed', 'Messaging.ConcurrencyConflict', 'Messaging.PetAlreadyLinked', 'Messaging.Disabled']);

/**
 * Mesajlar masası (ADR-060, seçenek B): solda ortak yanıt sırası, ortada yazışma ve yazma kutusu, sağda hastanın fişi. Dar ekranda fiş
 * başlığın altında katlanır; telefonda liste ve konuşma ayrı ekrandır. Seçili konuşma adrestedir (`?conversation=`): geri tuşu listeye döner,
 * bildirim ve görüşme defteri doğrudan konuşmayı açar.
 */
@Component({
    selector: 'app-messages-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        ButtonModule,
        AppErrorStateComponent,
        AppPageHeaderComponent,
        ConversationActionPopoverComponent,
        ConversationInfoComponent,
        ConversationListComponent,
        ConversationThreadComponent,
        MessageComposerComponent,
        MessagingSettingsSwitchesComponent,
        NewMessageDialogComponent
    ],
    templateUrl: './messages-page.component.html',
    styleUrl: './messages-page.component.scss',
    host: { '[class.has-conversation]': '!!selectedId()' }
})
export class MessagesPageComponent implements OnInit {
    private readonly service = inject(MessagingService);
    private readonly summaryState = inject(MessagingSummaryState);
    private readonly notifications = inject(NotificationService);
    private readonly auth = inject(AuthService);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    readonly ro = inject(TenantReadOnlyContextService);
    private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
    private readonly popover = viewChild(ConversationActionPopoverComponent);

    readonly clinicId = this.auth.getClinicId()?.trim() ?? '';
    private readonly hasReplyClaim = this.auth.hasOperationClaim(MESSAGES_REPLY_CLAIM);
    readonly canReply = computed(() => this.hasReplyClaim && !this.ro.mutationBlocked());
    readonly canCreateAppointment = computed(() => this.canReply() && this.auth.hasOperationClaim(APPOINTMENTS_CREATE_CLAIM));
    readonly canFollowUp = computed(() => this.canReply() && this.auth.hasOperationClaim(CLIENT_CONTACT_NOTES_CREATE_CLAIM));
    readonly canChangeSettings = computed(() => this.auth.hasOperationClaim(CLINICS_UPDATE_CLAIM) && !this.ro.mutationBlocked());

    private readonly query = toSignal(this.route.queryParamMap.pipe(takeUntilDestroyed()), { requireSync: true });
    readonly selectedId = computed(() => this.query().get('conversation')?.trim() || null);
    readonly newClientId = computed(() => this.query().get('clientId')?.trim() || null);
    readonly newPetId = computed(() => this.query().get('petId')?.trim() || null);
    readonly newMessageOpen = signal(false);

    readonly summary = this.summaryState.summary;
    readonly now = signal(new Date());
    readonly status = signal<ConversationStatus>('Open');
    readonly filter = signal<ConversationFilter>('All');
    readonly search = signal('');
    readonly items = signal<ConversationListItem[]>([]);
    readonly total = signal(0);
    readonly listLoading = signal(true);
    readonly listError = signal<string | null>(null);

    readonly detail = signal<ConversationDetail | null>(null);
    readonly entries = signal<ConversationEntry[]>([]);
    readonly hasEarlier = signal(false);
    readonly loadingEarlier = signal(false);
    readonly detailError = signal<string | null>(null);
    readonly sending = signal(false);
    readonly sendError = signal<string | null>(null);
    /** Devretme, kapatma, bağlama gibi eylemlerin hatası; eylem düğmelerinin üstünde. */
    readonly actionError = signal<string | null>(null);
    readonly acting = signal(false);
    readonly infoOpen = signal(false);
    readonly myName = signal('');

    /** Yazılıp gönderilmemiş mesajlar konuşma başına durur; başka konuşmaya bakınca kaybolmaz. */
    private readonly drafts = signal<Readonly<Record<string, MessageDraft>>>({});
    readonly draft = computed(() => this.drafts()[this.selectedId() ?? ''] ?? emptyMessageDraft());

    readonly headline = computed(() => {
        const s = this.summary();

        return s?.isEnabled ? awaitingHeadline(s.awaitingClinicCount, s.oldestAwaitingSinceUtc, this.now()) : '';
    });
    /** Hiç konuşma yok: liste yerine açıklama ve anahtarlar. */
    readonly isEmpty = computed(() => !this.listLoading() && !this.listError() && !this.selectedId() && this.items().length === 0 && this.status() === 'Open' && this.filter() === 'All' && !this.search().trim() && this.closedCount() === 0);
    private readonly closedCount = signal<number | null>(null);
    readonly signature = computed(() => (this.myName() ? `${this.myName()} olarak yazıyorsunuz` : ''));
    readonly petLine = computed(() => {
        const d = this.detail();

        return d ? joinPresent([d.conversation.speciesName, d.petBreed, petAgeLabel(d.petBirthDate)], ' · ') : '';
    });
    readonly clientLine = computed(() => {
        const d = this.detail();

        return d ? joinPresent([d.conversation.clientName, formatClientPhoneForDisplay(d.clientPhone)], ' · ') : '';
    });
    readonly stateText = computed(() => {
        const c = this.detail()?.conversation;

        return !c ? '' : c.status === 'Closed' ? 'Kapandı' : c.turn === 'Clinic' ? awaitingLabel(c.awaitingSinceUtc, this.now()) : 'Hasta sahibi bekleniyor';
    });
    readonly isAwaiting = computed(() => this.detail()?.conversation.status === 'Open' && this.detail()?.conversation.turn === 'Clinic');

    private listRequest: Subscription | null = null;
    private detailRequest: Subscription | null = null;
    /** Arka plan yenilemesi, sonra başlamış bir işlemin sonucunu ezmesin. */
    private revision = 0;

    constructor() {
        effect(() => {
            const id = this.selectedId();

            untracked(() => this.openConversation(id));
        });
        effect(() => {
            this.status();
            this.filter();
            untracked(() => this.loadList('replace'));
        });
        effect(() => {
            if (this.query().get('new') === '1') {
                untracked(() => this.newMessageOpen.set(true));
            }
        });
    }

    ngOnInit(): void {
        this.summaryState.refresh();
        this.service.assignees().subscribe({ next: (people) => this.myName.set(people.find((p) => p.userId === this.auth.getUserId())?.name ?? ''), error: () => undefined });
        timer(REFRESH_INTERVAL_MS, REFRESH_INTERVAL_MS)
            .pipe(
                filter(() => !document.hidden),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe(() => this.refresh());
        this.destroyRef.onDestroy(() => {
            this.listRequest?.unsubscribe();
            this.detailRequest?.unsubscribe();
        });
    }

    select(id: string | null, replaceUrl = false): void {
        void this.router.navigate([MESSAGES_ROUTE], { queryParams: id ? { conversation: id } : {}, replaceUrl });
    }

    openLongestWaiting(): void {
        const first = this.items().find((c) => c.turn === 'Clinic');

        if (first) {
            this.select(first.id);
        }
    }

    /** Yeni mesaj penceresi kapanınca adresteki `new` ve kart bağlamı temizlenir; sayfa yenilenince pencere yeniden açılmaz. */
    onNewMessageVisible(visible: boolean): void {
        this.newMessageOpen.set(visible);

        if (!visible && this.query().get('new') === '1') {
            this.select(this.selectedId(), true);
        }
    }

    onNewMessageSent(detail: ConversationDetail): void {
        this.status.set('Open');
        this.filter.set('All');
        this.search.set('');
        this.loadList('replace');
        this.summaryState.refresh();
        this.select(detail.conversation.id);
    }

    loadList(mode: 'replace' | 'more' | 'silent'): void {
        const page = mode === 'more' ? Math.floor(this.items().length / PAGE_SIZE) + 1 : 1;
        const pageSize = mode === 'silent' ? Math.min(MAX_PAGE_SIZE, Math.max(PAGE_SIZE, this.items().length)) : PAGE_SIZE;

        this.listRequest?.unsubscribe();

        if (mode !== 'silent') {
            this.listLoading.set(true);
            this.listError.set(null);
        }

        if (mode === 'replace') {
            this.items.set([]);
            this.total.set(0);
        }

        this.listRequest = this.service
            .conversations({ status: this.status(), filter: this.filter(), search: this.search(), page, pageSize })
            .pipe(finalize(() => this.listLoading.set(false)))
            .subscribe({
                next: (r) => {
                    const fresh = new Set(r.items.map((c) => c.id));

                    // Yüz satırdan uzun listede sonraki satırlar yerinde kalır; sırası değişen satır iki kez görünmez.
                    this.items.update((current) => (mode === 'more' ? [...current.filter((c) => !fresh.has(c.id)), ...r.items] : mode === 'silent' ? [...r.items, ...current.slice(pageSize).filter((c) => !fresh.has(c.id))] : r.items));
                    this.total.set(r.total);
                    this.listError.set(null);
                    this.now.set(new Date());

                    if (this.status() === 'Open' && r.total === 0 && this.closedCount() === null) {
                        this.loadClosedCount();
                    }
                },
                error: (e: Error) => mode !== 'silent' && this.listError.set(e.message)
            });
    }

    /** Boş açık listede "Henüz yazışma yok" yalnız kapanmış konuşma da yoksa yazılır. */
    private loadClosedCount(): void {
        this.service.conversations({ status: 'Closed', filter: 'All', search: '', page: 1, pageSize: 1 }).subscribe({ next: (r) => this.closedCount.set(r.total), error: () => undefined });
    }

    loadEarlier(): void {
        const id = this.selectedId();
        const first = this.entries()[0];

        if (!id || !first || this.loadingEarlier()) {
            return;
        }

        this.loadingEarlier.set(true);
        this.service
            .earlierEntries(id, first.sequence)
            .pipe(
                finalize(() => this.loadingEarlier.set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: (page) => {
                    if (id === this.selectedId()) {
                        const box = this.scroller()?.nativeElement;
                        const fromBottom = box ? box.scrollHeight - box.scrollTop : 0;

                        this.entries.update((current) => mergeEntries(page.entries, current));
                        this.hasEarlier.set(page.hasEarlier);
                        // Okunan yer kaymaz: eski mesajlar üste eklenir.
                        setTimeout(() => box && (box.scrollTop = box.scrollHeight - fromBottom));
                    }
                },
                error: (e: Error) => this.actionError.set(e.message)
            });
    }

    updateDraft(draft: MessageDraft): void {
        const id = this.selectedId();

        if (id) {
            this.drafts.update((d) => ({ ...d, [id]: draft }));
            this.sendError.set(null);
        }
    }

    send(draft: MessageDraft): void {
        const id = this.selectedId();

        if (!id || this.sending()) {
            return;
        }

        // Taslak kimliğiyle saklanır: bağlantı koparsa "Gönder" aynı mesajı ikinci kez yazmaz.
        this.updateDraft(draft);
        this.sending.set(true);
        this.track(this.service.reply(id, draft).pipe(finalize(() => this.sending.set(false))), id, this.sendError, () => this.drafts.update(({ [id]: _sent, ...rest }) => rest));
    }

    close(): void {
        const d = this.detail();

        if (d) {
            this.act(this.service.close(d.conversation.id, d.lastSequence));
        }
    }

    reopen(): void {
        const d = this.detail();

        if (d) {
            this.act(this.service.reopen(d.conversation.id));
        }
    }

    assign(userId: string): void {
        this.act(this.service.assign(this.selectedId()!, userId));
    }

    linkPet(petId: string): void {
        this.act(this.service.linkPet(this.selectedId()!, petId));
    }

    followUp(ymd: string): void {
        this.act(this.service.followUp(this.selectedId()!, ymd));
    }

    openPopover(mode: Parameters<ConversationActionPopoverComponent['open']>[0], event: Event): void {
        this.popover()?.open(mode, event);
    }

    /** Randevu formu hasta dolu açılır; kaydedilince konuşmaya eklenir ve buraya dönülür (`conversationId`). */
    createAppointment(): void {
        const c = this.detail()?.conversation;

        if (c) {
            void this.router.navigate(['/panel/appointments/new'], { queryParams: { clientId: c.clientId, ...(c.petId ? { petId: c.petId } : {}), conversationId: c.id } });
        }
    }

    private act(request: Observable<ConversationDetail>): void {
        if (this.acting()) {
            return;
        }

        this.acting.set(true);
        this.track(request.pipe(finalize(() => this.acting.set(false))), this.selectedId()!, this.actionError, () => undefined);
    }

    /** Eylem ve gönderim ortak sonucu: yanıt güncel konuşmadır; liste ve sayılar ardından tazelenir. */
    private track(request: Observable<ConversationDetail>, id: string, error: { set(message: string | null): void }, done: () => void): void {
        this.revision++;
        error.set(null);
        request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (detail) => {
                done();
                this.revision++;

                if (id === this.selectedId()) {
                    this.apply(detail);
                }

                this.afterChange();
            },
            error: (e: MessagingError) => {
                if (id === this.selectedId()) {
                    error.set(e.message);
                }

                if (e.code && STALE_CODES.has(e.code)) {
                    this.reloadDetail(id);
                    this.afterChange();
                }
            }
        });
    }

    /** Yanıtlanan ya da kapanan konuşmanın zil bildirimi sunucuda okunmuş olur; zil sayısı da beklemeden düşer. */
    private afterChange(): void {
        this.loadList('silent');
        this.summaryState.refresh();
        this.notifications.refreshUnreadCount().subscribe({ error: () => undefined });
    }

    private refresh(): void {
        this.now.set(new Date());
        this.afterChange();

        const id = this.selectedId();

        if (id && !this.sending() && !this.acting()) {
            this.reloadDetail(id);
        }
    }

    private openConversation(id: string | null): void {
        this.detailRequest?.unsubscribe();
        this.detail.set(null);
        this.entries.set([]);
        this.hasEarlier.set(false);
        this.detailError.set(null);
        this.sendError.set(null);
        this.actionError.set(null);
        this.infoOpen.set(false);

        if (id) {
            this.reloadDetail(id);
        }
    }

    reloadDetail(id: string): void {
        const revision = ++this.revision;

        this.detailRequest?.unsubscribe();
        this.detailError.set(null);
        this.detailRequest = this.service.conversation(id).subscribe({
            next: (detail) => {
                if (id === this.selectedId() && revision === this.revision) {
                    this.apply(detail);
                }
            },
            // Arka plan yenilemesi başarısızsa ekrandaki konuşma kalır.
            error: (e: Error) => id === this.selectedId() && !this.detail() && this.detailError.set(e.message)
        });
    }

    private apply(detail: ConversationDetail): void {
        const previousLast = this.entries().at(-1)?.sequence ?? null;
        const box = this.scroller()?.nativeElement;
        const atBottom = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        const merged = mergeEntries(this.entries(), detail.entries);

        this.now.set(new Date());
        this.detail.set(detail);
        this.entries.set(merged);

        if (merged.length === detail.entries.length) {
            this.hasEarlier.set(detail.hasEarlier);
        }

        const last = detail.entries.at(-1)?.sequence ?? null;

        // Yeni kayıt geldiyse ve kullanıcı yukarıda eski mesaj okumuyorsa sona inilir.
        if (last !== previousLast && (previousLast === null || atBottom)) {
            setTimeout(() => {
                const el = this.scroller()?.nativeElement;

                if (el) {
                    el.scrollTop = el.scrollHeight;
                }
            });
        }
    }
}
