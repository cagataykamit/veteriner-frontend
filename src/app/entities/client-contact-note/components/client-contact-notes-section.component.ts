import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { RouterLink } from '@angular/router';
import { finalize, type Subscription } from 'rxjs';
import { MESSAGES_ROUTE } from '@/app/core/routing/panel-navigation';
import type { ClientContactChannel, ClientContactNoteInput, ClientContactNoteVm } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { ClientContactNotesService } from '@/app/entities/client-contact-note/services/client-contact-notes.service';
import {
    CLIENT_CONTACT_CHANNELS,
    CLIENT_CONTACT_NOTE_TEXT_MAX,
    clientContactChannelIcon,
    clientContactChannelLabel,
    FOLLOW_UP_QUICK_OPTIONS,
    followUpLabel,
    followUpYmd,
    groupClientContactNotesByDay,
    hasOpenFollowUp,
    isFollowUpDue
} from '@/app/entities/client-contact-note/utils/client-contact-note.utils';
import { ClientConversationRowComponent } from '@/app/entities/messaging/components/client-conversation-row.component';
import type { ClientConversation } from '@/app/entities/messaging/models/messaging.model';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { TrTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { fromIstanbulDateTimeLocalInputToUtcIso, toIstanbulDateInputValue, toIstanbulDateTimeLocalInputValue } from '@/app/shared/utils/date.utils';

/** Yazma alanındaki hasta seçeneği (müşterinin hastaları). */
export interface ClientContactNotePetOption {
    id: string;
    name: string;
}

type NoteFilter = 'All' | 'Portal' | 'FollowUp';

/** Defterin bir satırı: elle yazılmış not ya da portal yazışması (son mesajın gününde durur). */
interface LedgerRow {
    readonly id: string;
    readonly contactedAtUtc: string;
    readonly note: ClientContactNoteVm | null;
    readonly conversation: ClientConversation | null;
}

/** Deftere tek seferde gelen yazışma; kalanı "Daha eski yazışmalar" ile eklenir. */
const CONVERSATION_PAGE_SIZE = 20;

/** "Tekrar ara" seçimi: hızlı gün farkı, elle tarih ya da yok. */
type FollowUpChoice = { kind: 'none' } | { kind: 'days'; days: number } | { kind: 'date' };

interface NoteForm {
    channel: ClientContactChannel;
    text: string;
    petId: string | null;
    followUp: FollowUpChoice;
    /** Elle seçilen "tekrar ara" günü (`yyyy-MM-dd`). */
    followUpDate: string;
    /** Görüşme zamanı (İstanbul `yyyy-MM-ddTHH:mm`); boşsa sunucu şimdiyi (eklemede) ya da mevcut zamanı (düzenlemede) kullanır. */
    contactedAtLocal: string;
    showTime: boolean;
}

const EMPTY_FORM: NoteForm = { channel: 'Phone', text: '', petId: null, followUp: { kind: 'none' }, followUpDate: '', contactedAtLocal: '', showTime: false };

const CHANNEL_TONES: Record<ClientContactChannel, string> = {
    Phone: 'text-sky-700 dark:text-sky-300',
    WhatsApp: 'text-green-700 dark:text-green-300',
    InPerson: 'text-violet-700 dark:text-violet-300',
    Other: 'text-surface-600 dark:text-surface-300'
};

let nextKey = 1;

/**
 * Müşteri kartının görüşme defteri (`docs/CLIENT_CONTACT_NOTES_API_CONTRACT.md`, P4-14): solda görüşme gününe bölünmüş satırlar (saat · kanal ·
 * not · hasta · yazan · "tekrar ara"), sağda her zaman açık "Yeni görüşme" formu (dar alanda listenin üstünde). Düzenleme aynı formla satırın
 * içinde açılır. Portal yazışmaları (ADR-060) aynı deftere kendiliğinden düşer; oradan Mesajlar'da açılır. Kim düzenler kuralı sunucudadır (`canEdit`); burada yalnız düğme gösterimi.
 */
@Component({
    selector: 'app-client-contact-notes-section',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, NgTemplateOutlet, RouterLink, ClientConversationRowComponent, ButtonModule, SelectModule, SelectButtonModule, TextareaModule, DateInputComponent, TrTimePipe],
    template: `
        <section class="card mb-0 @container" [attr.aria-labelledby]="uid + '-title'" data-testid="client-contact-notes">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
                <h5 class="m-0" [id]="uid + '-title'">Görüşme defteri</h5>
                @if (rows().length > 0) {
                    <p-selectbutton
                        [options]="filterOptions()"
                        [ngModel]="filter()"
                        (ngModelChange)="filter.set($event)"
                        optionLabel="label"
                        optionValue="value"
                        [allowEmpty]="false"
                        size="small"
                        ariaLabel="Görüşme filtresi"
                        data-testid="contact-notes-filter"
                    />
                }
            </div>

            <div [class]="canWrite() ? 'flex flex-col gap-5 @3xl:flex-row' : 'flex flex-col gap-5'">
                @if (canWrite()) {
                    <aside class="contact-form-panel order-first @3xl:order-last @3xl:w-80 @3xl:shrink-0 @3xl:self-start" aria-label="Yeni görüşme">
                        <h6 class="mt-0 mb-2 text-sm font-semibold">Yeni görüşme</h6>
                        @if (editingId() === null) {
                            <ng-container [ngTemplateOutlet]="composer" />
                        } @else {
                            <p class="text-sm text-muted-color m-0">Listedeki notu düzenliyorsunuz.</p>
                        }
                        @if (canMessage()) {
                            <div class="contact-or">ya da</div>
                            <a pButton size="small" severity="secondary" [outlined]="true" class="w-full justify-center no-underline" [routerLink]="messagesRoute" [queryParams]="{ new: 1, clientId: clientId() }" data-testid="contact-notes-message">
                                <i class="p-button-icon pi pi-comments" aria-hidden="true"></i>Portaldan mesaj yaz
                            </a>
                            <p class="m-0 mt-2 text-xs text-muted-color">Telefon ve yüz yüze notu elle yazılır. Portal yazışması deftere kendiliğinden düşer.</p>
                        }
                    </aside>
                }

                <div class="flex-1 min-w-0">
                    @if (loadError()) {
                        <p class="text-danger text-sm m-0" role="alert">
                            {{ loadError() }}
                            <button pButton type="button" size="small" [text]="true" (click)="load()">Tekrar dene</button>
                        </p>
                    } @else if (loading() && rows().length === 0) {
                        <p class="text-sm text-muted-color m-0">Görüşmeler yükleniyor…</p>
                    } @else if (rows().length === 0) {
                        <p class="text-sm text-muted-color m-0" data-testid="contact-notes-empty">
                            Bu müşteriyle yapılan görüşme kaydı yok.
                            @if (canWrite()) {
                                "Aradım, açmadı", "yarın gelecek" gibi notları buraya yazabilirsiniz.
                            }
                        </p>
                    } @else {
                        @for (group of groups(); track group.key) {
                            <div class="text-xs font-semibold tracking-wider uppercase text-muted-color pt-3 first:pt-0 pb-1.5 border-b border-surface">{{ group.label }}</div>
                            <ul class="list-none m-0 p-0">
                                @for (row of group.notes; track row.id) {
                                    @if (row.conversation; as conversation) {
                                        <li class="border-b border-surface"><app-client-conversation-row [row]="conversation" [canReply]="canMessage()" /></li>
                                    }
                                    @if (row.note; as note) {
                                        <li class="contact-row" data-testid="contact-note-row">
                                            <span class="contact-row__time tabular-nums font-semibold">{{ note.contactedAtUtc | trTime }}</span>
                                            <span class="contact-row__channel inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap" [class]="channelTone(note.channel)">
                                                <i [class]="channelIcon(note.channel)" class="!text-xs" aria-hidden="true"></i>{{ channelLabel(note.channel) }}
                                            </span>
                                            <div class="contact-row__main min-w-0">
                                                @if (editingId() === note.id) {
                                                    <ng-container [ngTemplateOutlet]="composer" />
                                                } @else {
                                                    <p class="m-0 whitespace-pre-line wrap-anywhere leading-snug" data-testid="contact-note-text">{{ note.text }}</p>
                                                    <div class="text-xs text-muted-color mt-0.5">
                                                        {{ note.createdByName || '—' }}
                                                        @if (note.edited) {
                                                            · <span class="italic">düzenlendi</span>
                                                        }
                                                    </div>
                                                }
                                                @if (confirmDeleteId() === note.id) {
                                                    <div class="flex items-center gap-1 text-sm mt-1">
                                                        <span>Bu not silinsin mi?</span>
                                                        <button pButton type="button" size="small" severity="danger" [text]="true" [disabled]="deletingId() === note.id" data-testid="contact-note-delete-confirm" (click)="remove(note)">Sil</button>
                                                        <button pButton type="button" size="small" severity="secondary" [text]="true" (click)="confirmDeleteId.set(null)">Vazgeç</button>
                                                    </div>
                                                }
                                            </div>
                                            <div class="contact-row__side">
                                                @if (note.petName) {
                                                    <span class="contact-pet">{{ note.petName }}</span>
                                                }
                                                @if (note.followUpOn; as followUp) {
                                                    @if (note.followUpDoneAtUtc; as doneAt) {
                                                        <span class="contact-callback !border-solid text-green-700 dark:text-green-300" [attr.title]="doneTitle(note)" data-testid="contact-note-follow-up-done">
                                                            <i class="pi pi-check !text-xs" aria-hidden="true"></i>Arandı · {{ doneText(doneAt) }}
                                                        </span>
                                                    } @else {
                                                        <span class="contact-callback" [class.contact-callback--due]="isDue(followUp)" data-testid="contact-note-follow-up">
                                                            <i class="pi pi-clock !text-xs" aria-hidden="true"></i>Tekrar ara: {{ followUpText(followUp) }}
                                                        </span>
                                                        @if (canWrite() && editingId() !== note.id) {
                                                            <button
                                                                pButton
                                                                type="button"
                                                                size="small"
                                                                [text]="true"
                                                                class="!py-0 !px-1.5 !text-xs"
                                                                [disabled]="markingId() === note.id"
                                                                title="Geri arandı; hatırlatma Bugün'den düşer"
                                                                data-testid="contact-note-mark-called"
                                                                (click)="markCalled(note)"
                                                            >
                                                                <i class="pi pi-check !text-xs" aria-hidden="true"></i>Arandı
                                                            </button>
                                                        }
                                                    }
                                                }
                                                @if (canWrite() && note.canEdit && editingId() !== note.id && confirmDeleteId() !== note.id) {
                                                    <span class="flex gap-0.5">
                                                        <button pButton type="button" iconOnly size="small" [text]="true" severity="secondary" aria-label="Notu düzenle" data-testid="contact-note-edit" (click)="startEdit(note)">
                                                            <i class="p-button-icon pi pi-pencil"></i>
                                                        </button>
                                                        <button pButton type="button" iconOnly size="small" [text]="true" severity="secondary" aria-label="Notu sil" data-testid="contact-note-delete" (click)="confirmDeleteId.set(note.id)">
                                                            <i class="p-button-icon pi pi-trash"></i>
                                                        </button>
                                                    </span>
                                                }
                                            </div>
                                        </li>
                                    }
                                }
                            </ul>
                        } @empty {
                            <p class="text-sm text-muted-color m-0">{{ filter() === 'Portal' ? 'Portal yazışması yok.' : 'Tekrar aranacak görüşme yok.' }}</p>
                        }
                        @if (hasMoreConversations() && filter() !== 'FollowUp') {
                            <button pButton type="button" size="small" [text]="true" class="mt-2" [disabled]="loadingConversations()" (click)="loadConversations()">Daha eski yazışmalar</button>
                        }
                    }

                    @if (conversationsError(); as message) {
                        <p class="text-danger text-sm mt-2 mb-0" role="alert">{{ message }}</p>
                    }
                    @if (actionError()) {
                        <p class="text-danger text-sm mt-2 mb-0" role="alert">{{ actionError() }}</p>
                    }
                </div>
            </div>
        </section>

        <ng-template #composer>
            <div class="flex flex-col gap-2" data-testid="contact-note-composer">
                <div class="flex flex-wrap gap-1" role="group" aria-label="Görüşme kanalı">
                    @for (ch of channels; track ch) {
                        <button type="button" class="contact-chip" [class.contact-chip--on]="form().channel === ch" [attr.aria-pressed]="form().channel === ch" (click)="patch({ channel: ch })">
                            <i [class]="channelIcon(ch)" class="!text-xs" aria-hidden="true"></i>{{ channelLabel(ch) }}
                        </button>
                    }
                </div>
                <textarea
                    pTextarea
                    rows="3"
                    class="w-full"
                    placeholder="Ne konuşuldu? Ör. aradım, açmadı"
                    aria-label="Görüşme notu"
                    [maxlength]="textMax"
                    [ngModel]="form().text"
                    (ngModelChange)="patch({ text: $event })"
                    data-testid="contact-note-input"
                ></textarea>
                <div class="flex flex-wrap items-center gap-1">
                    <span class="text-xs text-muted-color mr-1">Tekrar ara</span>
                    @for (q of quickOptions; track q.days) {
                        <button type="button" class="contact-pill" [class.contact-pill--on]="isQuick(q.days)" [attr.aria-pressed]="isQuick(q.days)" (click)="patch({ followUp: { kind: 'days', days: q.days } })">{{ q.label }}</button>
                    }
                    <button type="button" class="contact-pill" [class.contact-pill--on]="form().followUp.kind === 'date'" [attr.aria-pressed]="form().followUp.kind === 'date'" (click)="patch({ followUp: { kind: 'date' } })">Tarih…</button>
                    @if (form().followUp.kind !== 'none') {
                        <button type="button" class="contact-pill" aria-label="Tekrar aramayı kaldır" (click)="patch({ followUp: { kind: 'none' }, followUpDate: '' })"><i class="pi pi-times !text-[0.6rem]" aria-hidden="true"></i></button>
                    }
                </div>
                @if (form().followUp.kind === 'date') {
                    <app-date-input [inputId]="uid + '-follow'" name="followUpDate" [ngModel]="form().followUpDate" (ngModelChange)="patch({ followUpDate: $event ?? '' })" limit="planned" />
                }
                @if (petOptions().length > 0) {
                    <p-select
                        [options]="petOptions()"
                        optionLabel="label"
                        optionValue="value"
                        [ngModel]="form().petId"
                        (ngModelChange)="patch({ petId: $event })"
                        placeholder="Hasta seçilmedi"
                        [showClear]="true"
                        size="small"
                        appendTo="body"
                        ariaLabel="İlgili hasta"
                    />
                }
                @if (form().showTime) {
                    <label class="flex flex-col gap-1 text-xs text-muted-color">
                        Görüşme zamanı
                        <app-date-input [inputId]="uid + '-at'" type="datetime-local" name="contactedAt" [ngModel]="form().contactedAtLocal" (ngModelChange)="patch({ contactedAtLocal: $event ?? '' })" limit="past" />
                    </label>
                } @else {
                    <button type="button" class="self-start p-0 border-0 bg-transparent text-xs text-primary font-medium cursor-pointer" (click)="patch({ showTime: true })">Görüşme zamanı: şimdi · değiştir</button>
                }
                @if (formError()) {
                    <small class="text-danger" role="alert" data-testid="contact-note-form-error">{{ formError() }}</small>
                }
                <div class="flex justify-end gap-2">
                    @if (editingId() !== null || isDirty()) {
                        <button pButton type="button" size="small" [text]="true" severity="secondary" [disabled]="saving()" (click)="cancel()">Vazgeç</button>
                    }
                    <button pButton type="button" size="small" [disabled]="!canSave()" [loading]="saving()" data-testid="contact-note-save" (click)="save()">{{ editingId() !== null ? 'Kaydet' : 'Notu kaydet' }}</button>
                </div>
            </div>
        </ng-template>
    `,
    styles: `
        .contact-form-panel {
            padding: 0.875rem;
            border: 1px solid var(--p-content-border-color);
            border-radius: var(--p-content-border-radius);
            background: var(--p-content-hover-background);
        }

        /* Üst çubuk + kartın yapışkan hızlı eylem çubuğu (~7.3rem) altında kalır. */
        @container (min-width: 48rem) {
            .contact-form-panel {
                position: sticky;
                top: 8rem;
            }
        }

        .contact-or {
            display: flex;
            align-items: center;
            gap: 0.625rem;
            margin: 0.75rem 0;
            color: var(--p-text-muted-color);
            font-size: 0.75rem;
        }

        .contact-or::before,
        .contact-or::after {
            content: '';
            flex: 1;
            border-top: 1px solid var(--p-content-border-color);
        }

        .contact-row {
            display: grid;
            grid-template-columns: 3rem 1fr;
            gap: 0.25rem 0.75rem;
            align-items: start;
            padding: 0.6rem 0;
            border-bottom: 1px solid var(--p-content-border-color);
        }

        .contact-row__main {
            grid-column: 1 / -1;
        }

        .contact-row__side {
            grid-column: 1 / -1;
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 0.375rem;
        }

        @container (min-width: 40rem) {
            .contact-row {
                grid-template-columns: 3rem 6rem minmax(0, 1fr) auto;
            }

            .contact-row__main {
                grid-column: auto;
            }

            .contact-row__side {
                grid-column: auto;
                flex-direction: column;
                align-items: flex-end;
            }
        }

        .contact-pet {
            font-size: 0.75rem;
            padding: 0.05rem 0.45rem;
            border-radius: 0.375rem;
            background: var(--p-content-hover-background);
            white-space: nowrap;
        }

        /* Tekrar ara: kesik kenarlı fiş; günü gelmişse turuncu. */
        .contact-callback {
            display: inline-flex;
            align-items: center;
            gap: 0.3rem;
            font-size: 0.75rem;
            font-weight: 600;
            white-space: nowrap;
            color: var(--p-text-muted-color);
            border: 1px dashed var(--p-content-border-color);
            border-radius: 0.375rem;
            padding: 0.05rem 0.45rem;
        }

        .contact-callback--due {
            color: var(--p-orange-700);
            border-color: var(--p-orange-300);
            background: color-mix(in srgb, var(--p-orange-100) 60%, transparent);
        }

        .contact-chip,
        .contact-pill {
            display: inline-flex;
            align-items: center;
            gap: 0.3rem;
            border: 1px solid var(--p-content-border-color);
            background: var(--p-content-background);
            color: var(--p-text-muted-color);
            font-size: 0.75rem;
            cursor: pointer;
        }

        .contact-chip {
            padding: 0.3rem 0.55rem;
            border-radius: var(--p-content-border-radius);
        }

        .contact-pill {
            padding: 0.15rem 0.6rem;
            border-radius: 999px;
        }

        .contact-chip--on {
            border-color: var(--p-primary-color);
            background: var(--p-highlight-background);
            color: var(--p-highlight-color);
            font-weight: 600;
        }

        .contact-pill--on {
            border-color: var(--p-orange-300);
            background: color-mix(in srgb, var(--p-orange-100) 60%, transparent);
            color: var(--p-orange-700);
            font-weight: 600;
        }
    `
})
export class ClientContactNotesSectionComponent {
    readonly clientId = input.required<string>();
    /** Müşterinin hastaları (ilgili hasta seçimi). */
    readonly pets = input<readonly ClientContactNotePetOption[]>([]);
    /** Yazma (`ClientContactNotes.Create`, müşteri silinmemiş, salt okunur kip kapalı). Başkasının notu ayrıca satırın `canEdit`'ine bağlı. */
    readonly canWrite = input(false);
    /** Portal yazışmaları da listelenir (`Messages.Read`). */
    readonly showConversations = input(false);
    /** "Portaldan mesaj yaz" ve "Yanıtla" (`Messages.Reply`, mesajlaşma açık, salt okunur kip kapalı). */
    readonly canMessage = input(false);

