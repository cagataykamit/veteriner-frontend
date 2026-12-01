import {
    clearPendingDiscountCode,
    discountNoteText,
    normalizeDiscountCodeInput,
    PENDING_DISCOUNT_CODE_KEY,
    readPendingDiscountCode,
    storePendingDiscountCode
} from './discount-code.utils';

describe('discount-code.utils (ADR-037)', () => {
    afterEach(() => sessionStorage.removeItem(PENDING_DISCOUNT_CODE_KEY));

    it('kodu büyük harfe çevirir, boşlukları ve Türkçe harfleri sunucuyla aynı biçimde indirger', () => {
        expect(normalizeDiscountCodeInput(' ışık 10 ')).toBe('ISIK10');
        expect(normalizeDiscountCodeInput('şeker-ğüöç')).toBe('SEKER-GUOC');
        expect(normalizeDiscountCodeInput('İzmir2026')).toBe('IZMIR2026');
        expect(normalizeDiscountCodeInput(null)).toBe('');
        expect(normalizeDiscountCodeInput('A'.repeat(40)).length).toBe(32);
    });

    it('indirim notu yüzde ve ay sayısını yazar', () => {
        expect(discountNoteText({ discountPercent: 10, discountMonths: 12 })).toBe('%10 indirim, ilk 12 ay');
        expect(discountNoteText({ discountPercent: 12.5, discountMonths: 12 })).toBe('%12,5 indirim, ilk 12 ay');
    });

    it('kurucu klinik kodu: önce ücretsiz ay, indirim ilk ödemeden itibaren sunucunun süresiyle (2026-12-01)', () => {
        expect(discountNoteText({ discountPercent: 20, discountMonths: 24, freeMonths: 3, priceLockMonths: 0 })).toBe(
            'denemeye ek 3 ay ücretsiz · %20 indirim · ilk ödemeden itibaren 24 ay'
        );
        expect(discountNoteText({ discountPercent: 15, discountMonths: 6 })).toBe('%15 indirim, ilk 6 ay');
    });

    it('fiyat kilidi genel koşul olarak sonda yazılır; "fiyat kilidi" sözü geçmez', () => {
        const note = discountNoteText({ discountPercent: 10, discountMonths: 12, freeMonths: 1, priceLockMonths: 18 });

        expect(note).toBe('denemeye ek 1 ay ücretsiz · %10 indirim · ilk ödemeden itibaren 12 ay · fiyatınız 18 ay sabit');
        expect(note).not.toContain('kilit');
        expect(discountNoteText({ discountPercent: 0, discountMonths: 12, freeMonths: 3, priceLockMonths: 24 })).toBe('denemeye ek 3 ay ücretsiz · fiyatınız 2 yıl sabit');
    });

    it('kod yalnız oturum belleğinde tutulur (çerez/localStorage yok)', () => {
        const localBefore = localStorage.length;
        const cookieBefore = document.cookie;

        storePendingDiscountCode('ISIK10');

        expect(readPendingDiscountCode()).toBe('ISIK10');
        expect(localStorage.length).toBe(localBefore);
        expect(document.cookie).toBe(cookieBefore);

        clearPendingDiscountCode();

        expect(readPendingDiscountCode()).toBeNull();
    });
});
