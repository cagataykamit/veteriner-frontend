import { defaultExaminationDateTimeParts, examinationTimeSelectOptionsWithLegacy } from './examination-time-options.utils';

describe('examination-time-options.utils', () => {
    it('yeni muayene varsayılanı: bugün (İstanbul) ve şimdiki saat, aşağı yuvarlanmaz', () => {
        expect(defaultExaminationDateTimeParts(new Date('2026-10-08T06:14:00Z'))).toEqual({ date: '2026-10-08', time: '09:14' });
        // UTC gece yarısından önce, İstanbul'da ertesi gün.
        expect(defaultExaminationDateTimeParts(new Date('2026-10-08T21:37:00Z'))).toEqual({ date: '2026-10-09', time: '00:37' });
    });

    it('15 dk listesinde olmayan şimdiki saat "Şimdi" seçeneği olarak başa eklenir; listedeki saat eklenmez', () => {
        const { time } = defaultExaminationDateTimeParts(new Date('2026-10-08T06:14:00Z'));

        expect(examinationTimeSelectOptionsWithLegacy(time, 'Şimdi')[0]).toEqual({ value: '09:14', label: 'Şimdi: 09:14' });
        expect(examinationTimeSelectOptionsWithLegacy('09:15', 'Şimdi').some((o) => o.label.startsWith('Şimdi'))).toBe(false);
        expect(examinationTimeSelectOptionsWithLegacy('09:14')[0].label).toBe('Mevcut saat: 09:14');
    });
});