    private readonly service = inject(ClientContactNotesService);
    private readonly messaging = inject(MessagingService);
    private readonly destroyRef = inject(DestroyRef);

    protected readonly uid = `contact-notes-${nextKey++}`;
    protected readonly messagesRoute = MESSAGES_ROUTE;
    protected readonly channels = CLIENT_CONTACT_CHANNELS;
    protected readonly quickOptions = FOLLOW_UP_QUICK_OPTIONS;
    protected readonly textMax = CLIENT_CONTACT_NOTE_TEXT_MAX;
    protected readonly channelLabel = clientContactChannelLabel;
    protected readonly channelIcon = clientContactChannelIcon;
    protected readonly followUpText = (ymd: string) => followUpLabel(ymd);
    protected readonly isDue = (ymd: string) => isFollowUpDue(ymd);
    protected readonly doneText = (doneAtUtc: string) => followUpLabel(toIstanbulDateInputValue(doneAtUtc));

    readonly notes = signal<ClientContactNoteVm[]>([]);
    readonly conversations = signal<ClientConversation[]>([]);
    private readonly conversationTotal = signal(0);
    readonly loadingConversations = signal(false);
    readonly conversationsError = signal<string | null>(null);
    readonly loading = signal(false);
    readonly loadError = signal<string | null>(null);
    /** Silme hatası (listenin altında). */
    readonly actionError = signal<string | null>(null);
    /** Kaydetme hatası (yazma alanında). */
    readonly formError = signal<string | null>(null);
    readonly filter = signal<NoteFilter>('All');
    readonly form = signal<NoteForm>(EMPTY_FORM);
    readonly editingId = signal<string | null>(null);
    readonly saving = signal(false);
    readonly confirmDeleteId = signal<string | null>(null);
    readonly deletingId = signal<string | null>(null);
    /** "Arandı" isteği süren not. */
    readonly markingId = signal<string | null>(null);

