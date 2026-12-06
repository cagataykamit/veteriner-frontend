import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, input, model, output, signal, viewChild, ViewEncapsulation } from '@angular/core';
import { DatePickerModule } from 'primeng/datepicker';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { Popover, PopoverModule } from 'primeng/popover';
import { type DateInputLimit, resolveLimitMax } from '@/app/shared/forms/date-input/date-input-limits.utils';
import { formatDateInputValue, parseDateInputValue } from '@/app/shared/forms/date-input/date-input-value.utils';
import { type DateRange, dateRangeDayCount, type DateRangePreset, type DateRangePresetKey, formatDateRangeDisplay, istanbulTodayYmd, PAST_DATE_RANGE_PRESETS, resolveDateRangePresets } from '@/app/shared/forms/date-range-input/date-range-presets';

/** Telefon ve dar tablet: panel alttan açılan sayfa olur, takvim tek ay (iki ay ~48 rem). */
export const DATE_RANGE_SHEET_MEDIA_QUERY = '(max-width: 767.98px)';

/** PrimeNG takviminin gün şablonuna verdiği gün bilgisi (`month` 0 tabanlı). */
interface CalendarDay {
    readonly day: number;
    readonly month: number;
    readonly year: number;
    readonly today: boolean;
    readonly selectable: boolean;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const dayYmd = (d: CalendarDay): string => `${d.year}-${pad(d.month + 1)}-${pad(d.day)}`;

/** `yyyy-MM-dd` → takvim ayının ilk günü (yerel `Date`; takvim yerel tarihle çalışır). */
function monthStart(ymd: string, monthOffset = 0): Date {
    const [y, m] = ymd.split('-').map(Number);

    return new Date(y, m - 1 + monthOffset, 1);
}

/**
 * Tarih aralığı filtresi (liste ve rapor filtre çubukları; tasarım A "Yan liste, iki ay"). Tek alan aralığı okunur yazar
 * ("1–15 Aralık 2026"), × temizler. Panelde solda hazır dönemler (`presets`; varsayılan geçmişe dönük), sağda iki ay; takvimde iki
 * tıkla aralık seçilir, ikinci tıktan önce gezilen güne kadar önizleme görünür; alt satır ne beklendiğini ve gün sayısını söyler.
 * Seçim hemen uygulanır: hazır dönem ya da ikinci tık değeri yazar, `rangeChange` yayar ve paneli kapatır. Tek güne tıklanıp
 * panel kapatılırsa o gün seçilmiş sayılır. Yazarak giriş yoktur. 768 px altında panel alttan açılan sayfadır, takvim tek ay.
 *
 * Değer sayfanın mevcut alanlarıdır: `[(from)]` / `[(to)]` (`yyyy-MM-dd`, boş = `''`); URL ve backend sözleşmesi değişmez.
 * Yalnız bir uç gelirse (eski bağlantı, kayıtlı filtre) alan bunu okunur gösterir ("1 Ocak 2026 ve sonrası").
 * `limit` / `min`, tekil tarih alanıyla aynı sınırlardır; sınır dışı günler takvimde pasiftir.
 *
 * Biçem `assets/layout/_date-range-input.scss` içindedir (panel gövdeye taşınır, kapsülleme kapalı).
 *
 * Takvim PrimeNG DatePicker'dır (ızgara, klavye, Türkçe ay adları), ama seçimi ve boyamayı bu bileşen yapar: takvime değer
 * bağlanmaz, çünkü her değer yazımı görünen ayı değerin ayına atlatır. Takvim her açılışta yeniden kurulur (`defaultDate` ilk ay).
 */
@Component({
    selector: 'app-date-range-input',
    standalone: true,
    imports: [NgTemplateOutlet, DatePickerModule, DrawerModule, InputTextModule, PopoverModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'date-range-input' },
    template: `
        <button
            type="button"
            pInputText
            class="date-range-input-field"
            [class.date-range-input-field-open]="open()"
            [class.date-range-input-field-clearable]="showClear()"
            [attr.id]="inputId() || null"
            aria-haspopup="dialog"
            [attr.aria-expanded]="open()"
            [disabled]="disabled()"
            (click)="toggle($event)"
            data-testid="date-range-input"
        >
            <i class="pi pi-calendar" aria-hidden="true"></i>
            <span class="date-range-input-text" [class.date-range-input-placeholder]="!text()">{{ text() || placeholder() }}</span>
        </button>
        @if (showClear()) {
            <button type="button" class="date-range-input-clear" aria-label="Tarih aralığını temizle" (click)="clear()" data-testid="date-range-input-clear">
                <i class="pi pi-times" aria-hidden="true"></i>
            </button>
        }

        @if (sheet()) {
            <p-drawer [visible]="open()" (visibleChange)="$event || open.set(false)" position="bottom" header="Tarih aralığı" styleClass="date-range-sheet" [blockScroll]="true" (onShow)="revealActivePreset()" (onHide)="onClosed()">
                <ng-template #content><ng-container [ngTemplateOutlet]="panel" /></ng-template>
            </p-drawer>
        } @else {
            <p-popover #popover styleClass="date-range-popover" (onShow)="open.set(true)" (onHide)="onClosed()">
                <ng-template #content><ng-container [ngTemplateOutlet]="panel" /></ng-template>
            </p-popover>
        }

        <ng-template #panel>
            <div class="date-range-panel" role="dialog" aria-label="Tarih aralığı" data-testid="date-range-panel">
                <ul class="date-range-presets" aria-label="Hazır dönemler">
                    @for (p of presetList(); track p.key) {
                        <li>
                            <button type="button" [attr.aria-pressed]="activeKey() === p.key" (click)="pickPreset(p)">{{ p.label }}</button>
                        </li>
                    }
                    <li class="date-range-presets-divider" role="separator"></li>
                    <li>
                        <button type="button" [attr.aria-pressed]="activeKey() === 'custom'" (click)="customMode.set(true)">Özel tarih aralığı</button>
                    </li>
                </ul>
                <div class="date-range-months" (mouseleave)="hover.set('')">
                    <p-datepicker [inline]="true" selectionMode="range" [numberOfMonths]="sheet() ? 1 : 2" [defaultDate]="firstMonth()" [minDate]="minDate()" [maxDate]="maxDate()" [showOtherMonths]="false" (onSelect)="pickDay($event)">
                        <ng-template #date let-day>
                            <span class="date-range-day" [class]="dayClass(day)" [attr.data-day]="ymdOf(day)" (mouseenter)="hover.set(ymdOf(day))">
                                <span>{{ day.day }}</span>
                            </span>
                        </ng-template>
                    </p-datepicker>
                </div>
                <div class="date-range-footer" aria-live="polite" data-testid="date-range-footer">
                    @if (pending(); as start) {
                        <span
                            >Başlangıç <strong>{{ display({ from: start, to: start }) }}</strong> · şimdi bitiş gününe basın</span
                        >
                    } @else if (text()) {
                        <span>
                            <strong>{{ text() }}</strong>
                            @if (dayCount(); as count) {
                                · {{ count }} gün
                            }
                        </span>
                    } @else {
                        <span>Hazır bir dönem seçin ya da takvimde başlangıç gününe basın.</span>
                    }
                </div>
            </div>
        </ng-template>
    `
})
export class DateRangeInputComponent {
    readonly from = model('');
    readonly to = model('');
    /** Alanın kimliği (`app-filter-field` `labelFor`). */
    readonly inputId = input('');
    /** Hazır dönemler, sırasıyla; ileriye bakan ekran kendi listesini verir (randevular). */
    readonly presets = input<readonly DateRangePresetKey[]>(PAST_DATE_RANGE_PRESETS);
    /** Üst sınır politikası (tekil tarih alanıyla aynı): `past` = en geç bugün, `planned` = bugünden 5 yıl. */
    readonly limit = input<DateInputLimit>('none');
    /** En erken gün (`yyyy-MM-dd`). */
    readonly min = input<string | null>(null);
    /** × gösterilsin mi (aralığı zorunlu ekranlarda Temizle varsayılan döneme döndürür; orada da açık kalabilir). */
    readonly clearable = input(true);
    readonly placeholder = input('Tüm tarihler');
    readonly disabled = input(false);
    /** Seçim değişti (iki uç yazıldıktan sonra): sayfa filtreyi uygular. */
    readonly rangeChange = output<DateRange>();

