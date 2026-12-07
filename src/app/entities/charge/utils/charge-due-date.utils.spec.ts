import { chargeDueStatus, daysBetweenYmd, formatDueDate, maxDueDateYmd } from '@/app/entities/charge/utils/charge-due-date.utils';

describe('charge-due-date.utils (M7)', () => {
    const today = '2026-12-08';

    it('vade etiketi sunucu kuralıyla aynı: vade günü gecikme değil, ertesi gün gecikme; vadesiz ya da ödenmişse etiket yok', () => {
        expect(chargeDueStatus('2026-12-05', 100, today)).toEqual({ label: 'Vadesi 3 gün geçti', severity: 'danger', daysOverdue: 3 });
        expect(chargeDueStatus('2026-12-08', 100, today)).toEqual({ label: 'Vadesi bugün', severity: 'warn', daysOverdue: 0 });
        expect(chargeDueStatus('2026-12-20', 100, today)).toEqual({ label: 'Vade 20.12.2026', severity: 'secondary', daysOverdue: 0 });
        expect(chargeDueStatus(null, 100, today)).toBeNull();
        expect(chargeDueStatus('2026-12-05', 0, today)).toBeNull();
    });

    it('gün farkı, üst sınır (bugün + 365) ve tarih biçimi', () => {
        expect(daysBetweenYmd('2026-02-27', '2026-03-01')).toBe(2);
        expect(maxDueDateYmd(today)).toBe('2027-12-08');
        expect(formatDueDate('2027-01-05')).toBe('05.01.2027');
        expect(formatDueDate(null)).toBe('—');
    });
});
