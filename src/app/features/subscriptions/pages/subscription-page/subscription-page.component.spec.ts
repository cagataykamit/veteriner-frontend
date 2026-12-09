import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { MockedObject } from 'vitest';
import { NEVER, of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { SUBSCRIPTIONS_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ExampleClinicService } from '@/app/entities/example-clinic/services/example-clinic.service';
import { DiscountCodesService } from '@/app/entities/sales-partner/services/discount-codes.service';
import type { PendingPlanChangeVm, SubscriptionCheckoutSessionVm, SubscriptionPlanFitVm, SubscriptionSummaryVm } from '@/app/entities/subscription/models/subscription-vm.model';
import { CheckoutAlreadyPaidError, PlanLimitsExceededError } from '@/app/entities/subscription/services/subscription-checkout.errors';
import { SubscriptionsService } from '@/app/entities/subscription/services/subscriptions.service';
import { SubscriptionPageComponent } from './subscription-page.component';

const STORED_SESSION_KEY = 'veteriner.subscription.checkoutSessionId';

const summary = (over: Partial<SubscriptionSummaryVm> = {}): SubscriptionSummaryVm => ({
    tenantId: 't1',
    tenantName: 'Merkez Pati Kliniği',
    planCode: 'pro',
    planName: 'Pro',
    statusRaw: 1,
    status: 'active',
    trialStartsAtUtc: null,
    trialEndsAtUtc: null,
    daysRemaining: 20,
    currentPeriodStartUtc: '2026-10-01T00:00:00Z',
    currentPeriodEndUtc: '2099-11-01T00:00:00Z',
    billingCycleAnchorUtc: null,
    nextBillingAtUtc: '2099-11-01T00:00:00Z',
    pendingPlanChange: null,
    rejectedPlanChange: null,
    isReadOnly: false,
    canManageSubscription: true,
    availablePlans: [
        { code: 'basic', name: 'Basic', description: 'Küçük klinikler için', maxUsers: 3, monthlyPriceTry: 890, yearlyPriceTry: 8900 },
        { code: 'pro', name: 'Pro', description: 'Büyüyen klinikler için', maxUsers: 5, monthlyPriceTry: 1790, yearlyPriceTry: 17900 },
        { code: 'premium', name: 'Premium', description: 'Çok şubeli kurumlar için', maxUsers: null, monthlyPriceTry: null, yearlyPriceTry: null }
    ],
    billingPeriod: 'Monthly',
    paymentsEnabled: true,
    ...over
});

const session = (over: Partial<SubscriptionCheckoutSessionVm> = {}): SubscriptionCheckoutSessionVm => ({
    checkoutSessionId: 'cs-1',
    tenantId: 't1',
    currentPlanCode: 'pro',
    targetPlanCode: 'premium',
    statusRaw: 'open',
    status: 'open',
    provider: 'iyzico',
    checkoutUrl: 'https://odeme.example/cs-1',
    canContinue: true,
    expiresAtUtc: '2099-11-01T10:00:00Z',
    externalReference: null,
    proratedChargeMinor: null,
    chargeCurrencyCode: null,
    prorationRatio: null,
    billingPeriod: 'Monthly',
    duplicatePaymentRefund: false,
    trialPlanChangeApplied: false,
    ...over
});

const pendingDowngrade: PendingPlanChangeVm = {
    currentPlanCode: 'pro',
    targetPlanCode: 'basic',
    changeTypeRaw: 'Downgrade',
    changeType: 'downgrade',
    statusRaw: 'Scheduled',
    status: 'scheduled',
    effectiveAtUtc: '2099-11-01T00:00:00Z',
    fit: null
};

const basicFit: SubscriptionPlanFitVm = {
    targetPlanCode: 'Basic',
    maxActiveClinics: 1,
    maxUsers: 3,
    activeClinicCount: 2,
    memberCount: 5,
    pendingInviteCount: 0,
    excessClinicCount: 1,
    excessUserCount: 2
};

describe('SubscriptionPageComponent', () => {
    let fixture: ComponentFixture<SubscriptionPageComponent>;
    let service: MockedObject<SubscriptionsService>;
    let claims: string[];
    let queryParams: Record<string, string>;
    const tenantReadOnly = { applySummary: vi.fn().mockName('TenantReadOnlyContextService.applySummary') };

    const el = () => fixture.nativeElement as HTMLElement;
    const text = () => el().textContent ?? '';
    const buttons = () => Array.from(el().querySelectorAll('button')) as HTMLButtonElement[];
    const buttonLabels = () => buttons().map((b) => b.textContent?.trim() ?? '');

    const button = (label: string) => {
        const b = buttons().find((x) => x.textContent?.trim() === label);

        if (!b) {
            throw new Error(`Düğme yok: ${label}; mevcut: ${buttonLabels().join(' | ')}`);
        }

        return b;
    };

    const click = (label: string) => {
        button(label).click();
        fixture.detectChanges();
    };

    const chooseYearly = () => {
        const yearly = Array.from(el().querySelectorAll('p-selectbutton p-togglebutton')).find((x) => x.textContent?.trim() === 'Yıllık') as HTMLElement;

        yearly.click();
        fixture.detectChanges();
    };

    const render = () => {
        TestBed.configureTestingModule({
            imports: [SubscriptionPageComponent],
            providers: [
                provideRouter([]),
                { provide: SubscriptionsService, useValue: service },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c), getAccessToken: () => null, activeClinicLabel: () => 'Merkez Pati Kliniği' } },
                { provide: TenantReadOnlyContextService, useValue: tenantReadOnly },
                { provide: DiscountCodesService, useValue: { getSubscriptionDiscount: () => NEVER, applySubscriptionDiscount: () => NEVER } },
                { provide: ExampleClinicService, useValue: { getStatus: () => NEVER, load: () => NEVER, clear: () => NEVER } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } }
            ]
        });
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(SubscriptionPageComponent);
        fixture.detectChanges();
    };

    beforeEach(() => {
        sessionStorage.clear();
        claims = [SUBSCRIPTIONS_MANAGE_CLAIM];
        queryParams = {};
        tenantReadOnly.applySummary.mockReset();
        service = {
            getSubscriptionSummary: vi.fn().mockName('SubscriptionsService.getSubscriptionSummary'),
            getPendingPlanChange: vi.fn().mockName('SubscriptionsService.getPendingPlanChange'),
            startCheckout: vi.fn().mockName('SubscriptionsService.startCheckout'),
            getCheckout: vi.fn().mockName('SubscriptionsService.getCheckout'),
            finalizeCheckout: vi.fn().mockName('SubscriptionsService.finalizeCheckout'),
            cancelCheckout: vi.fn().mockName('SubscriptionsService.cancelCheckout'),
            scheduleDowngrade: vi.fn().mockName('SubscriptionsService.scheduleDowngrade'),
            cancelPendingPlanChange: vi.fn().mockName('SubscriptionsService.cancelPendingPlanChange')
        } as unknown as MockedObject<SubscriptionsService>;
        service.getSubscriptionSummary.mockReturnValue(of(summary()));
        service.getPendingPlanChange.mockReturnValue(of(null));
    });

    afterEach(() => {
        fixture?.destroy();
        sessionStorage.clear();
    });

    describe('yükleme, hata ve boş durumlar', () => {
        it('özet gelene kadar yükleniyor durumu gösterilir', () => {
            service.getSubscriptionSummary.mockReturnValue(NEVER);
            render();

            expect(text()).toContain('Abonelik özeti yükleniyor…');
            expect(text()).not.toContain('Kurum özeti');
        });

        it('özet alınamazsa hata durumu ve Tekrar dene ile yeniden yükleme', () => {
            service.getSubscriptionSummary.mockReturnValue(throwError(() => new Error('Sunucuya ulaşılamadı.')));
            render();

            expect(text()).toContain('Abonelik özeti alınamadı');
            expect(text()).toContain('Sunucuya ulaşılamadı.');

            service.getSubscriptionSummary.mockReturnValue(of(summary()));
            click('Tekrar dene');

            expect(service.getSubscriptionSummary).toHaveBeenCalledTimes(2);
            expect(text()).toContain('Kurum özeti');
        });

        it('plan listesi boşsa boş durum metni', () => {
            service.getSubscriptionSummary.mockReturnValue(of(summary({ availablePlans: [] })));
            render();

            expect(text()).toContain('Plan listesi bulunamadı.');
        });

        it('plan fiyatı ve kullanıcı sınırı özetten (WEB-007); yıllık seçilince yıllık tutar; fiyatsız planda tutar ve klinik sınırı yok', () => {
            render();
            const card = (title: string): string =>
                Array.from(el().querySelectorAll('app-subscription-plan-cards .grid > div'))
                    .find((d) => d.querySelector('.font-medium.break-words')?.textContent?.trim() === title)
                    ?.textContent ?? '';

            expect(card('Temel')).toContain('₺890 / ay');
            expect(card('Temel')).toContain('3 kullanıcı');
            // Sınır kutucuklarında yalnız kullanıcı var; klinik sınırı backend'de yok (paket maddeleri ayrı listede).
            const limitTiles = Array.from(el().querySelectorAll('app-subscription-plan-cards .grid > div .uppercase')).map((t) => t.textContent?.trim());

            expect(limitTiles).not.toContain('Klinik');
            expect(limitTiles).toContain('Kullanıcı');
            expect(card('Profesyonel')).toContain('₺1.790 / ay');
            expect(card('Kurumsal')).toContain('Kurumsal');
            expect(card('Kurumsal')).not.toContain('₺');
            expect(text()).not.toContain('İletişime geçin');

            chooseYearly();

            expect(card('Temel')).toContain('₺8.900 / yıl');
        });

        it('ilk yüklemede özet önbelleği atlanmaz ve salt okunur bağlamına uygulanır', () => {
            render();

            expect(service.getSubscriptionSummary).toHaveBeenCalledWith({ bustCache: false });
            expect(service.getPendingPlanChange).toHaveBeenCalledWith({ bustCache: false });
            expect(tenantReadOnly.applySummary).toHaveBeenCalledWith(expect.objectContaining({ tenantName: 'Merkez Pati Kliniği', pendingPlanChange: null }));
        });
    });

    describe('görünür metin ve düğmeler', () => {
        it('etkin aylık abonelikte özet, dönem, erişim ve plan kartları', () => {
            render();
            const t = text();

            for (const s of ['Abonelik', 'Kurum özeti', 'Merkez Pati Kliniği', 'Mevcut plan', 'Profesyonel', 'Dönem bilgisi', 'Ödeme dönemi', 'Aylık', 'Dönem başlangıcı', 'Dönem sonu', 'Sonraki yenileme', 'Kalan gün', '20 gün']) {
                expect(t).toContain(s);
            }

            expect(t).toContain('Erişim durumu');
            expect(t).toContain('Kurum erişimi');
            expect(t).toContain('Aktif');
            expect(t).toContain('Evet');
            expect(t).toContain('Paket yükseltmeleri güvenli ödeme adımıyla tamamlanır.');
            expect(t).toContain('Kullanılabilir planlar');
            expect(t).toContain('Temel');
            expect(t).toContain('Kurumsal');
            expect(t).toContain('Mevcut');
            // Paket metni tanıtım sitesiyle aynı kaynaktan; backend açıklaması (Küçük klinikler için) gösterilmez.
            expect(t).toContain('Kimin için: Tek şubeli, küçük ekipli klinik');
            expect(t).toContain("Temel'deki her şey, artı:");
            expect(t).not.toContain('Küçük klinikler için');
            expect(t).toContain('Yıllık ödemede 2 ay hediye: 12 ay için 10 ay ücreti alınır.');
            expect(t).toContain('Bilgi');
            expect(t).toContain('Ödemeler iyzico altyapısı üzerinden güvenli şekilde tamamlanır.');
            expect(t).toContain('Paket düşürme işlemleri mevcut fatura dönemi sonunda uygulanır.');
            expect(t).toContain('Ödeme durumu');
            expect(t).toContain('Henüz başlatılmış bir ödeme işlemi bulunmuyor.');

            const labels = buttonLabels();

            expect(labels).toContain('Dönem sonunda bu pakete geç');
            expect(labels).toContain('Hemen yükselt');
            expect(labels).not.toContain('Yıllığa geç');
            expect(labels).not.toContain('Ödeme başlat');
        });

        it('yıllık dönem seçilince mevcut pakette Yıllığa geç düğmesi çıkar', () => {
            render();
            chooseYearly();

            expect(buttonLabels()).toContain('Yıllığa geç');
        });

        it('deneme sürerken dönem seçimi yok, deneme metinleri gösterilir', () => {
            service.getSubscriptionSummary.mockReturnValue(of(summary({ status: 'trialing', trialStartsAtUtc: '2026-10-01T00:00:00Z', trialEndsAtUtc: '2099-10-15T00:00:00Z', daysRemaining: 9 })));
            render();
            const t = text();

            expect(t).toContain('Deneme başlangıcı');
            expect(t).toContain('Deneme bitişi');
            expect(t).toContain('Kalan deneme süresi');
            expect(t).toContain('Deneme süreniz boyunca plan değişiklikleri ödeme gerektirmez.');
            expect(t).not.toContain('Ödeme dönemi');
            expect(t).not.toContain('Yıllık ödemede 2 ay hediye');
            expect(buttonLabels()).toContain('Deneme bitiminde bu pakete geç');
            // Denemede üst pakete geçiş ödemesizdir: "Hemen yükselt" yerine "Bu pakete geç".
            expect(buttonLabels()).toContain('Bu pakete geç');
            expect(buttonLabels()).not.toContain('Hemen yükselt');
            expect(t).toContain('Üst pakete geçiş hemen uygulanır; alt pakete geçiş deneme süreniz bittiğinde geçerli olur.');
        });

        it('kurucu klinik: ücretsiz dönem ve ödemenin başlayacağı gün yazılır; fiyat kilidi yok; yükseltme ödemesiz, isterse şimdi öder (2026-11-29)', () => {
            service.getSubscriptionSummary.mockReturnValue(of(summary({ status: 'active', planCode: 'basic', complimentaryUntilUtc: '2027-03-15T09:00:00Z' })));
            service.startCheckout.mockReturnValue(of(session({ currentPlanCode: 'basic', targetPlanCode: 'basic' })));
            render();
            const t = text().replace(/\s+/g, ' ');

            expect(el().querySelector('[data-testid="price-lock"]')).toBeNull();
            expect(t).not.toContain('fiyat kilidi');
            const freePeriod = el().querySelector('[data-testid="founder-free-period"]')!;

            expect(freePeriod.querySelector('.text-muted-color')?.textContent?.trim()).toBe('Ücretsiz dönem');
            expect(freePeriod.querySelector('.font-medium')?.textContent?.trim()).toBe('15.03.2027 tarihine kadar');
            expect(el().querySelector('[data-testid="founder-payment-start"]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
                'Ödemeniz ücretsiz döneminiz bittikten sonra başlar: 15.03.2027'
            );
            expect(t).not.toContain('Ödeme dönemi');
            expect(t).toContain('Ücretsiz döneminizde üst pakete geçiş ödemesizdir. Dilerseniz şimdi aylık ya da yıllık ödeyebilirsiniz');
            expect(t).toContain('Ödenen dönem ücretsiz döneminiz bittikten sonra başlar.');
            expect(t).not.toContain('Aylıktan geçişte kalan günleriniz ücretten düşülür.');
            expect(buttonLabels()).toContain('Bu pakete geç');
            expect(buttonLabels()).not.toContain('Hemen yükselt');
            // Aylık ya da yıllık seçilir.
            expect(el().querySelector('p-selectbutton')).not.toBeNull();

            chooseYearly();
            click('Şimdi öde');

            expect(service.startCheckout).toHaveBeenCalledWith('basic', 'Yearly');
        });

        it('kurucu klinik ücretsiz dönemde ödedikten sonra: ödeme dönemi görünür, Şimdi öde yok, yükseltme ödemeli', () => {
            service.getSubscriptionSummary.mockReturnValue(
                of(
                    summary({
                        status: 'active',
                        planCode: 'basic',
                        billingPeriod: 'Yearly',
                        complimentaryUntilUtc: '2027-03-15T09:00:00Z',
                        paidPeriodStartsAtUtc: '2027-03-15T09:00:00Z',
                        currentPeriodStartUtc: '2027-03-15T09:00:00Z',
                        currentPeriodEndUtc: '2028-03-15T09:00:00Z'
                    })
                )
            );
            render();
            const t = text().replace(/\s+/g, ' ');

            expect(t).toContain('Ödeme dönemi');
            expect(el().querySelector('[data-testid="founder-payment-start"]')?.textContent).toContain('15.03.2027');
            expect(buttonLabels()).not.toContain('Şimdi öde');
            expect(buttonLabels()).toContain('Hemen yükselt');
        });

        it('fiyat kilidi yoksa kilit satırı çizilmez', () => {
            render();

            expect(el().querySelector('[data-testid="price-lock"]')).toBeNull();
            expect(el().querySelector('[data-testid="founder-free-period"]')).toBeNull();
        });

        it('fiyat kilidi olan kodda kilit genel koşul olarak yazılır', () => {
            service.getSubscriptionSummary.mockReturnValue(of(summary({ priceLockedUntilUtc: '2028-12-01T09:00:00Z' })));
            render();

            expect(el().querySelector('[data-testid="price-lock"]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Paket fiyatınız 01.12.2028 tarihine kadar sabit.');
        });

        it('indirim kodu sonraki ödemeye uygulanacaksa paket kartında indirimli tutar ve üstü çizili liste fiyatı yazılır (2026-12-01)', () => {
            service.getSubscriptionSummary.mockReturnValue(
                of(
                    summary({
                        status: 'active',
                        planCode: 'basic',
                        complimentaryUntilUtc: '2027-03-15T09:00:00Z',
                        availablePlans: [
                            { code: 'basic', name: 'Basic', description: null, maxUsers: 3, monthlyPriceTry: 890, yearlyPriceTry: 8900, discountedMonthlyPriceTry: 712, discountedYearlyPriceTry: 7120 },
                            { code: 'premium', name: 'Premium', description: null, maxUsers: null, monthlyPriceTry: null, yearlyPriceTry: null }
                        ]
                    })
                )
            );
            render();
            const price = () => el().querySelector('[data-testid="plan-price"]')!;

            // Öğeler arası boşluk derlemede atılır; görünür aralık CSS ile (ml-1).
            expect(price().textContent?.replace(/\s+/g, '')).toBe('₺712/ay₺890indirimli');
            expect(price().querySelector('[data-testid="plan-list-price"]')?.classList).toContain('line-through');

            chooseYearly();

            expect(price().textContent?.replace(/\s+/g, '')).toBe('₺7.120/yıl₺8.900indirimli');
        });

        it('indirim yoksa paket kartında yalnız liste fiyatı yazılır', () => {
            render();

            expect(el().querySelector('[data-testid="plan-price"]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('₺890 / ay');
            expect(el().querySelector('[data-testid="plan-list-price"]')).toBeNull();
        });

        it('yönetim yetkisi yoksa plan bilgileri salt gösterilir; bekleyen değişiklik sorgulanmaz', () => {
            claims = [];
            render();
            const t = text();

            expect(t).toContain('Plan bilgileri');
            expect(t).toContain('Plan değişikliği için kurum yöneticinizle iletişime geçin.');
            expect(t).not.toContain('Ödeme durumu');
            expect(t).not.toContain('Bilgi');
            expect(buttonLabels()).not.toContain('Hemen yükselt');
            expect(service.getPendingPlanChange).not.toHaveBeenCalled();
        });

        it('süresi dolmuş salt okunur abonelikte uyarı ve yenileme düğmeleri', () => {
            service.getSubscriptionSummary.mockReturnValue(of(summary({ status: 'readonly', isReadOnly: true, daysRemaining: 0, currentPeriodEndUtc: '2026-09-01T00:00:00Z', nextBillingAtUtc: null })));
            render();
            const t = text();

            expect(t).toContain('Abonelik süreniz sona erdi. Yazma işlemlerini açmak için paket seçip ödeme yapın.');
            expect(t).toContain('Süre bitişi');
            expect(t).toContain('Yenileme bekliyor');
            expect(t).toContain('Süre doldu');
            expect(t).toContain('Salt okunur');
            expect(t).toContain('Aboneliğinizi yenilemek için mevcut paketinizde veya istediğiniz pakette ödeme adımını başlatın.');

            const labels = buttonLabels();

            expect(labels).toContain('Aboneliği yenile');
            expect(labels).toContain('Bu paketle devam et');
            expect(labels).toContain('Ödeme başlat');
        });
    });

    describe('ana eylemler', () => {
        it('Hemen yükselt ödeme oturumu başlatır; oturum kartta gösterilir ve saklanır', () => {
            service.startCheckout.mockReturnValue(of(session()));
            render();

            click('Hemen yükselt');

            expect(service.startCheckout).toHaveBeenCalledWith('premium', 'Monthly');
            expect(sessionStorage.getItem(STORED_SESSION_KEY)).toBe('cs-1');
            expect(text()).toContain('Hedef paket');
            expect(text()).toContain('Güvenli ödeme sayfasına yönlendirileceksiniz.');
            expect(buttonLabels()).toContain('Ödemeye devam et');
            expect(buttonLabels()).toContain('Durumu yenile');
        });

        it('açık ödeme oturumunda önceki ödeme sayfasını kapatma ve otomatik iade bilgisi gösterilir', () => {
            service.startCheckout.mockReturnValue(of(session()));
            render();

            click('Hemen yükselt');

            expect(el().querySelector('[data-testid="checkout-duplicate-payment-note"]')?.textContent?.trim()).toBe(
                'Paket ya da dönem değiştirecekseniz önceki ödeme sayfasını kapatın. Aynı anda iki ödeme alınırsa ikincisi otomatik iade edilir.'
            );
        });

        it('Ödemeye devam et saklı sayfaya doğrudan gitmez; backend aynı hedefle yeniden sorulur', () => {
            service.startCheckout.mockReturnValueOnce(of(session())).mockReturnValueOnce(NEVER);
            render();
            click('Hemen yükselt');

            click('Ödemeye devam et');

            expect(service.startCheckout).toHaveBeenCalledTimes(2);
            expect(service.startCheckout).toHaveBeenLastCalledWith('premium', 'Monthly');
        });

        it('önceki ödeme işlenmişse (backend 409) hata değil bilgi gösterilir, oturum bırakılır ve özet yenilenir', () => {
            service.startCheckout
                .mockReturnValueOnce(of(session()))
                .mockReturnValueOnce(throwError(() => new CheckoutAlreadyPaidError('Önceki ödemeniz alınmış ve aboneliğinize işlendi. Sayfayı yenileyin.')));
            render();
            click('Hemen yükselt');
            const summaryCalls = service.getSubscriptionSummary.mock.calls.length;

            click('Ödemeye devam et');

            expect(text()).toContain('Önceki ödemeniz alınmış ve aboneliğinize işlendi.');
            expect(service.getSubscriptionSummary.mock.calls.length).toBe(summaryCalls + 1);
            expect(service.getSubscriptionSummary).toHaveBeenLastCalledWith({ bustCache: true });
            expect(sessionStorage.getItem(STORED_SESSION_KEY)).toBeNull();
            expect(buttonLabels()).not.toContain('Ödemeye devam et');
        });

        it('geri tuşuyla dönüşte saklanan açık oturum gösterilir; kapanmışsa bırakılır', () => {
            sessionStorage.setItem(STORED_SESSION_KEY, 'cs-7');
            service.getCheckout.mockReturnValue(of(session({ checkoutSessionId: 'cs-7' })));
            render();

            expect(service.getCheckout).toHaveBeenCalledWith('cs-7');
            expect(buttonLabels()).toContain('Ödemeye devam et');
        });

        it('geri tuşuyla dönüşte saklanan oturum kapanmışsa gösterilmez ve bırakılır', () => {
            sessionStorage.setItem(STORED_SESSION_KEY, 'cs-8');
            service.getCheckout.mockReturnValue(of(session({ checkoutSessionId: 'cs-8', canContinue: false, status: 'expired' })));
            render();

            expect(sessionStorage.getItem(STORED_SESSION_KEY)).toBeNull();
            expect(buttonLabels()).not.toContain('Ödemeye devam et');
        });

        it('yıllık seçiliyken yükseltme yıllık dönemle başlatılır', () => {
            service.startCheckout.mockReturnValue(of(session({ billingPeriod: 'Yearly' })));
            render();
            chooseYearly();
            click('Hemen yükselt');

            expect(service.startCheckout).toHaveBeenCalledWith('premium', 'Yearly');
        });

        it('ödeme başlatılamazsa hata metni gösterilir', () => {
            service.startCheckout.mockReturnValue(throwError(() => new Error('Ödeme sağlayıcısı yanıt vermedi.')));
            render();

            click('Hemen yükselt');

            expect(text()).toContain('Ödeme sağlayıcısı yanıt vermedi.');
        });

        it('oturumu yenile ödeme durumunu yeniden çeker', () => {
            service.startCheckout.mockReturnValue(of(session()));
            service.getCheckout.mockReturnValue(of(session({ status: 'processing' })));
            render();
            click('Hemen yükselt');

            click('Durumu yenile');

            expect(service.getCheckout).toHaveBeenCalledWith('cs-1');
        });

        it('manuel sağlayıcıda Ödemeyi tamamla oturumu sonlandırır ve özeti yeniden yükler', () => {
            service.startCheckout.mockReturnValue(of(session({ provider: 'manual', checkoutUrl: null })));
            service.finalizeCheckout.mockReturnValue(of(session({ provider: 'manual', checkoutUrl: null, status: 'finalized', canContinue: false })));
            render();
            click('Hemen yükselt');

            click('Ödemeyi tamamla');

            expect(service.finalizeCheckout).toHaveBeenCalledWith('cs-1');
            expect(service.getSubscriptionSummary).toHaveBeenCalledTimes(2);
            expect(text()).toContain('Bu ödeme işlemi artık devam ettirilemiyor.');
        });

        it('paket düşürme dönem sonuna planlanır, özet yenilenir ve bilgi verilir', () => {
            service.scheduleDowngrade.mockReturnValue(of(summary()));
            render();
            service.getPendingPlanChange.mockReturnValue(of(pendingDowngrade));

            click('Dönem sonunda bu pakete geç');

            expect(service.scheduleDowngrade).toHaveBeenCalledWith('basic');
            expect(service.getSubscriptionSummary).toHaveBeenCalledTimes(2);
            expect(text()).toContain('Paket düşürme dönem sonuna planlandı.');
            expect(text()).toContain('Bekleyen plan değişikliği');
            expect(text()).toContain('Dönem sonunda paket düşürme');
            expect(text()).toContain('Planlandı');
            expect(text()).toContain('Bu değişiklik ödeme gerektirmez. Mevcut dönem bitiminde');
            expect(text()).not.toContain('Ödeme durumu');
        });

        it('paket düşürme başarısızsa hata metni', () => {
            service.scheduleDowngrade.mockReturnValue(throwError(() => new Error('Düşürme reddedildi.')));
            render();

            click('Dönem sonunda bu pakete geç');

            expect(text()).toContain('Düşürme reddedildi.');
        });

        it('pakete sığmayan düşürmede sınır, sayılar ve yapılacaklar düz Türkçe; ilgili sayfalara bağlantı (ADR-035 2026-11-08)', () => {
            service.scheduleDowngrade.mockReturnValue(throwError(() => new PlanLimitsExceededError('Seçilen paket mevcut kullanımınıza sığmıyor.', basicFit)));
            render();

            click('Dönem sonunda bu pakete geç');

            const notice = el().querySelector('[data-testid=plan-fit-notice]')?.textContent ?? '';

            expect(notice).toContain('Temel en çok 1 aktif klinik ve 3 kullanıcı içerir.');
            expect(notice).toContain('Sizin 2 aktif kliniğiniz ve 5 kullanıcınız var.');
            expect(notice).toContain('Paketi düşürmek için önce 1 kliniği pasife alın ve 2 kullanıcıyı çıkarın.');
            expect(el().querySelector('[data-testid=plan-fit-clinics]')?.getAttribute('href')).toBe('/panel/settings/clinics');
            expect(el().querySelector('[data-testid=plan-fit-members]')?.getAttribute('href')).toBe('/panel/settings/members');
            expect(el().querySelector('[data-testid=plan-fit-invites]')).toBeNull();
            expect(text()).not.toContain('Paket düşürme dönem sonuna planlandı.');
        });

        it('denemede paket değişimi sığmazsa aynı not; bekleyen davet sayıma dahil ve iptali önerilir', () => {
            service.getSubscriptionSummary.mockReturnValue(of(summary({ status: 'trialing', planCode: 'basic', planName: 'Basic', trialEndsAtUtc: '2099-11-01T00:00:00Z' })));
            service.startCheckout.mockReturnValue(
                throwError(() => new PlanLimitsExceededError('x', { ...basicFit, targetPlanCode: 'Pro', maxUsers: 5, memberCount: 5, pendingInviteCount: 1, excessUserCount: 1 }))
            );
            render();

            click('Bu pakete geç');

            const notice = el().querySelector('[data-testid=plan-fit-notice]')?.textContent ?? '';

            expect(notice).toContain('Profesyonel en çok 1 aktif klinik ve 5 kullanıcı içerir.');
            expect(notice).toContain('6 kullanıcınız (1 bekleyen davet dahil)');
            expect(notice).toContain('Bu pakete geçmek için önce 1 kliniği pasife alın ve 1 kullanıcıyı çıkarın ya da bekleyen davetleri iptal edin.');
            expect(el().querySelector('[data-testid=plan-fit-invites]')?.getAttribute('href')).toBe('/panel/settings/invites/list');
        });

        it('dönem sonunda uygulanmayan düşürme nedeniyle gösterilir', () => {
            service.getSubscriptionSummary.mockReturnValue(
                of(summary({ rejectedPlanChange: { ...pendingDowngrade, statusRaw: 'Rejected', status: 'rejected', fit: { ...basicFit, excessUserCount: 0, memberCount: 3 } } }))
            );
            render();

            const notice = el().querySelector('[data-testid=rejected-plan-change]')?.textContent ?? '';

            expect(notice).toContain('Planlanan Temel geçişi uygulanmadı');
            expect(notice).toContain('Paketi düşürmek için önce 1 kliniği pasife alın.');
            expect(el().querySelector('[data-testid=plan-fit-members]')).toBeNull();
        });

        it('bekleyen geçiş iptal edilir ve bilgi verilir', () => {
            service.getPendingPlanChange.mockReturnValue(of(pendingDowngrade));
            service.cancelPendingPlanChange.mockReturnValue(of(summary()));
            render();
            service.getPendingPlanChange.mockReturnValue(of(null));

            click('Bekleyen geçişi iptal et');

            expect(service.cancelPendingPlanChange).toHaveBeenCalled();
            expect(text()).toContain('Bekleyen plan değişikliği iptal edildi.');
            expect(text()).not.toContain('Hedef plan');
        });

        it('salt okunur abonelikte Ödeme başlat mevcut paket için ödeme açar', () => {
            service.getSubscriptionSummary.mockReturnValue(of(summary({ status: 'readonly', isReadOnly: true, daysRemaining: 0, currentPeriodEndUtc: '2026-09-01T00:00:00Z' })));
            service.startCheckout.mockReturnValue(of(session({ targetPlanCode: 'pro', proratedChargeMinor: 99900, chargeCurrencyCode: 'TRY' })));
            render();

            click('Ödeme başlat');

            expect(service.startCheckout).toHaveBeenCalledWith('pro', 'Monthly');
            expect(text()).toContain('Ödenecek tutar:');
        });
    });

    describe('ödeme dönüşü', () => {
        it('başarılı dönüşte özet önbelleksiz çekilir, hedef plan yansıyınca başarı bildirilir', () => {
            queryParams = { session_id: 'cs-9' };
            service.getSubscriptionSummary.mockReturnValue(of(summary({ planCode: 'premium', planName: 'Premium' })));
            service.getCheckout.mockReturnValue(of(session({ checkoutSessionId: 'cs-9', status: 'finalized' })));
            render();

            expect(service.getSubscriptionSummary).toHaveBeenCalledWith({ bustCache: true });
            expect(service.getCheckout).toHaveBeenCalledWith('cs-9');
            expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: {}, replaceUrl: true }));
            expect(text()).toContain('Üyeliğiniz başarıyla güncellendi.');
            expect(text()).toContain('Yeni paketiniz artık aktif.');
            expect(text()).not.toContain('Ödeme sonucu işleniyor.');
        });

        it('ödeme başarısız sonlanırsa hata bandı ve Durumu yenile', () => {
            queryParams = { session_id: 'cs-9' };
            service.getCheckout.mockReturnValue(of(session({ checkoutSessionId: 'cs-9', status: 'failed', canContinue: false })));
            render();

            expect(text()).toContain('Ödeme tamamlanamadı.');
            expect(text()).toContain('Gerekirse plan değişikliğini yeniden başlatabilirsiniz.');
            expect(buttonLabels().filter((l) => l === 'Durumu yenile').length).toBeGreaterThan(0);
        });

        it('iptal dönüşünde oturum kapatılır; eski ödeme sayfasına devam önerilmez', () => {
            queryParams = { session_id: 'cs-9', status: 'cancel' };
            service.cancelCheckout.mockReturnValue(of(undefined));
            render();

            expect(text()).toContain('Ödeme sayfasından ayrıldınız veya işlemi iptal ettiniz.');
            expect(text()).toContain('Ödeme alınmadı. Ödemeyi yeniden başlatabilirsiniz.');
            expect(service.cancelCheckout).toHaveBeenCalledWith('cs-9');
            expect(service.getCheckout).not.toHaveBeenCalled();
            expect(buttonLabels()).not.toContain('Ödemeye devam et');
        });

        it('iptal dönüşünde oturum kapatılamasa da eski sayfaya devam önerilmez', () => {
            queryParams = { session_id: 'cs-9', status: 'cancel' };
            service.cancelCheckout.mockReturnValue(throwError(() => new Error('ağ')));
            render();

            expect(service.cancelCheckout).toHaveBeenCalledWith('cs-9');
            expect(buttonLabels()).not.toContain('Ödemeye devam et');
        });
    });

    describe('ödeme kapalı (Billing:PaymentsEnabled = false, paket kataloğu sözleşmesi §7)', () => {
        const closedPlans = summary().availablePlans.map((p) => ({ ...p, monthlyPriceTry: null, yearlyPriceTry: null }));
        const closed = (over: Partial<SubscriptionSummaryVm> = {}) => summary({ paymentsEnabled: false, availablePlans: closedPlans, ...over });
        const comingSoonCard = () => el().querySelector('[data-testid="subscription-payments-coming-soon"]');

        it('denemede: "Ücretli abonelik yakında" kartı ve WhatsApp destek; fiyat, dönem seçimi, ortak kodu ve ödeme kartı yok; ödemesiz paket değişikliği kalır', () => {
            service.getSubscriptionSummary.mockReturnValue(of(closed({ status: 'trialing', trialStartsAtUtc: '2026-10-01T00:00:00Z', trialEndsAtUtc: '2099-10-15T00:00:00Z', daysRemaining: 9 })));
            render();
            const t = text();
            const support = el().querySelector<HTMLAnchorElement>('[data-testid="subscription-payments-support-link"]');

            expect(comingSoonCard()?.textContent).toContain('Ücretli abonelik yakında');
            expect(comingSoonCard()?.textContent).toContain('Deneme süreniz boyunca seçtiğiniz paketi ücretsiz kullanırsınız.');
            expect(support?.getAttribute('href')).toContain('https://wa.me/');
            expect(support?.getAttribute('target')).toBe('_blank');
            // Mevcut paket, deneme bitişi ve kalan gün kalır.
            expect(t).toContain('Mevcut plan');
            expect(t).toContain('Deneme bitişi');
            expect(t).toContain('9 gün');
            expect(el().querySelector('[data-testid="plan-price"]')).toBeNull();
            expect(t).not.toContain('₺');
            expect(el().querySelector('p-selectbutton')).toBeNull();
            expect(el().querySelector('app-subscription-discount-card')).toBeNull();
            expect(t).not.toContain('Ödeme durumu');
            expect(t).toContain('Deneme süresince paket değişikliği ödemesizdir.');
            expect(t).toContain('Deneme süreniz boyunca plan değişiklikleri ödeme gerektirmez.');
            expect(buttonLabels()).toContain('Bu pakete geç');
            expect(buttonLabels()).toContain('Deneme bitiminde bu pakete geç');
        });

        it('denemede üst pakete ödemesiz geçiş: oturum açılmaz, özet yenilenir ve bilgi yazılır', () => {
            service.getSubscriptionSummary.mockReturnValue(of(closed({ status: 'trialing', planCode: 'basic', trialEndsAtUtc: '2099-10-15T00:00:00Z' })));
            service.startCheckout.mockReturnValue(
                of(session({ checkoutSessionId: '', status: 'unknown', provider: null, checkoutUrl: null, canContinue: false, currentPlanCode: 'basic', targetPlanCode: 'pro', trialPlanChangeApplied: true }))
            );
            render();
            service.getSubscriptionSummary.mockReturnValue(of(closed({ status: 'trialing', planCode: 'pro', trialEndsAtUtc: '2099-10-15T00:00:00Z' })));
            button('Bu pakete geç').click();
            fixture.detectChanges();

            expect(service.startCheckout).toHaveBeenCalledWith('pro', undefined);
            expect(service.getSubscriptionSummary).toHaveBeenLastCalledWith({ bustCache: true });
            expect(text()).toContain('Profesyonel paketine geçildi.');
            expect(text()).not.toContain('Ödeme durumu');
            expect(sessionStorage.length).toBe(0);
        });

        it('etkin abonelikte: yükseltme, yıllığa geçiş ve dönem seçimi yok; alt pakete geçiş dönem sonuna planlanır; ödeme maddeleri yerine yakında kartı', () => {
            service.getSubscriptionSummary.mockReturnValue(of(closed()));
            render();
            const t = text();

            expect(comingSoonCard()).not.toBeNull();
            expect(comingSoonCard()?.textContent).not.toContain('Deneme süreniz');
            expect(el().querySelector('p-selectbutton')).toBeNull();
            expect(t).not.toContain('Yıllık ödemede 2 ay hediye');
            expect(t).not.toContain('Ödemeler iyzico altyapısı');
            expect(t).not.toContain('Paket yükseltmeleri güvenli ödeme adımıyla tamamlanır.');
            expect(t).toContain('Ücretli abonelik yakında açılacak; şimdilik ödeme alınmıyor.');
            expect(buttonLabels()).not.toContain('Hemen yükselt');
            expect(buttonLabels()).toContain('Dönem sonunda bu pakete geç');
        });

        it('süresi dolmuş (salt okunur) abonelikte ödeme düğmesi yok; uyarı ödeme istemez', () => {
            service.getSubscriptionSummary.mockReturnValue(of(closed({ status: 'readonly', isReadOnly: true, trialEndsAtUtc: '2026-10-01T00:00:00Z', daysRemaining: 0 })));
            render();
            const labels = buttonLabels();

            expect(comingSoonCard()).not.toBeNull();
            expect(text()).toContain('Deneme süreniz sona erdi. Ücretli abonelik yakında açılacak; şimdilik ödeme alınmıyor.');
            expect(text()).not.toContain('paket seçip ödeme yapın');
            expect(labels).not.toContain('Ödeme başlat');
            expect(labels).not.toContain('Aboneliği yenile');
            expect(labels).not.toContain('Bu paketle devam et');
        });

        it('kurucu klinik ücretsiz döneminde: "Şimdi öde" ve ödeme başlangıcı notu yok, üst pakete ödemesiz geçiş kalır', () => {
            service.getSubscriptionSummary.mockReturnValue(of(closed({ planCode: 'basic', complimentaryUntilUtc: '2027-03-15T09:00:00Z', priceLockedUntilUtc: '2028-03-15T09:00:00Z' })));
            render();

            expect(buttonLabels()).not.toContain('Şimdi öde');
            expect(buttonLabels()).toContain('Bu pakete geç');
            expect(el().querySelector('[data-testid="founder-payment-start"]')).toBeNull();
            expect(el().querySelector('[data-testid="price-lock"]')).toBeNull();
            expect(text()).toContain('Ücretsiz döneminizde paket değişikliği ödemesizdir.');
        });

        it('ödeme açıkken yakında kartı yok', () => {
            render();

            expect(comingSoonCard()).toBeNull();
        });
    });
});