    private readonly popover = viewChild<Popover>('popover');
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    readonly open = signal(false);
    readonly sheet = signal(false);
    /** Takvimde başlangıç seçildi, bitiş bekleniyor. */
    readonly pending = signal('');
    /** Bitiş beklenirken fareyle gezilen gün (önizleme). */
    readonly hover = signal('');
    /** "Özel tarih aralığı" basılı (hazır dönemle eşleşen aralıkta bile). */
    readonly customMode = signal(false);
    /** Hazır dönemlerin ve "bugün" çerçevesinin günü; panel her açılışta yenilenir. */
    private readonly today = signal(istanbulTodayYmd());

    private readonly range = computed<DateRange>(() => ({ from: this.from().trim(), to: this.to().trim() }));
    readonly text = computed(() => formatDateRangeDisplay(this.range()));
    readonly dayCount = computed(() => dateRangeDayCount(this.range()));
    readonly showClear = computed(() => this.clearable() && !this.disabled() && !!this.text());

    readonly maxYmd = computed(() => {
        this.today();
        const max = resolveLimitMax('date', this.limit());

        return max ? formatDateInputValue('date', max) : null;
    });
    readonly minDate = computed(() => parseDateInputValue('date', this.min()));
    readonly maxDate = computed(() => parseDateInputValue('date', this.maxYmd()));
    readonly presetList = computed<DateRangePreset[]>(() => resolveDateRangePresets(this.presets(), this.today(), this.maxYmd()));

