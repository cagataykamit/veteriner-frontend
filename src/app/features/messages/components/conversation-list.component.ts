import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import type { ConversationFilter, ConversationListItem, ConversationStatus, MessagingSummary } from '@/app/entities/messaging/models/messaging.model';
import { conversationPreview, isLongWait, messageMoment, waitingLabel, waitingMinutes } from '@/app/entities/messaging/utils/messaging.utils';
import { SearchInputComponent } from '@/app/shared/ui/search-input/search-input.component';

interface ListGroup {
    readonly key: string;
    readonly title: string;
    readonly count: number;
    readonly note: string | null;
    readonly items: readonly ConversationListItem[];
}

/** Mesajlar masasının sol listesi: arama, filtre çipleri ve "Sıra bizde / Sıra hasta sahibinde" grupları; altta kapananlara geçiş. */
@Component({
    selector: 'app-conversation-list',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SearchInputComponent],
    template: `
        <div class="list-top">
            @if (status() === 'Closed') {
                <button type="button" class="back" (click)="status.set('Open')" data-testid="messages-back-to-open"><i class="pi pi-arrow-left !text-xs" aria-hidden="true"></i>Kapananlar</button>
            }
            <app-search-input [(value)]="search" placeholder="Müşteri, hasta ya da mesajda ara" ariaLabel="Mesajlarda ara" hint="Müşteri adı, hasta adı veya mesaj metni" (searchRequested)="searchRequested.emit()" data-testid="messages-search" />
            <div class="flex flex-wrap gap-1.5" role="group" aria-label="Mesaj filtresi">
                @for (chip of chips(); track chip.key) {
                    <button type="button" class="chip" [class.chip--on]="filter() === chip.key" [attr.aria-pressed]="filter() === chip.key" (click)="filter.set(chip.key)" [attr.data-testid]="'messages-filter-' + chip.key">
                        {{ chip.label }}
                        @if (chip.count) {
                            <b class="tabular-nums">{{ chip.count }}</b>
                        }
                    </button>
                }
            </div>
        </div>
        <div class="list-scroll">
            @for (group of groups(); track group.key) {
                <div class="group-title">
                    <span>{{ group.title }}</span
                    ><span class="tabular-nums">{{ group.count }}</span>
                    @if (group.note) {
                        <em>{{ group.note }}</em>
                    }
                </div>
                <ul class="list-none m-0 p-0" [attr.aria-label]="group.title">
                    @for (c of group.items; track c.id) {
                        <li>
                            <button
                                type="button"
                                class="row"
                                [class.row--selected]="c.id === selectedId()"
                                [class.row--long]="isOurs(c) && isLong(c)"
                                [class.row--new]="isOurs(c) && isNew(c)"
                                [attr.aria-current]="c.id === selectedId() ? 'true' : null"
                                (click)="selected.emit(c.id)"
                                data-testid="messages-row"
                            >
                                <span class="flex items-baseline gap-1.5 min-w-0">
                                    <span class="min-w-0 truncate font-semibold" [class.text-primary]="c.petName">{{ c.petName || 'Genel konu' }}</span>
                                    <span class="shrink-0 text-sm text-muted-color">{{ c.speciesName }}</span>
                                    @if (isOurs(c)) {
                                        <span class="row-wait" [class.text-warn]="!isNew(c)" [class.row-wait--new]="isNew(c)">
                                            @if (!isNew(c)) {
                                                <i class="pi pi-clock !text-xs mr-1" aria-hidden="true"></i><span class="sr-only">Bekleme süresi </span>
                                            }
                                            {{ isNew(c) ? 'Yeni' : wait(c) }}
                                        </span>
                                    } @else {
                                        <span class="ml-auto shrink-0 text-xs text-muted-color">{{ moment(c.closedAtUtc ?? c.lastMessageAtUtc) }}</span>
                                    }
                                </span>
                                <span class="flex items-center gap-1.5 min-w-0 text-sm">
                                    <span class="truncate">{{ c.clientName }}</span>
                                    @if (c.assignedName) {
                                        <span class="row-assignee">{{ c.assignedName }}</span>
                                    }
                                </span>
                                <span class="block truncate text-sm" [class]="isOurs(c) ? 'font-semibold' : 'text-muted-color'">
                                    @if (c.lastMessageAttachmentCount > 0) {
                                        <i class="pi pi-paperclip !text-xs" aria-hidden="true"></i><span class="sr-only">Ekli dosya var. </span>
                                    }
                                    {{ preview(c) }}
                                </span>
                            </button>
                        </li>
                    }
                </ul>
            } @empty {
                <p class="m-0 px-4 py-6 text-center text-sm text-muted-color" data-testid="messages-list-empty">{{ loading() ? 'Mesajlar yükleniyor…' : emptyText() }}</p>
            }
            @if (hasMore()) {
                <div class="p-3 text-center">
                    <button type="button" class="border-0 bg-transparent p-2 text-sm font-semibold text-primary cursor-pointer hover:underline" [disabled]="loading()" (click)="loadMore.emit()">
                        {{ loading() ? 'Yükleniyor…' : 'Daha fazla göster' }}
                    </button>
                </div>
            }
        </div>
        @if (status() === 'Open') {
            <button type="button" class="closed-link" (click)="status.set('Closed')" data-testid="messages-show-closed">
                <span>Kapananlar · bugün {{ summary()?.closedTodayCount ?? 0 }}</span
                ><i class="pi pi-chevron-right !text-xs" aria-hidden="true"></i>
            </button>
        }
    `,
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            min-width: 0;
            min-height: 0;
        }

        .list-top {
            display: grid;
            flex: none;
            gap: 0.5714rem;
            padding: 0.8572rem 0.8572rem 0.2857rem;
        }

        .back {
            display: inline-flex;
            align-items: center;
            gap: 0.4286rem;
            width: fit-content;
            min-height: 2rem;
            padding: 0;
            border: 0;
            background: none;
            color: inherit;
            font-weight: 600;
            cursor: pointer;
        }

        .chip {
            display: inline-flex;
            align-items: center;
            gap: 0.4286rem;
            min-height: 2rem;
            padding: 0 0.7143rem;
            border: 1px solid var(--p-content-border-color);
            border-radius: 999px;
            background: none;
            color: var(--p-text-muted-color);
            font-size: 0.8929rem;
            white-space: nowrap;
            cursor: pointer;
        }

        .chip--on {
            border-color: var(--p-text-color);
            background: var(--p-text-color);
            color: var(--p-content-background);
            font-weight: 600;
        }

        .list-scroll {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            scrollbar-width: thin;
        }

        .group-title {
            display: flex;
            align-items: baseline;
            gap: 0.5714rem;
            padding: 1rem 1.1429rem 0.4286rem;
            color: var(--p-text-muted-color);
            font-size: 0.8215rem;
            font-weight: 700;
            letter-spacing: 0.05em;
            text-transform: uppercase;
        }

        .group-title em {
            margin-left: auto;
            color: var(--p-orange-700);
            font-style: normal;
            font-weight: 600;
            letter-spacing: 0;
            text-transform: none;
        }

        :host-context(.app-dark) .group-title em {
            color: var(--p-orange-400);
        }

        .row {
            display: grid;
            gap: 0.1429rem;
            position: relative;
            width: 100%;
            padding: 0.6429rem 0.8572rem 0.7143rem 1rem;
            border: 0;
            background: none;
            color: inherit;
            font: inherit;
            text-align: left;
            cursor: pointer;
        }

        /* Sol şerit: uzun bekleyen ve yeni gelen konuşma renkle ayrılır; süre ve "Yeni" yazısı aynı bilgiyi metinle verir. */
        .row::before {
            content: '';
            position: absolute;
            inset: 0.6429rem auto 0.7143rem 0;
            width: 4px;
            border-radius: 0 3px 3px 0;
            background: var(--p-content-border-color);
        }

        .row:hover {
            background: var(--p-content-hover-background);
        }

        .row:focus-visible {
            outline: 2px solid var(--p-primary-color);
            outline-offset: -2px;
        }

        .row--long::before {
            background: var(--p-orange-700);
        }

        .row--new {
            background: color-mix(in srgb, var(--p-sky-500) 10%, transparent);
        }

        .row--new::before {
            background: var(--p-sky-600);
        }

        .row--selected,
        .row--selected:hover {
            background: var(--p-highlight-background);
        }

        .row-wait {
            flex: none;
            margin-left: auto;
            font-size: 0.8929rem;
            font-weight: 600;
        }

        .row-wait--new {
            padding: 0 0.5rem;
            border-radius: 0.3572rem;
            background: var(--p-sky-700);
            color: #fff;
            font-size: 0.8215rem;
        }

        .row-assignee {
            flex: none;
            max-width: 50%;
            padding: 0.0714rem 0.5rem;
            overflow: hidden;
            border-radius: 0.3572rem;
            background: var(--p-content-hover-background);
            font-size: 0.8215rem;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .closed-link {
            display: flex;
            flex: none;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            min-height: 2.75rem;
            padding: 0.5714rem 1.1429rem;
            border: 0;
            border-top: 1px solid var(--p-content-border-color);
            background: none;
            color: var(--p-text-muted-color);
            font: inherit;
            font-size: 0.8929rem;
            font-weight: 500;
            cursor: pointer;
        }

        .closed-link:hover {
            background: var(--p-content-hover-background);
        }

        @media (pointer: coarse), (max-width: 639px) {
            .chip,
            .back {
                min-height: 2.75rem;
            }
        }
    `
})
export class ConversationListComponent {
    readonly items = input.required<readonly ConversationListItem[]>();
    readonly total = input(0);
    readonly summary = input<MessagingSummary | null>(null);
    readonly selectedId = input<string | null>(null);
    readonly loading = input(false);
    /** Bekleme sürelerinin hesaplandığı an; sayfa her yenilemede günceller. */
    readonly now = input.required<Date>();
    readonly status = model<ConversationStatus>('Open');
    readonly filter = model<ConversationFilter>('All');
    readonly search = model('');
    readonly searchRequested = output<void>();
    readonly selected = output<string>();
    readonly loadMore = output<void>();

    protected readonly preview = conversationPreview;

    readonly hasMore = computed(() => this.total() > this.items().length);
    /** Sayılar açık konuşmalarındır; kapananlarda yalnız ad yazar. */
    readonly chips = computed(() => {
        const s = this.status() === 'Open' ? this.summary() : null;

        return [
            { key: 'All' as ConversationFilter, label: 'Tümü', count: 0 },
            { key: 'Mine' as ConversationFilter, label: 'Bende', count: s?.mineCount ?? 0 },
            { key: 'Veterinarian' as ConversationFilter, label: 'Hekimde', count: s?.veterinarianCount ?? 0 },
            { key: 'WithoutPet' as ConversationFilter, label: 'Hastası seçilmemiş', count: s?.withoutPetCount ?? 0 }
        ];
    });
    readonly groups = computed<ListGroup[]>(() => {
        const items = this.items();

        if (this.status() === 'Closed') {
            return items.length > 0 ? [{ key: 'closed', title: 'Kapananlar', count: this.total(), note: null, items }] : [];
        }

        const ours = items.filter((c) => c.turn === 'Clinic');
        const theirs = items.filter((c) => c.turn === 'Owner');
        const oldest = ours
            .map((c) => c.awaitingSinceUtc)
            .filter((x): x is string => !!x)
            .sort()[0];

        return [
            { key: 'ours', title: 'Sıra bizde', count: ours.length, note: oldest && waitingMinutes(oldest, this.now()) > 0 ? `en uzun ${waitingLabel(oldest, this.now())}` : null, items: ours },
            { key: 'theirs', title: 'Sıra hasta sahibinde', count: theirs.length, note: null, items: theirs }
        ].filter((g) => g.items.length > 0);
    });
    readonly emptyText = computed(() => {
        if (this.search().trim()) {
            return 'Aramanıza uyan konuşma yok.';
        }

        if (this.filter() !== 'All') {
            return 'Bu filtrede konuşma yok.';
        }

        return this.status() === 'Closed' ? 'Kapanan konuşma yok.' : 'Açık konuşma yok.';
    });

    isOurs(c: ConversationListItem): boolean {
        return c.status === 'Open' && c.turn === 'Clinic';
    }

    isLong(c: ConversationListItem): boolean {
        return isLongWait(c.awaitingSinceUtc, this.now());
    }

    isNew(c: ConversationListItem): boolean {
        return waitingMinutes(c.awaitingSinceUtc, this.now()) < 1;
    }

    wait(c: ConversationListItem): string {
        return waitingLabel(c.awaitingSinceUtc, this.now());
    }

    moment(utc: string): string {
        return messageMoment(utc, this.now());
    }
}
