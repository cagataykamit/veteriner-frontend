import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import type { VaccinationCalendarItemVm } from '@/app/entities/vaccination/models/vaccination-calendar.model';
import type { AppointmentResourceType } from '@/app/entities/appointment-resource/models/appointment-resource.model';
import { appointmentStatusLabel } from '@/app/entities/appointment/utils/appointment-status.utils';
import { CalendarBubbleDirective, type CalendarBubbleData } from '@/app/features/appointments/components/calendar-bubble';
import type { VaccinePick } from '@/app/features/appointments/components/calendar-vaccine-strip.component';
import { type CalendarBlock, clockLabel, isOpenAt, type WorkingDay } from '@/app/features/appointments/pages/appointments-calendar-page/calendar-grid.utils';
import { appointmentBubble, vaccinationBubble, waitingLabel } from '@/app/features/appointments/pages/appointments-calendar-page/calendar-layer.utils';
import { appointmentTone, type CalendarTone, type CareMark, initials, toneCardClass, vaccineTone } from '@/app/features/appointments/pages/appointments-calendar-page/calendar-tone.utils';
import { toIstanbulTimeInputValue } from '@/app/shared/utils/date.utils';
import { pxToRem } from '@/app/shared/utils/root-scale.utils';

/** Kaynak sütununun odası ya da cihazı (ADR-053 K8). */
export interface DayBoardColumnResource {
    id: string;
    type: AppointmentResourceType;
}

/** Gün panosunda hekim sütunu (ya da "Hekim seçilmedi" / hekimsiz klinikte "Randevular"); "Oda ve cihaz" görünümünde kaynak sütunu. */
export interface DayBoardColumn {
    key: string;
    vetId: string | null;
    /** Kaynak görünümünde sütunun odası ya da cihazı; boş hücre bu kaynakla yeni randevu açar. */
    resource?: DayBoardColumnResource | null;
    title: string;
    blocks: CalendarBlock[];
    /** İptal olmayan randevu sayısı ve henüz bitmemiş (planlı) olanlar. */
    count: number;
    left: number;
    conflictCount: number;
}

/** "Aşılar" sütununda saatiyle duran aşı (İstanbul dakikası). */
export interface DayBoardVaccine {
    item: VaccinationCalendarItemVm;
    minute: number;
}

/** "Aşılar" sütunu: saatli aşılar saatinde; saatsiz ve mesai dışı olanlar başlığın altındaki "Saatsiz" satırında; uygulananlar başlıkta açılan listede. */
export interface DayBoardVaccines {
    timed: DayBoardVaccine[];
    untimed: VaccinationCalendarItemVm[];
    afterHours: VaccinationCalendarItemVm[];
    applied: VaccinationCalendarItemVm[];
    waiting: number;
}

export interface CalendarSlotPick {
    dateKey: string;
    vetId: string | null;
    resource?: DayBoardColumnResource | null;
    minute: number;
}

type BoardColumn = { kind: 'vet'; col: DayBoardColumn } | { kind: 'vaccines' };

/** Saat başı 84 px (taslak 3, seçenek 1): 30 dakikalık kartta iki satır rahat sığar. Ölçüler 14 px köke göre px; şablona rem yazılır,
 * geniş ekranda kök büyüyünce takvim de aynı oranda büyür. */
const PX_PER_MIN = 84 / 60;
const VACCINE_ROW_PX = 32;
/** 1280 px'te beş hekim ve dar Aşılar sütunu yana kaymadan sığar (R-02); daha çok sütunda takvim yana kayar. */
const COLUMN_MIN_PX = 140;
const NARROW_VACCINE_PX = 150;
/** Bu kadar ve daha çok hekim sütununda "Aşılar" soldan ilk ve dar (sağ uçta kalsa kaydırmadan görünmez). */
const MANY_COLUMNS = 4;
/** "Saatsiz" satırında kapalıyken en çok bu kadar kart (sabit başlık takvimi örtmesin). */
const UNTIMED_LIMIT = 4;

