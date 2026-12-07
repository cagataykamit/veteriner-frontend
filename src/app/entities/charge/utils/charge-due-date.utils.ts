import { addGregorianDaysToYmd, toIstanbulDateInputValue } from '@/app/shared/utils/date.utils';

/** Vade verilirken bugünden en çok bu kadar gün sonrası seçilebilir (`CHARGE_DUE_DATE_API_CONTRACT.md` K2; sunucu da denetler). */
export const MAX_DUE_DATE_DAYS_AHEAD = 365;

/** İstanbul takvimine göre bugün `yyyy-MM-dd` (vade alanının alt sınırı ve gecikme hesabı). */
export function istanbulTodayYmd(now: Date = new Date()): string {
    return toIstanbulDateInputValue(now.toISOString());
}

/** Vade alanının üst sınırı: bugün + 365 gün. */
export function maxDueDateYmd(today: string = istanbulTodayYmd()): string {
    return addGregorianDaysToYmd(today, MAX_DUE_DATE_DAYS_AHEAD) ?? today;
}

/** `yyyy-MM-dd` → `gg.aa.yyyy`; boşsa `—`. */
export function formatDueDate(ymd: string | null | undefined): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd?.trim() ?? '');

    return m ? `${m[3]}.${m[2]}.${m[1]}` : '—';
}

/** İki takvim günü arasındaki gün farkı (`to − from`). */
export function daysBetweenYmd(from: string, to: string): number {
    const a = Date.parse(`${from}T00:00:00Z`);
    const b = Date.parse(`${to}T00:00:00Z`);

    return Math.round((b - a) / 86_400_000);
}

export interface ChargeDueStatus {
    readonly label: string;
    readonly severity: 'danger' | 'warn' | 'secondary';
    /** Gecikme günü; gecikmemişse 0. */
    readonly daysOverdue: number;
}

/**
 * Ücret satırındaki vade etiketi. Sunucu kuralıyla aynı (`Charge.OverdueOn`): vade bugünden önce ve kalan varsa gecikmiş; vade günü
 * gecikme sayılmaz. Vadesiz ya da ödenmiş ücrette etiket yoktur.
 */
export function chargeDueStatus(dueDate: string | null | undefined, outstandingAmount: number | null | undefined, today: string = istanbulTodayYmd()): ChargeDueStatus | null {
    const due = dueDate?.trim();

    if (!due || outstandingAmount === 0) {
        return null;
    }

    const days = daysBetweenYmd(due, today);

    if (days > 0) {
        return { label: `Vadesi ${days} gün geçti`, severity: 'danger', daysOverdue: days };
    }

    return days === 0 ? { label: 'Vadesi bugün', severity: 'warn', daysOverdue: 0 } : { label: `Vade ${formatDueDate(due)}`, severity: 'secondary', daysOverdue: 0 };
}