    private conversationsRequest: Subscription | null = null;

    readonly petOptions = computed(() => this.pets().map((p) => ({ value: p.id, label: p.name })));
    readonly hasMoreConversations = computed(() => this.conversationTotal() > this.conversations().length);
    /** Notlar ve yazışmalar tek sırada, yeniden eskiye. */
    readonly rows = computed<LedgerRow[]>(() =>
        sortNewestFirst([
            ...this.notes().map((note) => ({ id: note.id, contactedAtUtc: note.contactedAtUtc, note, conversation: null })),
            ...this.conversations().map((c) => ({ id: c.conversation.id, contactedAtUtc: c.conversation.lastMessageAtUtc, note: null, conversation: c }))
        ])
    );
    readonly filterOptions = computed(() => [
        { label: `Tümü (${this.notes().length + this.conversationTotal()})`, value: 'All' as NoteFilter },
        ...(this.conversationTotal() > 0 ? [{ label: `Portal yazışmaları (${this.conversationTotal()})`, value: 'Portal' as NoteFilter }] : []),
        { label: `Tekrar aranacaklar (${this.notes().filter(hasOpenFollowUp).length})`, value: 'FollowUp' as NoteFilter }
    ]);
    readonly visible = computed(() => {
        const filter = this.filter();

        return filter === 'All' ? this.rows() : this.rows().filter((r) => (filter === 'Portal' ? !!r.conversation : !!r.note && hasOpenFollowUp(r.note)));
    });
    readonly groups = computed(() => groupClientContactNotesByDay(this.visible()));
    readonly isDirty = computed(() => {
        const f = this.form();

        return !!f.text.trim() || f.followUp.kind !== 'none' || !!f.petId || f.channel !== EMPTY_FORM.channel || f.showTime;
    });
    readonly canSave = computed(() => {
        const f = this.form();

        return !this.saving() && !!f.text.trim() && (f.followUp.kind !== 'date' || !!f.followUpDate);
    });

