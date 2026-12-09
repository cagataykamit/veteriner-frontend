import { mapPublicPlanCatalogDto } from '@/app/features/public/data/public-plan-catalog.mapper';

describe('public-plan-catalog.mapper (WEB-007)', () => {
    it('kuruşu TL yapar; KDV bayrağı, yıllık kural, kullanıcı sınırı ve aylık yapay zekâ kredisi yanıttan', () => {
        expect(
            mapPublicPlanCatalogDto({
                currency: 'try',
                vatIncluded: false,
                yearlyBilledMonths: 10,
                plans: [
                    { planCode: ' Basic ', name: 'Basic', maxUsers: 3, monthlyPriceMinor: 89000, yearlyPriceMinor: 890000, monthlyAiCredits: 0 },
                    { planCode: 'Premium', name: 'Premium', maxUsers: 15, monthlyPriceMinor: null, yearlyPriceMinor: null, monthlyAiCredits: 2000 }
                ]
            })
        ).toEqual({
            vatIncluded: false,
            yearlyBilledMonths: 10,
            paymentsEnabled: true,
            plans: [
                { apiCode: 'Basic', maxUsers: 3, monthlyPriceTry: 890, yearlyPriceTry: 8900, monthlyAiCredits: 0 },
                { apiCode: 'Premium', maxUsers: 15, monthlyPriceTry: null, yearlyPriceTry: null, monthlyAiCredits: 2000 }
            ]
        });
    });

    it('kodsuz paket atlanır; eksik sınır null olur', () => {
        const catalog = mapPublicPlanCatalogDto({ currency: 'TRY', yearlyBilledMonths: 10, plans: [{ planCode: '', maxUsers: 3 }, { planCode: 'Pro' }] });

        expect(catalog?.plans).toEqual([{ apiCode: 'Pro', maxUsers: null, monthlyPriceTry: null, yearlyPriceTry: null, monthlyAiCredits: null }]);
        expect(catalog?.vatIncluded).toBe(false);
    });

    it('ödeme şalteri (§7): alan yoksa ya da true ise açık; yalnız false kapalı ve paketler fiyatsız gelir', () => {
        const base = { currency: 'TRY', yearlyBilledMonths: 10 };

        expect(mapPublicPlanCatalogDto({ ...base, plans: [] })?.paymentsEnabled).toBe(true);
        expect(mapPublicPlanCatalogDto({ ...base, paymentsEnabled: null, plans: [] })?.paymentsEnabled).toBe(true);
        expect(mapPublicPlanCatalogDto({ ...base, paymentsEnabled: true, plans: [] })?.paymentsEnabled).toBe(true);

        const closed = mapPublicPlanCatalogDto({ ...base, paymentsEnabled: false, plans: [{ planCode: 'Pro', maxUsers: 5, monthlyPriceMinor: null, yearlyPriceMinor: null, monthlyAiCredits: 500 }] });

        expect(closed?.paymentsEnabled).toBe(false);
        expect(closed?.plans).toEqual([{ apiCode: 'Pro', maxUsers: 5, monthlyPriceTry: null, yearlyPriceTry: null, monthlyAiCredits: 500 }]);
    });

    it('TRY dışı para birimi, eksik ya da geçersiz yıllık kural ve boş yanıt kullanılmaz', () => {
        expect(mapPublicPlanCatalogDto({ currency: 'EUR', yearlyBilledMonths: 10, plans: [] })).toBeNull();
        expect(mapPublicPlanCatalogDto({ currency: 'TRY', plans: [] })).toBeNull();
        expect(mapPublicPlanCatalogDto({ currency: 'TRY', yearlyBilledMonths: 13, plans: [] })).toBeNull();
        expect(mapPublicPlanCatalogDto(null)).toBeNull();
    });
});
