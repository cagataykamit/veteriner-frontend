import { dateRangeDayCount, formatDateRangeDisplay, istanbulTodayYmd, monthToDateRange, PAST_DATE_RANGE_PRESETS, PLANNED_DATE_RANGE_PRESETS, resolveDateRangePresets } from './date-range-presets';

describe('date-range-presets', () => {
    const byKey = (today: string, max: string | null = null) =>
        Object.fromEntries(resolveDateRangePresets(['today', 'yesterday', 'tomorrow', 'last7', 'last15', 'last30', 'next7', 'next30', 'thisMonth', 'lastMonth', 'thisYear', 'lastYear'], today, max).map((p) => [p.key, p]));

    it('dönemler İstanbul gününe göre: UTC 21:30 İstanbul’da ertesi gün', () => {
        expect(istanbulTodayYmd(new Date('2026-12-06T21:30:00Z'))).toBe('2026-12-07');
        expect(istanbulTodayYmd(new Date('2026-12-06T20:59:00Z'))).toBe('2026-12-06');
    });

    it('geçmiş ve ileri dönemler, uçlar dahil', () => {
        const p = byKey('2026-12-06');

        expect(p['today']).toMatchObject({ label: 'Bugün', from: '2026-12-06', to: '2026-12-06' });
        expect(p['yesterday']).toMatchObject({ from: '2026-12-05', to: '2026-12-05' });
        expect(p['tomorrow']).toMatchObject({ label: 'Yarın', from: '2026-12-07', to: '2026-12-07' });
        expect(p['last7']).toMatchObject({ from: '2026-11-30', to: '2026-12-06' });
        expect(p['last15']).toMatchObject({ from: '2026-11-22', to: '2026-12-06' });
        expect(p['last30']).toMatchObject({ from: '2026-11-07', to: '2026-12-06' });
        expect(p['next7']).toMatchObject({ label: 'Önümüzdeki 7 gün', from: '2026-12-06', to: '2026-12-12' });
        expect(p['next30']).toMatchObject({ from: '2026-12-06', to: '2027-01-04' });
        expect(p['thisMonth']).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
        expect(p['lastMonth']).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
        expect(p['thisYear']).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
        expect(p['lastYear']).toMatchObject({ from: '2025-01-01', to: '2025-12-31' });
    });

    it('ay ve yıl geçişleri: 1 Mart’ta dün 28 Şubat, geçen ay Şubat; 1 Ocak’ta geçen ay geçen yılın Aralık’ı', () => {
        expect(byKey('2027-03-01')['yesterday']).toMatchObject({ from: '2027-02-28' });
        expect(byKey('2027-03-01')['lastMonth']).toMatchObject({ from: '2027-02-01', to: '2027-02-28' });
        expect(byKey('2028-03-01')['lastMonth']).toMatchObject({ to: '2028-02-29' });
        expect(byKey('2027-01-01')['lastMonth']).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
    });

    it('üst sınır dönemin sonunu kırpar; tamamen ileride kalan dönem listeye girmez', () => {
        const p = byKey('2026-12-06', '2026-12-06');

        expect(p['thisMonth']).toMatchObject({ from: '2026-12-01', to: '2026-12-06' });
        expect(p['thisYear']).toMatchObject({ from: '2026-01-01', to: '2026-12-06' });
        expect(p['next7']).toMatchObject({ from: '2026-12-06', to: '2026-12-06' });
        expect(p['tomorrow']).toBeUndefined();
        expect(p['lastYear']).toMatchObject({ to: '2025-12-31' });
    });

    it('dönem raporlarının varsayılanı ayın 1’i – bugün', () => {
        expect(monthToDateRange('2026-12-06')).toEqual({ from: '2026-12-01', to: '2026-12-06' });
        expect(monthToDateRange('2027-01-01')).toEqual({ from: '2027-01-01', to: '2027-01-01' });
    });

    it('verilen sırayı korur; varsayılan liste geçmişe dönüktür', () => {
        expect(resolveDateRangePresets(PAST_DATE_RANGE_PRESETS, '2026-12-06').map((p) => p.label)).toEqual(['Bugün', 'Dün', 'Son 7 gün', 'Son 15 gün', 'Son 30 gün', 'Bu ay', 'Geçen ay', 'Bu yıl', 'Geçen yıl']);
    });

    it('ileriye de bakan liste (randevular, aşılar) önce yakın gelecek dönemleri verir', () => {
        expect(resolveDateRangePresets(PLANNED_DATE_RANGE_PRESETS, '2026-12-06').map((p) => p.label)).toEqual(['Bugün', 'Yarın', 'Önümüzdeki 7 gün', 'Önümüzdeki 30 gün', 'Bu ay', 'Dün', 'Son 7 gün', 'Son 30 gün', 'Geçen ay']);
    });

    it('okunur aralık metni', () => {
        expect(formatDateRangeDisplay({ from: '2026-01-01', to: '2026-12-31' })).toBe('1 Ocak – 31 Aralık 2026');
        expect(formatDateRangeDisplay({ from: '2026-12-01', to: '2026-12-15' })).toBe('1–15 Aralık 2026');
        expect(formatDateRangeDisplay({ from: '2026-12-06', to: '2026-12-06' })).toBe('6 Aralık 2026');
        expect(formatDateRangeDisplay({ from: '2025-12-20', to: '2026-01-10' })).toBe('20 Aralık 2025 – 10 Ocak 2026');
        expect(formatDateRangeDisplay({ from: '2026-12-15', to: '2026-12-01' })).toBe('1–15 Aralık 2026');
        expect(formatDateRangeDisplay({ from: '', to: '' })).toBe('');
    });

    it('tek uçlu aralık (eski bağlantı) okunur yazılır', () => {
        expect(formatDateRangeDisplay({ from: '2026-01-01', to: '' })).toBe('1 Ocak 2026 ve sonrası');
        expect(formatDateRangeDisplay({ from: '', to: '2026-01-31' })).toBe('31 Ocak 2026 ve öncesi');
        expect(formatDateRangeDisplay({ from: 'bozuk', to: '' })).toBe('');
    });

    it('gün sayısı iki ucu da sayar; yaz saati geçişinden etkilenmez', () => {
        expect(dateRangeDayCount({ from: '2026-01-01', to: '2026-12-31' })).toBe(365);
        expect(dateRangeDayCount({ from: '2026-03-01', to: '2026-03-31' })).toBe(31);
        expect(dateRangeDayCount({ from: '2026-12-06', to: '2026-12-06' })).toBe(1);
        expect(dateRangeDayCount({ from: '2026-12-06', to: '' })).toBeNull();
    });
});
