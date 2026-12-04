import type { ClientStatementLegacyEntriesDto, ClientStatementLineKind, ClientStatementPeriod } from '@/app/entities/client/models/client-statement-api.model';
import { formatDateDisplay, localDateYyyyMmDd } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

/** Ekstre dönemi: hazır aralıklar ve "Tüm hareketler" (açılış 0, ilk hareketten bugüne). */
export type ClientStatementPreset = 'thisMonth' | 'lastMonth' | 'thisYear' | 'all' | 'custom';

export const CLIENT_STATEMENT_DEFAULT_PRESET: ClientStatementPreset = 'thisYear';

export const CLIENT_STATEMENT_PRESET_OPTIONS: { label: string; value: ClientStatementPreset }[] = [
    { label: 'Bu ay', value: 'thisMonth' },
    { label: 'Geçen ay', value: 'lastMonth' },
    { label: 'Bu yıl', value: 'thisYear' },
    { label: 'Tüm hareketler', value: 'all' },
    { label: 'Özel', value: 'custom' }
];

/** Hazır dönem → `yyyy-MM-dd` aralığı (yerel takvim, iki uç dahil); `custom` için `null` (kullanıcı tarihleri seçer). */
export function clientStatementPresetPeriod(preset: ClientStatementPreset, today: Date = new Date()): ClientStatementPeriod | null {
    const y = today.getFullYear();
    const m = today.getMonth();

    switch (preset) {
        case 'thisMonth':
            return { from: localDateYyyyMmDd(new Date(y, m, 1)), to: localDateYyyyMmDd(today) };
        case 'lastMonth':
            return { from: localDateYyyyMmDd(new Date(y, m - 1, 1)), to: localDateYyyyMmDd(new Date(y, m, 0)) };
        case 'thisYear':
            return { from: localDateYyyyMmDd(new Date(y, 0, 1)), to: localDateYyyyMmDd(today) };
        case 'all':
            return { from: null, to: localDateYyyyMmDd(today) };
        default:
            return null;
    }
}

export const CLIENT_STATEMENT_KIND_LABELS: Record<ClientStatementLineKind, string> = {
    Charge: 'Ücret',
    Payment: 'Tahsilat',
    Credit: 'Kredi',
    Refund: 'İade'
};

/** Bakiye artı ise borç, eksi ise alacak; tutar işaretsiz yazılır (PDF ve WhatsApp metniyle aynı dil). */
export function clientStatementBalanceText(balance: number, currency = 'TRY'): string {
    const rounded = Math.round(balance * 100) / 100;
    const amount = formatMoney(Math.abs(rounded), currency);

    return rounded > 0 ? `${amount} borç` : rounded < 0 ? `${amount} alacak` : amount;
}

export function clientStatementPeriodText(from: string | null, to: string): string {
    return from ? `${formatDateDisplay(from)} – ${formatDateDisplay(to)}` : `İlk hareketten ${formatDateDisplay(to)} tarihine kadar`;
}

/** Eski programdan aktarılan hareketlerin bilgi notu (PDF'teki notla aynı içerik); hareket yoksa `null`. */
export function clientStatementLegacyNote(legacy: ClientStatementLegacyEntriesDto, currency = 'TRY'): string | null {
    if (legacy.count <= 0) {
        return null;
    }

    const range =
        legacy.firstOccurredOn && legacy.lastOccurredOn
            ? legacy.firstOccurredOn === legacy.lastOccurredOn
                ? `${formatDateDisplay(legacy.firstOccurredOn)}; `
                : `${formatDateDisplay(legacy.firstOccurredOn)} – ${formatDateDisplay(legacy.lastOccurredOn)}; `
            : '';

    return `Eski programdan aktarılan ${legacy.count} hesap hareketi (${range}borç ${formatMoney(legacy.debitTotal, currency)}, ` + `tahsilat ${formatMoney(legacy.creditTotal, currency)}) bu ekstrenin bakiyesine katılmaz; yalnız bilgi içindir.`;
}
