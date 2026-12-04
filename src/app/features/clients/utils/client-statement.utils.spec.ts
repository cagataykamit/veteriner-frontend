import { clientStatementBalanceText, clientStatementLegacyNote, clientStatementPeriodText, clientStatementPresetPeriod } from '@/app/features/clients/utils/client-statement.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

describe('client-statement.utils', () => {
    const today = new Date(2026, 11, 4);

    it('hazır dönemler: tüm hareketlerde başlangıç boş, özelde aralık yok', () => {
        expect(clientStatementPresetPeriod('thisYear', today)).toEqual({ from: '2026-01-01', to: '2026-12-04' });
        expect(clientStatementPresetPeriod('lastMonth', today)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
        expect(clientStatementPresetPeriod('all', today)).toEqual({ from: null, to: '2026-12-04' });
        expect(clientStatementPresetPeriod('custom', today)).toBeNull();
    });

    it('bakiye yönü: artı borç, eksi alacak, sıfırda yön yok', () => {
        expect(clientStatementBalanceText(1250)).toBe(`${formatMoney(1250)} borç`);
        expect(clientStatementBalanceText(-300)).toBe(`${formatMoney(300)} alacak`);
        expect(clientStatementBalanceText(0)).toBe(formatMoney(0));
        expect(clientStatementBalanceText(-0.001)).toBe(formatMoney(0));
    });

    it('dönem metni başlangıç yoksa ilk hareketten', () => {
        expect(clientStatementPeriodText('2026-11-01', '2026-12-04')).toBe('01.11.2026 – 04.12.2026');
        expect(clientStatementPeriodText(null, '2026-12-04')).toBe('İlk hareketten 04.12.2026 tarihine kadar');
    });

    it('eski program notu: hareket yoksa yok, varsa sayı, aralık ve toplamlar', () => {
        expect(clientStatementLegacyNote({ count: 0, debitTotal: 0, creditTotal: 0, firstOccurredOn: null, lastOccurredOn: null })).toBeNull();

        const note = clientStatementLegacyNote({ count: 3, debitTotal: 900, creditTotal: 400, firstOccurredOn: '2024-01-05', lastOccurredOn: '2025-06-01' });

        expect(note).toBe(`Eski programdan aktarılan 3 hesap hareketi (05.01.2024 – 01.06.2025; borç ${formatMoney(900)}, tahsilat ${formatMoney(400)}) bu ekstrenin bakiyesine katılmaz; yalnız bilgi içindir.`);
    });
});