    constructor() {
        effect(() => {
            const id = this.clientId();

            untracked(() => {
                this.notes.set([]);
                this.reset();
                this.load(id);
            });
        });
        effect((onCleanup) => {
            const id = this.clientId();
            const show = this.showConversations();

            untracked(() => {
                this.conversations.set([]);
                this.conversationTotal.set(0);
                this.filter.update((f) => (f === 'Portal' ? 'All' : f));

                if (show) {
                    this.loadConversations(id);
                }
            });
            onCleanup(() => this.conversationsRequest?.unsubscribe());
        });
    }

    load(clientId = this.clientId()): void {
        this.loading.set(true);
        this.loadError.set(null);
        this.service
            .list(clientId)
            .pipe(
                finalize(() => this.loading.set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: (rows) => this.notes.set(rows),
                error: (err: Error) => this.loadError.set(err.message)
            });
    }

    /** Sıradaki yazışma sayfası; notlardan bağımsızdır, hatası notları gizlemez. */
    loadConversations(clientId = this.clientId()): void {
        this.loadingConversations.set(true);
        this.conversationsError.set(null);
        this.conversationsRequest?.unsubscribe();
        this.conversationsRequest = this.messaging
            .clientConversations(clientId, Math.floor(this.conversations().length / CONVERSATION_PAGE_SIZE) + 1, CONVERSATION_PAGE_SIZE)
            .pipe(
                finalize(() => this.loadingConversations.set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: (page) => {
                    const loaded = new Set(this.conversations().map((c) => c.conversation.id));

                    this.conversations.update((rows) => [...rows, ...page.items.filter((c) => !loaded.has(c.conversation.id))]);
                    this.conversationTotal.set(page.total);
                },
                error: (err: Error) => this.conversationsError.set(err.message)
            });
    }

