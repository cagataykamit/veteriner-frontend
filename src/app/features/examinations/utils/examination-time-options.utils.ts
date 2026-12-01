import type { SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { toIstanbulDateTimeInputParts } from '@/app/shared/utils/date.utils';

const INTERVAL_MINUTES = 15;

/** Muayene saati seçimi — tam gün, 15 dk aralık (çalışma saati kısıtı yok). */
export function buildExaminationTimeSelectOptions(): SelectOption[] {
    const opts: SelectOption[] = [];

    for (let start = 0; start < 24 * 60; start += INTERVAL_MINUTES) {
        const hh = String(Math.floor(start / 60)).padStart(2, '0');
        const mm = String(start % 60).padStart(2, '0');
        const hm = `${hh}:${mm}`;

        opts.push({ value: hm, label: hm });
    }

    return opts;
}

export const EXAMINATION_TIME_SELECT_OPTIONS = buildExaminationTimeSelectOptions();

/** Slot dışı saati listede tutar: düzenlemede mevcut saat (randevu edit ile aynı UX), yeni muayenede şimdiki saat. */
export function examinationTimeSelectOptionsWithLegacy(legacyHm: string | null | undefined, label = 'Mevcut saat'): SelectOption[] {
    const legacy = legacyHm?.trim() ?? '';

    if (!legacy || EXAMINATION_TIME_SELECT_OPTIONS.some((o) => o.value === legacy)) {
        return EXAMINATION_TIME_SELECT_OPTIONS;
    }

    return [{ value: legacy, label: `${label}: ${legacy}` }, ...EXAMINATION_TIME_SELECT_OPTIONS];
}

/**
 * Yeni muayene varsayılanı: bugün (İstanbul) ve şimdiki saat, dakika hassasiyetinde (süreç denetimi 13: 20:24'te 20:15 önerilmez).
 * 15 dk listesinde yoksa `examinationTimeSelectOptionsWithLegacy(time, 'Şimdi')` ile listeye eklenir; kullanıcı değiştirebilir.
 */
export function defaultExaminationDateTimeParts(now: Date = new Date()): { date: string; time: string } {
    const parts = toIstanbulDateTimeInputParts(now.toISOString());

    return { date: parts.date, time: parts.time };
}
