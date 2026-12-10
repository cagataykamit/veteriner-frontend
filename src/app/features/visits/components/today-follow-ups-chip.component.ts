import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PopoverModule } from 'primeng/popover';
import { TextareaModule } from 'primeng/textarea';
import { finalize, type Subscription } from 'rxjs';
import type { DueFollowUpVm, DueFollowUpsVm } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { ClientContactNotesService } from '@/app/entities/client-contact-note/services/client-contact-notes.service';
import { CLIENT_CONTACT_NOTE_TEXT_MAX, clientContactChannelIcon, clientContactChannelLabel, FOLLOW_UP_QUICK_OPTIONS, followUpLabel, followUpYmd, isFollowUpDue } from '@/app/entities/client-contact-note/utils/client-contact-note.utils';
import { OPEN_ITEMS_PAGE_SIZE } from '@/app/features/visits/components/today-open-visits-chip.component';
import { clientPhoneTelHref, formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';

/** "Yine ara" seçenekleri: kapatılan aramanın sonucu yeni hatırlatma olur ("bugün" anlamsız). */
const AGAIN_OPTIONS = FOLLOW_UP_QUICK_OPTIONS.filter((o) => o.days > 0);

/**
 * Bugün "Açık işler" şeridinin "Tekrar ara" çipi (`OPEN_ITEMS_API_CONTRACT.md` madde 11): klinikte günü gelmiş, kapatılmamış görüşme
 * notu hatırlatmaları. Panel her açılışta taze yüklenir; satırdan müşteri kartına gidilir, telefona dokunulur ve "Arandı" ile kapatılır.
 * Kapatırken yazılan sonuç müşterinin görüşme defterine yeni not olarak düşer, istenirse yeniden "tekrar ara" günüyle.
 */
@Component({
    selector: 'app-today-follow-ups-chip',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, RouterLink, ButtonModule, PopoverModule, TextareaModule],
    template: `
        <button type="button" [class]="chipClass()" [attr.title]="title()" aria-haspopup="dialog" [attr.aria-expanded]="open()" (click)="panel.toggle($event)" data-testid="open-items-chip-follow-ups">
            <i class="pi pi-phone" aria-hidden="true"></i>Tekrar ara <b class="tabular-nums">{{ value() }}</b>
            <i class="pi text-[0.65rem]" [class]="open() ? 'pi-chevron-up' : 'pi-chevron-down'" aria-hidden="true"></i>
        </button>

        <p-popover #panel styleClass="w-[30rem] max-w-[calc(100vw-2rem)]" (onShow)="onShow()" (onHide)="onHide()">
            <div role="dialog" aria-labelledby="followUpsPanelTitle" data-testid="open-items-panel-follow-ups">
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span id="followUpsPanelTitle" class="font-semibold">Tekrar aranacaklar</span>
                    @if (data(); as d) {
                        <span class="text-xs text-muted-color">{{ d.totalCount }} not</span>
                    }
                </div>
                <p class="m-0 mb-1 text-xs text-muted-color">Günü gelmiş geri aramalar, en eski önce. Aradıktan sonra "Arandı" deyin; sonucu yazarsanız müşterinin görüşme defterine eklenir.</p>

                @if (loading()) {
                    <p class="m-0 py-3 text-sm text-muted-color"><i class="pi pi-spin pi-spinner mr-1" aria-hidden="true"></i>Yükleniyor…</p>
                } @else if (error(); as message) {
                    <p class="m-0 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{{ message }}</p>
                } @else if (data(); as d) {
                    @if (d.items.length === 0) {
                        <p class="m-0 py-3 text-sm text-muted-color">Tekrar aranacak kimse kalmadı.</p>
                    } @else {
                        <ul class="list-none m-0 p-0 max-h-96 overflow-y-auto flex flex-col divide-y divide-surface-200 dark:divide-surface-700">
                            @for (r of d.items; track r.noteId) {
                                <li class="py-2" data-testid="follow-up-row">
                                    <div class="flex items-start gap-2">
                                        <span class="flex-1 min-w-0 text-sm leading-tight">
                                            <span class="block truncate">
                                                <a [routerLink]="['/panel/clients', r.clientId]" class="font-medium text-color no-underline hover:underline" (click)="panel.hide()">{{ r.clientName }}</a>
                                                @if (r.petName) {
                                                    <span class="text-muted-color"> · {{ r.petName }}</span>
                                                }
                                            </span>
                                            @if (telHref(r.clientPhone); as href) {
                                                <a [href]="href" class="text-xs tabular-nums text-primary no-underline hover:underline" data-testid="follow-up-phone">{{ phoneText(r.clientPhone) }}</a>
                                            }
                                            <span class="block mt-0.5 text-xs">
                                                <span class="font-semibold" [class]="isDue(r.followUpOn) ? 'text-orange-700 dark:text-orange-300' : 'text-muted-color'">{{ dayText(r.followUpOn) }}</span>
                                                <span class="text-muted-color"> · <i [class]="channelIcon(r.channel)" class="!text-[0.65rem]" aria-hidden="true"></i> {{ channelLabel(r.channel) }}</span>
                                            </span>
                                            <span class="block text-xs text-muted-color line-clamp-2 wrap-anywhere"
                                                >{{ r.text }}
                                                @if (r.createdByName) {
                                                    — {{ r.createdByName }}
                                                }
                                            </span>
                                        </span>
                                        @if (canMarkCalled() && closingId() !== r.noteId) {
                                            <button pButton type="button" size="small" [text]="true" class="shrink-0 touch:min-h-(--touch-target)" (click)="startClose(r)" data-testid="follow-up-mark-called">
                                                <i class="pi pi-check" aria-hidden="true"></i>Arandı
                                            </button>
                                        }
                                    </div>
                                    @if (closingId() === r.noteId) {
                                        <div class="mt-2 flex flex-col gap-2" data-testid="follow-up-close-form">
                                            <textarea
                                                pTextarea
                                                rows="2"
                                                class="w-full text-sm"
                                                placeholder="Sonuç (isteğe bağlı): ör. açtı, cumartesi gelecek"
                                                aria-label="Arama sonucu"
                                                [maxlength]="textMax"
                                                [ngModel]="resultText()"
                                                (ngModelChange)="resultText.set($event)"
                                                data-testid="follow-up-result"
                                            ></textarea>
                                            @if (hasResult()) {
                                                <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Yine ara">
                                                    <span class="text-xs text-muted-color mr-1">Yine ara</span>
                                                    @for (o of againOptions; track o.days) {
                                                        <button
                                                            pButton
                                                            type="button"
                                                            size="small"
                                                            [text]="againDays() !== o.days"
                                                            [outlined]="againDays() === o.days"
                                                            [attr.aria-pressed]="againDays() === o.days"
                                                            (click)="againDays.set(againDays() === o.days ? null : o.days)"
                                                        >
                                                            {{ o.label }}
                                                        </button>
                                                    }
                                                </div>
                                            }
                                            @if (saveError(); as message) {
                                                <small class="text-danger" role="alert">{{ message }}</small>
                                            }
                                            <div class="flex justify-end gap-2">
                                                <button pButton type="button" size="small" [text]="true" severity="secondary" [disabled]="saving()" (click)="cancelClose()">Vazgeç</button>
                                                <button pButton type="button" size="small" [loading]="saving()" (click)="save(r)" data-testid="follow-up-save">{{ hasResult() ? 'Kaydet ve kapat' : 'Arandı, kapat' }}</button>
                                            </div>
                                        </div>
                                    }
                                </li>
                            }
                        </ul>
                        @if (d.totalCount > d.items.length) {
                            <div class="flex items-center justify-between gap-2 pt-2">
                                <span class="text-xs text-muted-color">{{ d.totalCount }} nottan {{ d.items.length }} tanesi gösteriliyor.</span>
                                <button pButton type="button" size="small" [text]="true" [loading]="loadingMore()" (click)="loadMore()">Daha fazla göster</button>
                            </div>
                        }
                        @if (moreError(); as message) {
                            <p class="m-0 pt-1 text-xs text-red-700 dark:text-red-300" role="alert">{{ message }}</p>
                        }
                    }
                }
            </div>
        </p-popover>
    `
})
export class TodayFollowUpsChipComponent {
    private readonly notes = inject(ClientContactNotesService);
    private readonly destroyRef = inject(DestroyRef);