    channelTone(channel: ClientContactChannel): string {
        return CHANNEL_TONES[channel];
    }

    isQuick(days: number): boolean {
        const f = this.form().followUp;

        return f.kind === 'days' && f.days === days;
    }

    patch(change: Partial<NoteForm>): void {
        this.form.update((f) => ({ ...f, ...change }));
        this.formError.set(null);
    }

    startEdit(note: ClientContactNoteVm): void {
        this.confirmDeleteId.set(null);
        this.formError.set(null);
        this.editingId.set(note.id);
        this.form.set({
            channel: note.channel,
            text: note.text,
            petId: note.petId,
            followUp: note.followUpOn ? { kind: 'date' } : { kind: 'none' },
            followUpDate: note.followUpOn ?? '',
            contactedAtLocal: toIstanbulDateTimeLocalInputValue(note.contactedAtUtc),
            showTime: true
        });
    }

    cancel(): void {
        this.reset();
    }

    save(): void {
        if (!this.canSave()) {
            return;
        }

        const input = this.toInput(this.form());
        const editingId = this.editingId();
        const request = editingId === null ? this.service.create(this.clientId(), input) : this.service.update(this.clientId(), editingId, input);

        this.saving.set(true);
        this.formError.set(null);
        request
            .pipe(
                finalize(() => this.saving.set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: (saved) => {
                    this.notes.update((rows) => sortNewestFirst(editingId === null ? [saved, ...rows] : rows.map((r) => (r.id === saved.id ? saved : r))));
                    this.reset();
                },
                error: (err: Error) => this.formError.set(err.message)
            });
    }

