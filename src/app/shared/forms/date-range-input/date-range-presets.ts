import { toIstanbulDateInputValue } from '@/app/shared/utils/date.utils';

/**
 * Tarih aralığı filtresinin değeri: iki uç da `yyyy-MM-dd` takvim günü (dahil), boş uç `''`. Sayfaların mevcut
 * `fromDateInput` / `toDateInput` alanlarıyla ve URL / backend sözleşmesiyle aynı biçim.
 */
export interface DateRange {
    readonly from: string;
    readonly to: string;
}

export type DateRangePresetKey = 'today' | 'yesterday' | 'tomorrow' | 'last7' | 'last15' | 'last30' | 'next7' | 'next30' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'lastYear';

export interface DateRangePreset extends DateRange {
    readonly key: DateRangePresetKey;
    readonly label: string;
}

const PRESET_LABELS: Record<DateRangePresetKey, string> = {
    today: 'Bugün',
    yesterday: 'Dün',
    tomorrow: 'Yarın',
    last7: 'Son 7 gün',
    last15: 'Son 15 gün',
    last30: 'Son 30 gün',
    next7: 'Önümüzdeki 7 gün',
    next30: 'Önümüzdeki 30 gün',
    thisMonth: 'Bu ay',
    lastMonth: 'Geçen ay',
    thisYear: 'Bu yıl',
    lastYear: 'Geçen yıl'
};

/** Varsayılan hazır dönemler: geçmişe dönük kayıt listeleri ve raporlar. İleriye bakan ekran kendi listesini verir (randevular). */
export const PAST_DATE_RANGE_PRESETS: readonly DateRangePresetKey[] = ['today', 'yesterday', 'last7', 'last15', 'last30', 'thisMonth', 'lastMonth', 'thisYear', 'lastYear'];

/** İleriye de bakan kayıtlar (randevular, aşı planı): önce yakın gelecek dönemleri, ardından geçmişe dönükler. */
export const PLANNED_DATE_RANGE_PRESETS: readonly DateRangePresetKey[] = ['today', 'tomorrow', 'next7', 'next30', 'thisMonth', 'yesterday', 'last7', 'last30', 'lastMonth'];

const MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** `yyyy-MM-dd` → UTC gece yarısı (saat dilimi ve yaz saati kaymasız gün hesabı); geçersizse `null`. */
function ymdToUtc(ymd: string): Date | null {
    const m = YMD.exec(ymd);

    if (!m) {
        return null;
    }

    const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));

    return date.getUTCDate() === Number(m[3]) ? date : null;
}

function utcToYmd(date: Date): string {
    return date.toISOString().slice(0, 10);
}

/** Yıl, ay (0 tabanlı, taşabilir) ve gün → `yyyy-MM-dd`; gün 0 önceki ayın son günüdür. */
function ymdOf(year: number, month: number, day: number): string {
    return utcToYmd(new Date(Date.UTC(year, month, day)));
}

/** Europe/Istanbul takvim günü (`yyyy-MM-dd`): hazır dönemler tarayıcı saatine değil kliniğin gününe göre hesaplanır. */
export function istanbulTodayYmd(now: Date = new Date()): string {
    return toIstanbulDateInputValue(now.toISOString());
}

/** Hazır dönemin aralığı; `today` İstanbul günüdür. Uçlar dahildir. */
function presetRange(key: DateRangePresetKey, today: string): DateRange {
    const t = ymdToUtc(today)!;
    const y = t.getUTCFullYear();
    const mo = t.getUTCMonth();
    const d = t.getUTCDate();
    const shift = (days: number): string => ymdOf(y, mo, d + days);

    switch (key) {
        case 'today':
            return { from: today, to: today };
        case 'yesterday':
            return { from: shift(-1), to: shift(-1) };
        case 'tomorrow':
            return { from: shift(1), to: shift(1) };
        case 'last7':
            return { from: shift(-6), to: today };
        case 'last15':
            return { from: shift(-14), to: today };
        case 'last30':
            return { from: shift(-29), to: today };
        case 'next7':
            return { from: today, to: shift(6) };
        case 'next30':
            return { from: today, to: shift(29) };
        case 'thisMonth':
            return { from: ymdOf(y, mo, 1), to: ymdOf(y, mo + 1, 0) };
        case 'lastMonth':
            return { from: ymdOf(y, mo - 1, 1), to: ymdOf(y, mo, 0) };
        case 'thisYear':
            return { from: ymdOf(y, 0, 1), to: ymdOf(y, 11, 31) };
        case 'lastYear':
            return { from: ymdOf(y - 1, 0, 1), to: ymdOf(y - 1, 11, 31) };
    }
}

/**
 * Hazır dönemler, sırasıyla. Üst sınır (`max`, ör. geçmişe dönük ekranda bugün) dönemin sonunu kırpar: "Bu ay" = ayın 1'i – bugün,
 * "Bu yıl" = 1 Ocak – bugün; tamamen sınırın dışında kalan dönem listeye girmez.
 */
export function resolveDateRangePresets(keys: readonly DateRangePresetKey[], today: string = istanbulTodayYmd(), max: string | null = null): DateRangePreset[] {
    return keys.flatMap((key) => {
        const range = presetRange(key, today);
        const to = max && range.to > max ? max : range.to;

        return range.from > to ? [] : [{ key, label: PRESET_LABELS[key], from: range.from, to }];
    });
}

/** Ayın 1'i – bugün (İstanbul): dönem raporlarının varsayılan aralığı ("Bu ay", bugünle kırpılmış). */
export function monthToDateRange(today: string = istanbulTodayYmd()): DateRange {
    const { from, to } = resolveDateRangePresets(['thisMonth'], today, today)[0];

    return { from, to };
}

/** Aralığın gün sayısı (iki uç dahil); uçlardan biri yoksa `null`. */
export function dateRangeDayCount(range: DateRange): number | null {
    const from = ymdToUtc(range.from);
    const to = ymdToUtc(range.to);

    return from && to ? Math.round(Math.abs(to.getTime() - from.getTime()) / MS_PER_DAY) + 1 : null;
}

function longDate(date: Date): string {
    return `${date.getUTCDate()} ${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/**
 * Okunur aralık: "1 Ocak – 31 Aralık 2026"; aynı ayda "1–15 Aralık 2026"; tek gün "6 Aralık 2026"; yıl değişirse iki yıl da yazılır.
 * Tek uç (eski bağlantı ya da kayıtlı filtre): "1 Ocak 2026 ve sonrası" / "31 Ocak 2026 ve öncesi". İkisi de boşsa `''`.
 */
export function formatDateRangeDisplay(range: DateRange): string {
    const from = ymdToUtc(range.from);
    const to = ymdToUtc(range.to);

    if (!from || !to) {
        return from ? `${longDate(from)} ve sonrası` : to ? `${longDate(to)} ve öncesi` : '';
    }

    const [a, b] = from <= to ? [from, to] : [to, from];

    if (a.getTime() === b.getTime()) {
        return longDate(a);
    }

    if (a.getUTCFullYear() !== b.getUTCFullYear()) {
        return `${longDate(a)} – ${longDate(b)}`;
    }

    if (a.getUTCMonth() !== b.getUTCMonth()) {
        return `${a.getUTCDate()} ${MONTH_NAMES[a.getUTCMonth()]} – ${longDate(b)}`;
    }

    return `${a.getUTCDate()}–${longDate(b)}`;
}