    /** Özetteki sayı (kalın yazılır). */
    readonly value = input.required<string>();
    readonly title = input('');
    /** Çipin görünümü şeridin tek ton kuralından gelir (`today-open-items`). */
    readonly chipClass = input('');
    /** "Arandı" (`ClientContactNotes.Create`, işletme salt okunur değil). Notu yazan olmak gerekmez. */
    readonly canMarkCalled = input(false);
    /** Bir hatırlatma kapatıldı: sayfa özeti tazelesin. */
    readonly changed = output<void>();

    protected readonly textMax = CLIENT_CONTACT_NOTE_TEXT_MAX;
    protected readonly againOptions = AGAIN_OPTIONS;
    protected readonly channelLabel = clientContactChannelLabel;
    protected readonly channelIcon = clientContactChannelIcon;
    protected readonly telHref = clientPhoneTelHref;
    protected readonly phoneText = formatClientPhoneForDisplay;

    readonly open = signal(false);
    readonly loading = signal(false);
    readonly loadingMore = signal(false);
    readonly error = signal<string | null>(null);
    /** Sonraki sayfa hatası; yüklenmiş satırlar kalır. */
    readonly moreError = signal<string | null>(null);
    readonly data = signal<DueFollowUpsVm | null>(null);
    readonly closingId = signal<string | null>(null);
    readonly resultText = signal('');
    readonly againDays = signal<number | null>(null);
    readonly saving = signal(false);
    readonly saveError = signal<string | null>(null);
    readonly hasResult = computed(() => !!this.resultText().trim());
    private loadSub?: Subscription;