    doneTitle(note: ClientContactNoteVm): string {
        return note.followUpDoneByName ? `Arayan: ${note.followUpDoneByName}` : 'Arandı';
    }

    /** Hatırlatmayı kapatır (yazma izni olan herkes; notu yazan olmak gerekmez). Sonuç için yeni not yazılır. */
    markCalled(note: ClientContactNoteVm): void {
        if (this.markingId()) {
            return;
        }

        this.markingId.set(note.id);
        this.actionError.set(null);
        this.service
            .completeFollowUp(this.clientId(), note.id)
            .pipe(
                finalize(() => this.markingId.set(null)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: (r) => this.notes.update((rows) => rows.map((x) => (x.id === r.note.id ? r.note : x))),
                error: (err: Error) => this.actionError.set(err.message)
            });
    }

    remove(note: ClientContactNoteVm): void {
        this.deletingId.set(note.id);
        this.actionError.set(null);
        this.service
            .delete(this.clientId(), note.id)
            .pipe(
                finalize(() => this.deletingId.set(null)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: () => {
                    this.notes.update((rows) => rows.filter((r) => r.id !== note.id));
                    this.confirmDeleteId.set(null);
                },
                error: (err: Error) => {
                    this.confirmDeleteId.set(null);
                    this.actionError.set(err.message);
                }
            });
    }

    private reset(): void {
        this.form.set(EMPTY_FORM);
        this.editingId.set(null);
        this.formError.set(null);
    }

    private toInput(f: NoteForm): ClientContactNoteInput {
        const followUpOn = f.followUp.kind === 'days' ? followUpYmd(f.followUp.days) : f.followUp.kind === 'date' ? f.followUpDate || null : null;

        return {
            channel: f.channel,
            text: f.text.trim(),
            contactedAtUtc: f.showTime && f.contactedAtLocal ? fromIstanbulDateTimeLocalInputToUtcIso(f.contactedAtLocal) : null,
            petId: f.petId,
            followUpOn
        };
    }
}

/** Sunucu sırası: görüşme zamanına göre yeniden eskiye (yeni ya da düzenlenen not yerine oturur). */
function sortNewestFirst<T extends { contactedAtUtc: string }>(rows: readonly T[]): T[] {
    return [...rows].sort((a, b) => Date.parse(b.contactedAtUtc) - Date.parse(a.contactedAtUtc));
}