    readonly activeKey = computed<DateRangePresetKey | 'custom' | ''>(() => {
        const { from, to } = this.range();

        if (this.customMode() || this.pending()) {
            return 'custom';
        }

        return this.presetList().find((p) => p.from === from && p.to === to)?.key ?? (from || to ? 'custom' : '');
    });

    /**
     * Takvimin ilk (sol) ayı: seçimin başladığı ay; iki ay görünürken seçim tek aydaysa ya da seçim yoksa o ay sağda kalır
     * (geçmişe dönük ekranda solda önceki ay, ileriye bakan ekranda sağda sonraki ay).
     */
    readonly firstMonth = computed(() => {
        const { from, to } = this.range();
        const anchor = from || to || this.today();
        const twoMonths = !this.sheet();
        const max = this.maxYmd();
        const futureOpen = !max || max > this.today();
        const sameMonth = !(from && to) || from.slice(0, 7) === to.slice(0, 7);

        return monthStart(anchor, twoMonths && sameMonth && !futureOpen ? -1 : 0);
    });

    constructor() {
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            const query = window.matchMedia(DATE_RANGE_SHEET_MEDIA_QUERY);
            const update = (): void => this.sheet.set(query.matches);

            update();
            query.addEventListener('change', update);
            inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
        }
    }

    readonly ymdOf = dayYmd;

    display(range: DateRange): string {
        return formatDateRangeDisplay(range);
    }

    toggle(event: Event): void {
        if (this.open()) {
            this.close();

            return;
        }

        this.today.set(istanbulTodayYmd());

        if (this.sheet()) {
            this.open.set(true);
        } else {
            this.popover()?.show(event, this.host);
        }
    }

    /** Alt sayfada dönem çipleri yatay kayar: basılı çip görünür alana getirilir. */
    revealActivePreset(): void {
        document.querySelector('.date-range-sheet .date-range-presets [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }

    close(): void {
        if (this.sheet()) {
            this.open.set(false);
        } else {
            this.popover()?.hide();
        }
    }

    /** Panel kapandı (seçimle, Esc, dışarı tıklama ya da kapat): tek güne tıklanmışsa o gün seçilir. */
    onClosed(): void {
        const start = this.pending();

        this.open.set(false);
        this.pending.set('');
        this.hover.set('');
        this.customMode.set(false);

        if (start) {
            this.commit({ from: start, to: start });
        }
    }

    pickPreset(preset: DateRangePreset): void {
        this.pending.set('');
        this.commit(preset);
        this.close();
    }

    /** Takvimde gün: ilk tık başlangıç, ikinci tık bitiş (önceki güne basılırsa ikisi yer değiştirir) ve uygular. */
    pickDay(date: Date): void {
        const ymd = formatDateInputValue('date', date);
        const start = this.pending();

        if (!start) {
            this.pending.set(ymd);
            this.customMode.set(true);

            return;
        }

        this.pending.set('');
        this.commit(start <= ymd ? { from: start, to: ymd } : { from: ymd, to: start });
        this.close();
    }

    clear(): void {
        this.pending.set('');
        this.commit({ from: '', to: '' });
    }

    /** Günün boyası: aralık bandı (`in`, uçlarda `start` / `end`), dolu uç (`edge`), önizleme, bugün, pasif. */
    dayClass(day: CalendarDay): string {
        const ymd = dayYmd(day);
        const start = this.pending();
        let lo = start || this.range().from;
        let hi = start ? this.hover() || '' : this.range().to;

        if (start && hi && hi < lo) {
            [lo, hi] = [hi, lo];
        }

        const span = !!lo && !!hi && lo !== hi;
        const weekday = new Date(day.year, day.month, day.day).getDay();
        const classes = ['date-range-day'];

        if (span && ymd > lo && ymd < hi) {
            classes.push('date-range-day-in');
        }

        if (span && ymd === lo) {
            classes.push('date-range-day-start');
        }

        if (span && ymd === hi) {
            classes.push('date-range-day-end');
        }

        if (ymd === lo || ymd === hi) {
            classes.push('date-range-day-edge');
        }

        if (start && span && ymd >= lo && ymd <= hi) {
            classes.push('date-range-day-preview');
        }

        if (weekday === 1 || day.day === 1) {
            classes.push('date-range-day-row-start');
        }

        if (weekday === 0 || day.day === new Date(day.year, day.month + 1, 0).getDate()) {
            classes.push('date-range-day-row-end');
        }

        if (day.today) {
            classes.push('date-range-day-today');
        }

        if (!day.selectable) {
            classes.push('date-range-day-disabled');
        }

        return classes.join(' ');
    }

    private commit(range: DateRange): void {
        const current = this.range();

        if (current.from === range.from && current.to === range.to) {
            return;
        }

        this.from.set(range.from);
        this.to.set(range.to);
        this.rangeChange.emit({ from: range.from, to: range.to });
    }
}