    dayText(ymd: string): string {
        return `Tekrar ara: ${followUpLabel(ymd)}`;
    }

    isDue(ymd: string): boolean {
        return isFollowUpDue(ymd);
    }

    /** Her açılışta yeniden yüklenir: sayı ile liste aynı anda okunur, kapatılan not listede kalmaz. */
    onShow(): void {
        this.open.set(true);
        this.load(1);
    }

    onHide(): void {
        this.open.set(false);
        this.cancelClose();
    }

    loadMore(): void {
        const current = this.data();

        if (current && !this.loadingMore() && current.items.length < current.totalCount) {
            this.load(current.page + 1);
        }
    }

    startClose(row: DueFollowUpVm): void {
        this.closingId.set(row.noteId);
        this.resultText.set('');
        this.againDays.set(null);
        this.saveError.set(null);
    }

    cancelClose(): void {
        this.closingId.set(null);
        this.saveError.set(null);
    }

    save(row: DueFollowUpVm): void {
        if (this.saving()) {
            return;
        }

        const text = this.resultText().trim();
        const again = this.againDays();

        this.saving.set(true);
        this.saveError.set(null);
        this.notes
            .completeFollowUp(row.clientId, row.noteId, {
                channel: 'Phone',
                resultText: text || null,
                nextFollowUpOn: text && again !== null ? followUpYmd(again) : null
            })
            .pipe(
                finalize(() => this.saving.set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: () => {
                    this.data.update((d) => (d ? { ...d, totalCount: Math.max(0, d.totalCount - 1), items: d.items.filter((x) => x.noteId !== row.noteId) } : d));
                    this.closingId.set(null);
                    this.changed.emit();
                },
                error: (err: Error) => this.saveError.set(err.message)
            });
    }

    private load(page: number): void {
        const current = this.data();

        this.loadSub?.unsubscribe();
        this.error.set(null);
        this.moreError.set(null);
        (page === 1 ? this.loading : this.loadingMore).set(true);
        this.loadSub = this.notes
            .listDueFollowUps(page, OPEN_ITEMS_PAGE_SIZE)
            .pipe(
                finalize(() => (page === 1 ? this.loading : this.loadingMore).set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: (d) => this.data.set(page === 1 || !current ? d : { ...d, items: [...current.items, ...d.items] }),
                error: (err: Error) => {
                    if (page === 1) {
                        this.data.set(null);
                        this.error.set(err.message);
                    } else {
                        this.moreError.set(err.message);
                    }
                }
            });
    }
}