/**
 * Gün görünümü, klinik panosu (ux/takvim-yeniden-tasarim.md, kullanıcı seçimi 2026-11-18): solda saat, hekim başına sütun ve ayrı bir
 * "Aşılar" sütunu. Aşı randevu slotu doldurmaz: sütununda saatiyle tek satır durur. Saatsiz ve mesai dışı aşılar basmadan görünür: sabit
 * başlığın altındaki "Saatsiz" satırında kart olarak (çoksa "+N" ile açılır); uygulananlar başlıktaki listede. Takvim günün tamamı boyunca uzar, dikeyde sayfa kayar (iç kaydırma yok); başlık üst çubuğun altında sabit kalır. Çok hekimde sütun en az 140 px, takvim yana kayar; saat sütunu sabit kalır.
 * Kart: saat küçük üstte, hasta adı büyük; durum sol şeritte (renk dili `calendar-tone.utils`).
 */
@Component({
    selector: 'app-appointment-calendar-grid',
    standalone: true,
    imports: [CalendarBubbleDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="relative overflow-clip rounded-border border border-surface bg-surface-0 dark:bg-surface-900" data-testid="calendar-grid">
            <!-- Başlık sayfa kayarken üst çubuğun altında kalır; yatay kaydırmayı gövdeden alır (yalnız yatayda kırpılır, aşı listesi aşağı açılabilsin). -->
            <div class="sticky top-16 z-30 bg-surface-0 dark:bg-surface-900 border-b border-surface [overflow-x:clip]" data-grid-head>
                <div class="grid" [style.min-width.rem]="rem(minWidth())" [style.grid-template-columns]="template()" [style.transform]="'translateX(' + -scrollX() + 'px)'">
                    <div class="relative z-40 bg-surface-0 dark:bg-surface-900" [style.transform]="'translateX(' + scrollX() + 'px)'"></div>
                    @for (c of boardColumns(); track $index) {
                        @if (c.kind === 'vaccines') {
                            <div class="relative flex items-center gap-2.5 px-3 py-2 border-l border-surface-100 dark:border-surface-800 min-w-0" data-testid="calendar-vaccine-column">
                                <span class="w-8 h-8 shrink-0 rounded-full grid place-items-center bg-amber-400 text-amber-950" aria-hidden="true"><i class="pi pi-shield !text-sm"></i></span>
                                <!-- Dar sütunda liste bağlantısı kesilmesin: başlık satırının sağında, sayılar alt satırda. -->
                                <span class="min-w-0 flex-1">
                                    <span class="flex items-baseline gap-2 min-w-0">
                                        <span class="font-semibold truncate">Aşılar</span>
                                        @if (vaccines()!.applied.length) {
                                            <button
                                                type="button"
                                                class="ml-auto shrink-0 text-xs text-primary font-semibold cursor-pointer hover:underline whitespace-nowrap"
                                                [attr.aria-expanded]="listOpen()"
                                                (click)="listOpen.set(!listOpen())"
                                                data-testid="calendar-vaccine-list-toggle"
                                            >
                                                Uygulananlar ▾
                                            </button>
                                        }
                                    </span>
                                    <span class="block text-xs text-muted-color truncate"
                                        ><b class="text-color font-semibold">{{ vaccines()!.waiting }}</b> bekliyor · {{ vaccines()!.applied.length }} uygulandı</span
                                    >
                                </span>
                                @if (listOpen()) {
                                    <!-- Satırlar truncate ile overflow gizli: flex içinde büzülmesinler (shrink-0), liste kendi içinde kaysın. -->
                                    <div class="absolute left-2 right-2 top-full mt-1 z-50 max-h-80 overflow-y-auto rounded-lg border border-surface bg-surface-0 dark:bg-surface-900 shadow-lg p-2 flex flex-col gap-1" data-testid="calendar-vaccine-list">
                                        <p class="m-0 mt-1 px-1 shrink-0 text-[0.75rem] font-bold uppercase tracking-wide text-muted-color">Uygulandı · {{ vaccines()!.applied.length }}</p>
                                        @for (v of vaccines()!.applied; track v.key) {
                                            <button
                                                type="button"
                                                class="shrink-0 text-left rounded-md border border-l-[3px] px-2 py-1 text-sm cursor-pointer truncate"
                                                [attr.data-testid]="'calendar-vaccine-list-item-' + v.key"
                                                [class]="vaccineCard(v)"
                                                [appCalendarBubble]="vaccineBubble(v)"
                                                (click)="vaccinePick.emit({ item: v, event: $event })"
                                            >
                                                <b>{{ v.petName }}</b> <span class="text-muted-color">· {{ v.vaccineName }}</span>
                                            </button>
                                        }
                                    </div>
                                }
                            </div>
                        } @else {
                            <div class="flex items-center gap-2.5 px-3 py-2 border-l border-surface-100 dark:border-surface-800 min-w-0" [attr.data-testid]="'calendar-column-' + c.col.key">
                                <span class="w-8 h-8 shrink-0 rounded-full grid place-items-center text-xs font-bold bg-primary text-primary-contrast" aria-hidden="true"
                                    >@if (c.col.resource; as r) {
                                        <i class="pi !text-sm" [class]="r.type === 'Room' ? 'pi-building' : 'pi-wrench'"></i>
                                    } @else {
                                        {{ badge(c.col) }}
                                    }</span
                                >
                                <span class="min-w-0">
                                    <span class="flex items-center gap-2 font-semibold min-w-0"
                                        ><span class="truncate">{{ c.col.title }}</span>
                                        @if (c.col.conflictCount) {
                                            <span class="shrink-0 inline-flex items-center gap-1 rounded bg-red-600 text-white text-[0.7143rem] px-1" [attr.aria-label]="c.col.conflictCount + ' çakışma'"
                                                ><i class="pi pi-exclamation-triangle !text-[0.7143rem]" aria-hidden="true"></i>{{ c.col.conflictCount }}</span
                                            >
                                        }
                                    </span>
                                    <span class="block text-xs text-muted-color truncate"><b class="text-color font-semibold">{{ c.col.count }}</b> randevu · {{ c.col.left }} kaldı</span>
                                </span>
                            </div>
                        }
                    }
                </div>
                @if (untimedRow().length) {
                    <!-- Saatsiz (ve mesai dışı) aşılar basmadan görünür: başlıkla birlikte sabit satır; açılınca kendi içinde kayar, takvimi örtmez. -->
                    <div class="grid border-t border-surface-100 dark:border-surface-800" [style.min-width.rem]="rem(minWidth())" [style.grid-template-columns]="template()" [style.transform]="'translateX(' + -scrollX() + 'px)'" data-testid="calendar-untimed-row">
                        <div class="relative z-40 bg-surface-0 dark:bg-surface-900 flex items-start justify-end pr-2 pt-2 text-[0.75rem] font-semibold text-muted-color" [style.transform]="'translateX(' + scrollX() + 'px)'">Saatsiz</div>
                        @for (c of boardColumns(); track $index) {
                            @if (c.kind === 'vaccines') {
                                <div class="border-l border-surface-100 dark:border-surface-800 p-1 flex flex-col gap-1 min-w-0 max-h-60 overflow-y-auto bg-amber-50/50 dark:bg-amber-950/20">
                                    @for (v of untimedShown(); track v.key) {
                                        <button
                                            type="button"
                                            class="w-full h-7 shrink-0 flex items-center gap-1.5 rounded-lg border border-l-[3px] px-2 text-left cursor-pointer shadow-sm hover:shadow-md whitespace-nowrap overflow-hidden"
                                            [class]="vaccineCard(v)"
                                            [appCalendarBubble]="vaccineBubble(v)"
                                            [attr.aria-label]="(v.timeSpecified ? vaccineClock(v) + ' mesai dışı ' : 'Saatsiz ') + v.petName + ', ' + v.vaccineName"
                                            (click)="vaccinePick.emit({ item: v, event: $event })"
                                            [attr.data-testid]="'calendar-vaccine-' + v.key"
                                        >
                                            @if (v.timeSpecified) {
                                                <span class="tabular-nums text-xs font-semibold text-muted-color shrink-0">{{ vaccineClock(v) }}</span>
                                            }
                                            <b class="text-[0.9643rem] truncate shrink-0 max-w-[55%]">{{ v.petName }}</b>
                                            <span class="text-[0.9286rem] text-muted-color truncate">· {{ v.vaccineName }}</span>
                                            @if (v.state === 'Overdue') {
                                                <span class="ml-auto shrink-0 rounded px-1 text-[0.7143rem] font-bold bg-red-600 text-white">!</span>
                                            }
                                        </button>
                                    }
                                    @if (untimedHidden()) {
                                        <button type="button" class="shrink-0 self-start px-1 text-xs font-semibold text-primary cursor-pointer hover:underline" (click)="untimedExpanded.set(true)" data-testid="calendar-untimed-more">
                                            +{{ untimedHidden() }} saatsiz aşı daha
                                        </button>
                                    } @else if (untimedExpanded()) {
                                        <button type="button" class="shrink-0 self-start px-1 text-xs font-semibold text-primary cursor-pointer hover:underline" (click)="untimedExpanded.set(false)">Daha az</button>
                                    }
                                </div>
                            } @else {
                                <div class="border-l border-surface-100 dark:border-surface-800"></div>
                            }
                        }
                    </div>
                }
            </div>

            <div #scroller class="overflow-x-auto" (scroll)="scrollX.set(scroller.scrollLeft)">
                <div class="grid" [style.min-width.rem]="rem(minWidth())" [style.grid-template-columns]="template()" data-grid-body>
                    <div class="sticky left-0 z-20 bg-surface-0 dark:bg-surface-900 border-r border-surface-100 dark:border-surface-800" [style.height.rem]="rem(height())">
                        <div class="relative h-full">
                            @for (m of hourMarks(); track m) {
                                <div class="absolute right-2 text-[0.8215rem] text-muted-color tabular-nums -translate-y-1/2 scroll-mt-32" [style.top.rem]="rem(y(m) + (m === start() ? 8 : 0))" [attr.data-minute]="m">{{ clock(m) }}</div>
                            }
                            @if (showNow()) {
                                <div class="absolute left-1 z-10 -translate-y-1/2 rounded-md bg-primary text-primary-contrast text-[0.7858rem] font-bold tabular-nums px-1.5 py-px" [style.top.rem]="rem(y(nowMinute()!))" data-testid="calendar-now">
                                    {{ clock(nowMinute()!) }}
                                </div>
                            }
                        </div>
                    </div>
                    @for (c of boardColumns(); track $index) {
                        <div class="relative border-l border-surface-100 dark:border-surface-800" [style.height.rem]="rem(height())">
                            @for (m of quarterLines(); track m) {
                                <div class="absolute inset-x-0 border-t" [class]="m % 60 === 0 ? 'border-surface-200 dark:border-surface-700' : 'border-dotted border-surface-100 dark:border-surface-800'" [style.top.rem]="rem(y(m))"></div>
                            }
                            @if (c.kind === 'vaccines') {
                                @for (v of vaccineRows(); track v.item.key) {
                                    <div class="absolute inset-x-0 z-10 px-1 py-0.5" [style.top.rem]="rem(v.top)" [style.height.rem]="rem(vaccineRowPx)">
                                        <button
                                            type="button"
                                            class="w-full h-full flex items-center gap-1.5 rounded-lg border border-l-[3px] px-2 text-left cursor-pointer shadow-sm hover:shadow-md whitespace-nowrap overflow-hidden"
                                            [class]="vaccineCard(v.item)"
                                            [appCalendarBubble]="vaccineBubble(v.item)"
                                            [attr.aria-label]="clock(v.minute) + ' ' + v.item.petName + ', ' + v.item.vaccineName"
                                            (click)="vaccinePick.emit({ item: v.item, event: $event })"
                                            [attr.data-testid]="'calendar-vaccine-' + v.item.key"
                                        >
                                            <span class="tabular-nums text-xs font-semibold text-muted-color shrink-0">{{ clock(v.minute) }}</span>
                                            <b class="text-[0.9643rem] truncate shrink-0 max-w-[55%]">{{ v.item.petName }}</b>
                                            <span class="text-[0.9286rem] text-muted-color truncate">· {{ v.item.vaccineName }}</span>
                                            @if (v.item.state === 'Overdue') {
                                                <span class="ml-auto shrink-0 rounded px-1 text-[0.7143rem] font-bold bg-red-600 text-white">!</span>
                                            }
                                        </button>
                                    </div>
                                }
                            } @else {
                                @for (m of rows(); track m) {
                                    @if (canCreate() && isOpen(m)) {
                                        <button
                                            type="button"
                                            class="group absolute inset-x-0 cursor-pointer hover:bg-primary-50 dark:hover:bg-primary-950/60 text-left"
                                            [style.top.rem]="rem(y(m))"
                                            [style.height.rem]="rem(rowPx())"
                                            [attr.aria-label]="'Yeni randevu ' + c.col.title + ' ' + clock(m)"
                                            (click)="slotPick.emit({ dateKey: dateKey(), vetId: c.col.vetId, resource: c.col.resource ?? null, minute: m })"
                                        >
                                            <span class="hidden group-hover:inline-flex group-focus:inline-flex items-center gap-1 px-2 pt-0.5 text-xs text-primary font-medium"
                                                ><i class="pi pi-plus !text-[0.7143rem]" aria-hidden="true"></i>{{ clock(m) }}</span
                                            >
                                        </button>
                                    } @else if (!isOpen(m)) {
                                        <div class="calendar-closed absolute inset-x-0" [style.top.rem]="rem(y(m))" [style.height.rem]="rem(rowPx())"></div>
                                    }
                                }
                                @for (b of c.col.blocks; track b.item.id) {
                                    <div class="absolute z-10 px-1" [style.padding-block.rem]="short(b) ? 0.0625 : 0.125" [style.top.rem]="rem(y(b.start))" [style.height.rem]="rem((b.end - b.start) * pxPerMin)" [style.left.%]="(b.lane / b.lanes) * 100" [style.width.%]="100 / b.lanes">
                                        <button
                                            type="button"
                                            class="w-full h-full flex gap-px text-left rounded-lg border border-l-[3px] px-2.5 overflow-hidden cursor-pointer shadow-sm hover:shadow-md"
                                            [class]="cardClass(b) + (short(b) ? ' flex-row items-center py-0' : ' flex-col py-1')"
                                            [appCalendarBubble]="bubble(b)"
                                            [attr.aria-label]="hint(b)"
                                            (click)="open.emit(b.item.id)"
                                            [attr.data-testid]="'calendar-block-' + b.item.id"
                                        >
                                            <span class="flex items-center gap-1.5 text-[0.8215rem] leading-4 whitespace-nowrap overflow-hidden min-w-0" [class]="tone(b) === 'room' ? '' : 'text-muted-color'" [class.flex-1]="short(b)">
                                                <b class="font-semibold tabular-nums shrink-0" [class]="tone(b) === 'room' ? '' : 'text-color'">{{ range(b) }}</b>
                                                @if (short(b)) {
                                                    <!-- Kısa randevu (ör. 15 dk) tek satır: saat, hasta ve sahibi; tür balonda -->
                                                    <span class="truncate min-w-0 font-bold" [class]="tone(b) === 'room' ? '' : 'text-color'" [class.line-through]="tone(b) === 'off'"
                                                        >{{ b.item.petName }} <span class="font-normal" [class]="tone(b) === 'room' ? 'opacity-85' : 'text-muted-color'">· {{ b.item.clientName }}</span></span
                                                    >
                                                } @else if (!tall(b)) {
                                                    <span class="truncate min-w-0"
                                                        >·
                                                        @if (isVaccination(b)) {
                                                            <i class="pi pi-shield !text-[0.7143rem]" aria-hidden="true"></i>
                                                        }
                                                        {{ kind(b) }}</span
                                                    >
                                                }
                                                @if (b.item.overrideSummary; as overridden) {
                                                    <!-- Gerekçeyle kaydedilen randevu (bulgu 5/52): hangi kural aşıldı ve neden. -->
                                                    <span
                                                        class="shrink-0 inline-flex items-center gap-1 rounded px-1 bg-amber-500 text-white text-[0.7143rem] leading-4"
                                                        [class.ml-auto]="!conflicts().has(b.item.id)"
                                                        [attr.title]="'Gerekçeyle kaydedildi (' + overridden + '): ' + (b.item.overrideReason ?? '')"
                                                        [attr.aria-label]="'Gerekçeyle kaydedildi: ' + overridden"
                                                        data-testid="calendar-override-badge"
                                                        ><i class="pi pi-flag !text-[0.7143rem]" aria-hidden="true"></i>{{ overridden }}</span
                                                    >
                                                }
                                                @if (conflicts().has(b.item.id)) {
                                                    <span class="ml-auto shrink-0 inline-flex items-center gap-1 rounded px-1 bg-red-600 text-white text-[0.7143rem] leading-4"
                                                        ><i class="pi pi-exclamation-triangle !text-[0.7143rem]" aria-hidden="true"></i>Çakışma</span
                                                    >
                                                }
                                                @if (statusBadge(b); as s) {
                                                    <span class="shrink-0 rounded px-1 text-[0.75rem] font-bold leading-4" [class]="s.cls + (conflicts().has(b.item.id) ? '' : ' ml-auto')">{{ s.text }}</span>
                                                }
                                            </span>
                                            @if (!short(b)) {
                                                <span class="block truncate text-[1.0358rem] leading-5 font-bold" [class.line-through]="tone(b) === 'off'"
                                                    >{{ b.item.petName }} <span class="font-normal text-[0.9286rem]" [class]="tone(b) === 'room' ? 'opacity-85' : 'text-muted-color'">· {{ b.item.clientName }}</span></span
                                                >
                                            }
                                            @if (tall(b)) {
                                                <span class="block truncate text-xs" [class]="tone(b) === 'room' ? 'opacity-85' : 'text-muted-color'">
                                                    @if (isVaccination(b)) {
                                                        <i class="pi pi-shield !text-[0.7143rem]" aria-hidden="true"></i>
                                                    }
                                                    {{ kind(b) }}
                                                </span>
                                            }
                                        </button>
                                    </div>
                                }
                            }
                            @if (showNow()) {
                                <div class="absolute inset-x-0 z-20 h-0.5 bg-primary pointer-events-none" [style.top.rem]="rem(y(nowMinute()!))" aria-hidden="true"></div>
                            }
                        </div>
                    }
                </div>
            </div>
        </div>
    `,
    styles: `
        .calendar-closed {
            background: repeating-linear-gradient(135deg, transparent 0 0.4286rem, color-mix(in srgb, var(--p-surface-400) 16%, transparent) 0.4286rem 0.5715rem);
        }
    `
})
export class AppointmentCalendarGridComponent {
    readonly dateKey = input.required<string>();
    readonly columns = input.required<DayBoardColumn[]>();
    /** `null`: aşı katmanı istenmiyor (filtre ya da yetki), "Aşılar" sütunu çizilmez. */
    readonly vaccines = input<DayBoardVaccines | null>(null);
    readonly start = input.required<number>();
    readonly end = input.required<number>();
    readonly working = input<WorkingDay | null>(null);
    readonly rowMinutes = input(30);
    readonly conflicts = input<ReadonlySet<string>>(new Set());
    readonly canCreate = input(false);
    /** Bugünün İstanbul dakikası (yalnız bugün gösterilirken); ana renkte şimdi çizgisi. */
    readonly nowMinute = input<number | null>(null);
    /** Kabul kuyruğu: randevu kimliği → bekliyor / muayenede. */
    readonly care = input<ReadonlyMap<string, CareMark>>(new Map());
    readonly clinicName = input('');
    /** Verilirse ızgara ilk çizimde bu saate kaydırılır (çalışma saati kısıtı kapalı klinikte 00–24 ızgarada 08:00). */
    readonly scrollToMinute = input<number | null>(null);

    readonly slotPick = output<CalendarSlotPick>();
    readonly open = output<string>();
    readonly vaccinePick = output<VaccinePick>();

    protected readonly pxPerMin = PX_PER_MIN;
    protected readonly rem = pxToRem;
    protected readonly vaccineRowPx = VACCINE_ROW_PX;
    protected readonly listOpen = signal(false);
    /** Gövdenin yatay kaydırması; sabit başlık aynı miktarda kayar. */
    protected readonly scrollX = signal(0);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private scrolledToMinute = false;

    private readonly vaccinesFirst = computed(() => this.columns().length >= MANY_COLUMNS);

    protected readonly boardColumns = computed<BoardColumn[]>(() => {
        const vets: BoardColumn[] = this.columns().map((col) => ({ kind: 'vet', col }));

        if (!this.vaccines()) {
            return vets;
        }

        return this.vaccinesFirst() ? [{ kind: 'vaccines' }, ...vets] : [...vets, { kind: 'vaccines' }];
    });

    protected readonly template = computed(
        () =>
            `${pxToRem(56)}rem ${this.boardColumns()
                .map((c) => (c.kind === 'vaccines' && this.vaccinesFirst() ? `${pxToRem(NARROW_VACCINE_PX)}rem` : `minmax(${pxToRem(COLUMN_MIN_PX)}rem, 1fr)`))
                .join(' ')}`
    );
    protected readonly minWidth = computed(() => 56 + this.boardColumns().length * COLUMN_MIN_PX);
    protected readonly height = computed(() => (this.end() - this.start()) * PX_PER_MIN + 8);
    protected readonly rowPx = computed(() => this.rowMinutes() * PX_PER_MIN);

    protected readonly rows = computed(() => steps(this.start(), this.end(), this.rowMinutes()));
    protected readonly quarterLines = computed(() => steps(this.start(), this.end(), 15));
    protected readonly hourMarks = computed(() => steps(this.start(), this.end() + 1, 60));
    protected readonly showNow = computed(() => {
        const now = this.nowMinute();

        return now !== null && now >= this.start() && now < this.end();
    });

    /** "Saatsiz" satırı: saatsiz aşılar, ardından mesai dışı saatli olanlar (saatiyle). */
    protected readonly untimedRow = computed(() => {
        const v = this.vaccines();

        return v ? [...v.untimed, ...v.afterHours] : [];
    });
    protected readonly untimedExpanded = signal(false);
    /** Kapalıyken `UNTIMED_LIMIT` taneye kadar hepsi; fazlasında bir eksiği ve "+N saatsiz aşı daha" (satır aynı boyda kalır). */
    protected readonly untimedShown = computed(() => {
        const all = this.untimedRow();

        return this.untimedExpanded() || all.length <= UNTIMED_LIMIT ? all : all.slice(0, UNTIMED_LIMIT - 1);
    });
    protected readonly untimedHidden = computed(() => this.untimedRow().length - this.untimedShown().length);

    /** Saatli aşılar sütunda alt alta; aynı dakikadakiler bir satır aşağı itilir (randevu bloğu değildir, yer kaplıyor görünmez). */
    protected readonly vaccineRows = computed(() => {
        let last = -Infinity;

        return (this.vaccines()?.timed ?? []).map((v) => {
            const top = Math.max(this.y(v.minute), last + VACCINE_ROW_PX + 2);

            last = top;

            return { ...v, top };
        });
    });

    constructor() {
        afterRenderEffect(() => {
            const minute = this.scrollToMinute();

            if (this.scrolledToMinute || minute === null || minute <= this.start()) {
                return;
            }

            this.scrolledToMinute = true;
            this.host.nativeElement.querySelector(`[data-minute="${minute}"]`)?.scrollIntoView({ block: 'start' });
        });
    }

    protected y(minute: number): number {
        return (minute - this.start()) * PX_PER_MIN;
    }

    protected clock(minute: number): string {
        return clockLabel(minute);
    }

    protected isOpen(minute: number): boolean {
        return isOpenAt(this.working(), minute);
    }

    protected badge(c: DayBoardColumn): string {
        return c.vetId ? initials(c.title) : '–';
    }

    protected tone(b: CalendarBlock): CalendarTone {
        return appointmentTone(b.item, this.care().get(b.item.id));
    }

    protected cardClass(b: CalendarBlock): string {
        return toneCardClass(this.tone(b)) + (this.conflicts().has(b.item.id) ? ' ring-1 ring-red-500 !border-red-500' : '');
    }

    protected vaccineCard(v: VaccinationCalendarItemVm): string {
        return toneCardClass(vaccineTone(v));
    }

    /** İki satıra yer yoksa (ör. 15 dakikalık randevu) kart tek satırdır: saat, hasta ve sahibi. */
    protected short(b: CalendarBlock): boolean {
        return (b.end - b.start) * PX_PER_MIN - 4 < 36;
    }

    /** Kart iki satırdan uzunsa tür üçüncü satırda; kısa kartta saatin yanında. */
    protected tall(b: CalendarBlock): boolean {
        return (b.end - b.start) * PX_PER_MIN - 4 >= 58;
    }

    protected range(b: CalendarBlock): string {
        return `${clockLabel(b.start)} – ${clockLabel(b.end)}`;
    }

    protected kind(b: CalendarBlock): string {
        return b.item.reasonName ?? b.item.appointmentTypeLabel;
    }

    protected isVaccination(b: CalendarBlock): boolean {
        return b.item.appointmentTypeLabel.startsWith('Aşı');
    }

    protected statusBadge(b: CalendarBlock): { text: string; cls: string } | null {
        const care = this.care().get(b.item.id);

        switch (this.tone(b)) {
            case 'wait':
                return { text: care?.kind === 'wait' && care.since ? waitingLabel(care.since, Date.now(), ' · ') : 'Bekliyor', cls: 'bg-amber-500 text-amber-950' };
            case 'room':
                return { text: 'Muayenede', cls: 'bg-white/20' };
            case 'overdue':
                return { text: 'Gecikmiş', cls: 'bg-red-600 text-white' };
            case 'done':
                return { text: '✓', cls: 'text-green-600 dark:text-green-400' };
            case 'off':
                return { text: appointmentStatusLabel(b.item.status), cls: 'text-muted-color' };
            default:
                return null;
        }
    }

    protected hint(b: CalendarBlock): string {
        return [this.range(b), `${b.item.petName} (${b.item.clientName})`, this.kind(b), b.item.veterinarianName || 'Hekim seçilmedi', this.statusBadge(b)?.text ?? b.item.statusLabel]
            .filter((p) => !!p)
            .join(' · ');
    }

    protected bubble(b: CalendarBlock): CalendarBubbleData {
        return appointmentBubble(b.item, this.clinicName());
    }

    protected vaccineBubble(v: VaccinationCalendarItemVm): CalendarBubbleData {
        return vaccinationBubble(v, this.clinicName());
    }

    protected vaccineClock(v: VaccinationCalendarItemVm): string {
        return toIstanbulTimeInputValue(v.atUtc ?? '') || '—';
    }
}

function steps(from: number, to: number, step: number): number[] {
    const out: number[] = [];

    for (let m = from; m < to; m += step) {
        out.push(m);
    }

    return out;
}

