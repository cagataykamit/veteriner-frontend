import type { MockedObject } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ClientBalanceVm, ClientOpenChargeVm } from '@/app/entities/client/models/client-balance-vm.model';
import { ClientSearchService } from '@/app/entities/client/services/client-search.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ClientCreditsService } from '@/app/entities/client-credit/services/client-credits.service';
import { PaymentsService } from '@/app/entities/payment/services/payments.service';
import { EDocumentsService } from '@/app/entities/e-document/services/e-documents.service';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { parseDateInputValue } from '@/app/shared/forms/date-input/date-input-value.utils';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { toIstanbulDateTimeLocalInputValue } from '@/app/shared/utils/date.utils';
import { PaymentNewPageComponent } from './payment-new-page.component';

const openCharge = (chargeId: string, over: Partial<ClientOpenChargeVm> = {}): ClientOpenChargeVm => ({
    chargeId,
    clinicId: 'c1',
    petId: 'p1',
    petName: 'Pamuk',
    visitId: null,
    visitArrivedAtUtc: null,
    examinationId: null,
    description: `Ücret ${chargeId}`,
    amount: 1000,
    allocatedAmount: 400,
    outstandingAmount: 600,
    createdAtUtc: '2026-10-10T07:00:00Z',
    dueDate: null,
    ...over
});

const balance = (openCharges: ClientOpenChargeVm[], creditBalance = 0): ClientBalanceVm => ({
    clientId: 'cl1',
    clientName: 'Ali Veli',
    currency: 'TRY',
    chargedAmount: 1000,
    allocatedAmount: 400,
    outstandingAmount: 600,
    creditBalance,
    openCreditCount: creditBalance > 0 ? 1 : 0,
    overdueAmount: 0,
    oldestOverdueDueDate: null,
    openCharges
});

/** Ödeme zamanı en çok 7 gün geriye girilebilir; sabit tarih zamanla pencereden çıkar, bu yüzden "1 saat önce" kullanılır. */
const recentPaidAtLocal = () => toIstanbulDateTimeLocalInputValue(new Date(Date.now() - 60 * 60 * 1000).toISOString());

const problem = (status: number, code: string) => new HttpErrorResponse({ status, error: { title: 'x', detail: 'Sunucu mesajı', extensions: { code } } });

describe('PaymentNewPageComponent', () => {
    let fixture: ComponentFixture<PaymentNewPageComponent>;
    let cmp: PaymentNewPageComponent;
    let payments: MockedObject<PaymentsService>;
    let clients: MockedObject<ClientsService>;
    let credits: MockedObject<ClientCreditsService>;
    let router: Router;
    let mutationBlocked: boolean;
    let query: Record<string, string>;
    let eDocuments: { reminders: ReturnType<typeof vi.fn>; getSettings: ReturnType<typeof vi.fn>; issueFromPayment: ReturnType<typeof vi.fn> };

    const setup = async () => {
        await TestBed.configureTestingModule({
            imports: [PaymentNewPageComponent],
            providers: [
                provideRouter([]),
                { provide: EDocumentsService, useValue: eDocuments },
                { provide: PaymentsService, useValue: payments },
                { provide: ClientsService, useValue: clients },
                { provide: ClientCreditsService, useValue: credits },
                { provide: ClientSearchService, useValue: { search: () => of([]), getById: () => of({ id: 'cl1', fullName: 'Ali Veli', phone: '—', petNames: [], label: 'Ali Veli' }) } },
                { provide: AuthService, useValue: { getClinicId: () => 'c1', getClinicName: () => 'Merkez', hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => mutationBlocked, lockedPlanFeature: () => null } },
                { provide: CashRegistersService, useValue: { list: () => of([]) } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (k: string) => query[k] ?? null } } } }
            ]
        }).compileComponents();
        router = TestBed.inject(Router);
        vi.spyOn(router, 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(PaymentNewPageComponent);
        cmp = fixture.componentInstance;
        fixture.detectChanges();
    };

    const selectClient = () => {
        cmp.form.patchValue({ clientId: 'cl1', paidAtLocal: recentPaidAtLocal() });
        fixture.detectChanges();
    };

    beforeEach(() => {
        eDocuments = {
            reminders: vi.fn().mockReturnValue(of({ connected: false, undocumentedPaidCount: 0, failedCount: 0 })),
            getSettings: vi.fn(),
            issueFromPayment: vi.fn()
        };
        payments = {
            createPayment: vi.fn().mockName('PaymentsService.createPayment'),
            previewOverpayment: vi.fn().mockName('PaymentsService.previewOverpayment').mockReturnValue(of({ added: [], creditAmount: 400 }))
        } as unknown as MockedObject<PaymentsService>;
        clients = {
            getClientBalance: vi.fn().mockName('ClientsService.getClientBalance')
        } as unknown as MockedObject<ClientsService>;
        clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1'), openCharge('ch2', { outstandingAmount: 300 })])));
        credits = {
            applyCredit: vi.fn().mockName('ClientCreditsService.applyCredit')
        } as unknown as MockedObject<ClientCreditsService>;
        mutationBlocked = false;
        query = {};
    });

    it('müşteri seçilince açık ücretleri yükler; yalnız aktif kliniğin ücretleri listelenir', async () => {
        clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1'), openCharge('other', { clinicId: 'c2' })])));
        await setup();
        selectClient();
        expect(clients.getClientBalance).toHaveBeenCalledWith('cl1');
        expect(cmp.openCharges().map((c) => c.chargeId)).toEqual(['ch1']);
    });

    it('toplam borç yazar; Tamamını al tüm açık ücretleri kalanıyla doldurur (H2)', async () => {
        await setup();
        selectClient();
        const el = fixture.nativeElement as HTMLElement;

        expect(cmp.totalOutstanding()).toBe(900);
        expect(el.querySelector('[data-testid="payment-total-outstanding"]')?.textContent).toContain('900');
        (el.querySelector('[data-testid="payment-fill-all"]') as HTMLButtonElement).click();
        expect(cmp.total()).toBe(900);
    });

    it('ödeme tarihi şimdi gelir (H2)', async () => {
        await setup();
        expect(cmp.form.controls.paidAtLocal.value.slice(0, 10)).toBe(toIstanbulDateTimeLocalInputValue(new Date().toISOString()).slice(0, 10));
    });

    it('alınan tutar boşsa ödeme tutarı tahsis toplamıdır; para birimi alanı yoktur', async () => {
        await setup();
        selectClient();
        cmp.onAmountInput(cmp.openCharges()[0], '400');
        cmp.onAmountInput(cmp.openCharges()[1], '150,50');
        expect(cmp.total()).toBe(550.5);
        expect(cmp.creditAmount()).toBe(0);
        expect(fixture.nativeElement.querySelector('#receivedAmount')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('#currency')).toBeNull();
    });

    it('alınan tutar toplamdan büyükse fark krediye yazılır; istek creditAmount taşır', async () => {
        payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
        await setup();
        selectClient();
        cmp.onAmountInput(cmp.openCharges()[0], '600');
        cmp.onReceivedInput('1000');
        fixture.detectChanges();
        await new Promise((r) => setTimeout(r, 350)); // önizleme 300 ms sonra istenir
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="payment-overpayment"]').textContent).toContain('müşteri kredisine yazılır');
        expect(fixture.nativeElement.querySelector('[data-testid="payment-overpayment"]').textContent.replace(/\s/g, '')).toContain('400,00');
        cmp.onSubmit();
        const req = vi.mocked(payments.createPayment).mock.lastCall![0];

        expect(req.amount).toBe(1000);
        expect(req.allocations).toEqual([{ chargeId: 'ch1', amount: 600 }]);
        expect(req.creditAmount).toBe(400);
    });

    it('fazla tutar önce açık borçlara sayılır: dağılım kaydetmeden önce gösterilir (süreç denetimi 31)', async () => {
        payments.previewOverpayment.mockReturnValue(of({ added: [{ chargeId: 'old', description: 'Eski muayene', chargedAtUtc: '2026-11-01T09:00:00Z', outstandingAmount: 300, amount: 300 }], creditAmount: 100 }));
        await setup();
        selectClient();
        cmp.onAmountInput(cmp.openCharges()[0], '600');
        cmp.onReceivedInput('1000');
        fixture.detectChanges();
        await new Promise((r) => setTimeout(r, 350));
        fixture.detectChanges();
        const text = (fixture.nativeElement.querySelector('[data-testid="payment-overpayment"]').textContent as string).replace(/\s+/g, ' ');

        expect(payments.previewOverpayment).toHaveBeenLastCalledWith(expect.objectContaining({ allocations: [{ chargeId: 'ch1', amount: 600 }], creditAmount: 400 }));
        expect(text).toContain('önce açık borçlara sayılır');
        expect(text).toContain('Eski muayene');
        expect(text).toContain('Kalan ₺100,00 müşteri kredisine yazılır');
    });

    it('alınan tutar toplamdan küçükse hata gösterir ve gönderilmez', async () => {
        await setup();
        selectClient();
        cmp.onAmountInput(cmp.openCharges()[0], '600');
        cmp.onReceivedInput('500');
        fixture.detectChanges();
        expect(cmp.receivedError()).toBe('Alınan tutar seçilen ücretlerin toplamından az olamaz.');
        expect(cmp.canSubmit()).toBe(false);
        cmp.onSubmit();
        expect(payments.createPayment).not.toHaveBeenCalled();
    });

    it('açık ücret yoksa avans olarak kaydedilir: tahsis boş, tutarın tamamı kredi', async () => {
        clients.getClientBalance.mockReturnValue(of(balance([])));
        payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
        await setup();
        selectClient();
        expect(cmp.canSubmit()).toBe(false);
        (fixture.nativeElement.querySelector('[data-testid="payment-prepayment-start"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="payment-prepayment"]')).not.toBeNull();
        expect(cmp.canSubmit()).toBe(false);
        cmp.onReceivedInput('500');
        expect(cmp.canSubmit()).toBe(true);
        cmp.onSubmit();
        const req = vi.mocked(payments.createPayment).mock.lastCall![0];

        expect(req.amount).toBe(500);
        expect(req.allocations).toEqual([]);
        expect(req.creditAmount).toBe(500);
    });

    describe('müşteri kredisi', () => {
        it('kredi yoksa bilgi ve "Krediden öde" görünmez', async () => {
            await setup();
            selectClient();
            expect(fixture.nativeElement.querySelector('[data-testid="payment-credit"]')).toBeNull();
        });

        it('kredi varsa belirgin bilgi; seçilen tutarlar requestId ile mahsup edilir ve müşteri kartına dönülür', async () => {
            clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1'), openCharge('ch2', { outstandingAmount: 300 })], 500)));
            credits.applyCredit.mockReturnValue(of({ clientId: 'cl1', clinicId: 'c1', appliedAmount: 400, remainingCreditBalance: 100, applications: [] }));
            await setup();
            selectClient();
            const box = fixture.nativeElement.querySelector('[data-testid="payment-credit"]') as HTMLElement;

            expect(box.textContent).toContain('Kullanılabilir kredi');
            expect(box.textContent!.replace(/\s/g, '')).toContain('500,00');
            cmp.onAmountInput(cmp.openCharges()[0], '400');
            cmp.applyCredit();
            const [clientId, requestId, allocations] = vi.mocked(credits.applyCredit).mock.lastCall!;

            expect(clientId).toBe('cl1');
            expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
            expect(allocations).toEqual([{ chargeId: 'ch1', amount: 400 }]);
            expect(payments.createPayment).not.toHaveBeenCalled();
            expect(router.navigate).toHaveBeenCalledWith(['/panel/clients', 'cl1'], { queryParams: { creditApplied: '1' } });
        });

        it('seçilen toplam krediyi aşarsa hata gösterir ve mahsup yapılmaz', async () => {
            clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1')], 150)));
            await setup();
            selectClient();
            cmp.onAmountInput(cmp.openCharges()[0], '200');
            fixture.detectChanges();
            expect(cmp.creditLimitError()).toBe('Seçilen tutar kullanılabilir krediyi aşamaz.');
            expect(cmp.canApplyCredit()).toBe(false);
            cmp.applyCredit();
            expect(credits.applyCredit).not.toHaveBeenCalled();
        });

        it('kredi yetmedi (409): bakiye yeniden okunur, girilen tutar korunur, aynı requestId ile tekrar denenir', async () => {
            clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1')], 500)));
            credits.applyCredit
                .mockReturnValueOnce(throwError(() => problem(409, 'ClientCredits.InsufficientBalance')))
                .mockReturnValueOnce(of({ clientId: 'cl1', clinicId: 'c1', appliedAmount: 300, remainingCreditBalance: 0, applications: [] }));
            await setup();
            selectClient();
            cmp.onAmountInput(cmp.openCharges()[0], '300');
            clients.getClientBalance.mockClear();
            clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1')], 300)));
            cmp.applyCredit();
            expect(cmp.creditError()).toContain('güncel tutarlar yüklendi');
            expect(clients.getClientBalance).toHaveBeenCalledTimes(1);
            expect(cmp.creditBalance()).toBe(300);
            expect(cmp.allocations()).toEqual([{ chargeId: 'ch1', amount: 300 }]);
            cmp.applyCredit();
            const [first, second] = vi.mocked(credits.applyCredit).mock.calls.map((a) => a[1]);

            expect(second).toBe(first);
        });

        it('diğer hatalar Türkçe mesajla gösterilir', async () => {
            clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1')], 500)));
            credits.applyCredit.mockReturnValue(throwError(() => problem(400, 'ClientCredits.ChargeClientMismatch')));
            await setup();
            selectClient();
            cmp.onAmountInput(cmp.openCharges()[0], '100');
            cmp.applyCredit();
            expect(cmp.creditError()).toBe('Ücret bu müşteriye ait değil.');
            expect(cmp.applyingCredit()).toBe(false);
        });
    });

    it('kalan tutarı aşan satırda hata gösterir ve gönderimi engeller (601 / 600)', async () => {
        await setup();
        selectClient();
        cmp.onAmountInput(cmp.openCharges()[0], '601');
        fixture.detectChanges();
        expect(cmp.rowError(cmp.openCharges()[0])).toBe('Kalan tutarı aşamaz.');
        expect(cmp.canSubmit()).toBe(false);
        cmp.onSubmit();
        expect(payments.createPayment).not.toHaveBeenCalled();
    });

    it('tahsis girilmediyse gönderilmez', async () => {
        await setup();
        selectClient();
        expect(cmp.canSubmit()).toBe(false);
        cmp.onSubmit();
        expect(payments.createPayment).not.toHaveBeenCalled();
    });

    it('"Tamamı" kalan tutarı doldurur', async () => {
        await setup();
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[1]);
        expect(cmp.total()).toBe(300);
    });

    it('entegratör bağlıysa "e-Belge kes" ayardan işaretli gelir; ödeme sonrası belge kesilir, sonuç ayrıntıya taşınır', async () => {
        eDocuments.reminders.mockReturnValue(of({ connected: true, undocumentedPaidCount: 0, failedCount: 0 }));
        eDocuments.getSettings.mockReturnValue(of({ issueOnPaymentByDefault: true }));
        eDocuments.issueFromPayment.mockReturnValue(of({ documents: [{ id: 'd1', status: 'Issued' }], skipped: [] }));
        payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
        await setup();

        expect(cmp.eDocumentAvailable()).toBe(true);
        expect(cmp.issueEDocument()).toBe(true);
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[0]);
        cmp.onSubmit();

        expect(eDocuments.issueFromPayment).toHaveBeenCalledWith('pay1');
        expect(router.navigate).toHaveBeenCalledWith(['/panel/payments', 'pay1'], { queryParams: { saved: '1', eDocument: 'issued' } });
    });

    it('belge kesilemezse ödeme yine kaydedilir ve sonuç "failed" olarak taşınır', async () => {
        eDocuments.reminders.mockReturnValue(of({ connected: true, undocumentedPaidCount: 0, failedCount: 0 }));
        eDocuments.getSettings.mockReturnValue(of({ issueOnPaymentByDefault: true }));
        eDocuments.issueFromPayment.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
        payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
        await setup();
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[0]);
        cmp.onSubmit();

        expect(router.navigate).toHaveBeenCalledWith(['/panel/payments', 'pay1'], { queryParams: { saved: '1', eDocument: 'failed' } });
    });

    it('isteği requestId, TRY, tahsisler ve toplam tutarla gönderir; ayrıntıya yönlendirir', async () => {
        payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
        await setup();
        selectClient();
        cmp.onAmountInput(cmp.openCharges()[0], '400');
        cmp.onAmountInput(cmp.openCharges()[1], '300');
        cmp.onSubmit();
        const req = vi.mocked(payments.createPayment).mock.lastCall![0];

        expect(req.requestId).toMatch(/^[0-9a-f-]{36}$/);
        expect(req.currency).toBe('TRY');
        expect(req.amount).toBe(700);
        expect(req.clinicId).toBe('c1');
        expect(req.allocations).toEqual([
            { chargeId: 'ch1', amount: 400 },
            { chargeId: 'ch2', amount: 300 }
        ]);
        expect(router.navigate).toHaveBeenCalledWith(['/panel/payments', 'pay1'], { queryParams: { saved: '1' } });
    });

    it('çift tıklama: istek sürerken ikinci gönderim yapılmaz', async () => {
        payments.createPayment.mockReturnValue(
            new Subject<{
                id: string;
            }>()
        );
        await setup();
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[0]);
        cmp.onSubmit();
        cmp.onSubmit();
        expect(payments.createPayment).toHaveBeenCalledTimes(1);
        expect(cmp.submitting()).toBe(true);
    });

    it('açık tutar değişti (409): güncel bakiyeyi yeniden okur, girilen tutarı korur, aynı requestId ile tekrar dener', async () => {
        payments.createPayment.mockReturnValueOnce(throwError(() => problem(409, 'PaymentAllocations.ExceedsOutstanding'))).mockReturnValueOnce(of({ id: 'pay1' }));
        await setup();
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[0]);
        clients.getClientBalance.mockClear();
        clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1', { outstandingAmount: 500 })])));
        cmp.onSubmit();
        expect(cmp.submitError()).toContain('Açık tutarlar değişti');
        expect(clients.getClientBalance).toHaveBeenCalledTimes(1);
        expect(cmp.submitting()).toBe(false);
        // Girilen 600 yeni kalan 500'ü aştı: satır hatası, kullanıcı düzeltir.
        expect(cmp.rowError(cmp.openCharges()[0])).toBe('Kalan tutarı aşamaz.');
        cmp.onAmountInput(cmp.openCharges()[0], '500');
        cmp.onSubmit();
        const [first, second] = vi.mocked(payments.createPayment).mock.calls.map((a) => a[0].requestId);

        expect(second).toBe(first);
    });

    it('eşzamanlılık çakışması (409) da bakiyeyi yeniler', async () => {
        payments.createPayment.mockReturnValue(throwError(() => problem(409, 'Payments.ConcurrencyConflict')));
        await setup();
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[0]);
        clients.getClientBalance.mockClear();
        cmp.onSubmit();
        expect(clients.getClientBalance).toHaveBeenCalledTimes(1);
        expect(cmp.submitError()).toContain('Açık tutarlar değişti');
    });

    it('aynı requestId farklı içerik (409) kullanıcıya listeyi kontrol etmesini söyler', async () => {
        payments.createPayment.mockReturnValue(throwError(() => problem(409, 'Payments.DuplicateRequestMismatch')));
        await setup();
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[0]);
        cmp.onSubmit();
        expect(cmp.submitError()).toContain('Ödeme listesini kontrol edin');
    });

    it('müşterinin açık ücreti yoksa ücret ekleme bağlantısı gösterir ve gönderilemez', async () => {
        clients.getClientBalance.mockReturnValue(of(balance([])));
        await setup();
        selectClient();
        expect(fixture.nativeElement.textContent).toContain('açık ücreti yok');
        expect(fixture.nativeElement.querySelector('a[href*="/panel/charges/new"]')).not.toBeNull();
        expect(cmp.canSubmit()).toBe(false);
    });

    it('geliş bağlamıyla gelindiyse ücret ekleme bağlantısı müşteri yanında visitId de taşır', async () => {
        query = { clientId: 'cl1', visitId: 'v1' };
        clients.getClientBalance.mockReturnValue(of(balance([])));
        await setup();
        const href = (fixture.nativeElement.querySelector('a[href*="/panel/charges/new"]') as HTMLAnchorElement).getAttribute('href');

        expect(href).toContain('clientId=cl1');
        expect(href).toContain('visitId=v1');
    });

    it('bakiye yüklenemezse hata gösterir', async () => {
        clients.getClientBalance.mockReturnValue(throwError(() => new Error('Müşteri bakiyesi yüklenemedi.')));
        await setup();
        selectClient();
        expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('bakiyesi yüklenemedi');
    });

    it('muayene bağlamı: müşteri ön seçilir, o muayenenin ücretleri tam tutarla dolu gelir ve muayene ödemeye bağlanır', async () => {
        query = { clientId: 'cl1', examinationId: 'ex1' };
        clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1', { examinationId: 'ex1' }), openCharge('ch2', { examinationId: 'ex2' })])));
        payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
        await setup();
        cmp.form.patchValue({ paidAtLocal: recentPaidAtLocal() });
        fixture.detectChanges();
        expect(cmp.form.controls.clientId.value).toBe('cl1');
        expect(cmp.allocations()).toEqual([{ chargeId: 'ch1', amount: 600 }]);
        cmp.onSubmit();
        expect(vi.mocked(payments.createPayment).mock.lastCall![0].examinationId).toBe('ex1');
    });

    it('geliş bağlamı: o gelişin ücretleri dolu gelir', async () => {
        query = { clientId: 'cl1', visitId: 'v1' };
        clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1', { visitId: 'v1' }), openCharge('ch2', { visitId: 'v2' })])));
        await setup();
        expect(cmp.allocations().map((a) => a.chargeId)).toEqual(['ch1']);
    });

    it('ücret bağlamı: yalnız o ücret tam tutarla dolu gelir, aynı gelişin diğer ücretleri boş kalır', async () => {
        query = { clientId: 'cl1', chargeId: 'ch2', visitId: 'v1' };
        clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1', { visitId: 'v1' }), openCharge('ch2', { visitId: 'v1' })])));
        await setup();
        expect(cmp.allocations().map((a) => a.chargeId)).toEqual(['ch2']);
    });

    it('müşteri değişince bağlam düşer ve tutarlar sıfırlanır', async () => {
        query = { clientId: 'cl1', examinationId: 'ex1' };
        clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1', { examinationId: 'ex1' })])));
        payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
        await setup();
        cmp.form.patchValue({ clientId: 'cl2', paidAtLocal: recentPaidAtLocal() });
        cmp.fillOutstanding(cmp.openCharges()[0]);
        cmp.onSubmit();
        expect(vi.mocked(payments.createPayment).mock.lastCall![0].examinationId).toBeNull();
    });

    it('salt okunur kiracıda gönderilmez', async () => {
        mutationBlocked = true;
        await setup();
        selectClient();
        cmp.fillOutstanding(cmp.openCharges()[0]);
        cmp.onSubmit();
        expect(payments.createPayment).not.toHaveBeenCalled();
        expect(fixture.nativeElement.textContent).toContain('salt okunur');
    });

    describe('ödeme zamanı alt sınırı (en çok 7 gün geri)', () => {
        afterEach(() => vi.useRealTimers());

        it('alt sınır sayfa açılışında sabitlenir: dakika değişince [min] değişmez (her CD turunda yeniden hesaplanınca NG0100)', async () => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date('2026-10-19T10:28:59.900Z')); // İstanbul 13:28, dakika sınırının hemen öncesi
            await setup();
            const minOf = () => fixture.debugElement.query(By.css('app-date-input[inputId="paidAtLocal"]')).injector.get(DateInputComponent).min();

            expect(minOf()).toBe('2026-10-12T13:28');

            vi.setSystemTime(new Date('2026-10-19T10:30:00.000Z'));
            fixture.detectChanges();

            expect(minOf()).toBe('2026-10-12T13:28');
        });
    });

    describe('ödeme zamanı hata mesajı', () => {
        const dateInput = () => fixture.debugElement.query(By.css('app-date-input[inputId="paidAtLocal"]')).injector.get(DateInputComponent);

        it('ileri saat girilince yalnız aralık mesajı görünür; zorunlu uyarısı eklenmez', async () => {
            await setup();
            // Seçici değeri İstanbul duvar saatidir (üst sınır gibi); tarayıcının saat diliminden bağımsız olsun diye öyle kurulur.
            const inTwoHours = toIstanbulDateTimeLocalInputValue(new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString());

            dateInput().onPickerChange(parseDateInputValue('datetime-local', inTwoHours));
            cmp.form.controls.paidAtLocal.markAsTouched();
            fixture.detectChanges();

            expect(cmp.form.controls.paidAtLocal.hasError('dateOutOfRange')).toBe(true);
            expect(fixture.nativeElement.textContent).toContain('arasında olmalıdır');
            expect(fixture.nativeElement.textContent).not.toContain('Ödeme tarihi / saati zorunludur.');
        });

        it('boş bırakılınca "Ödeme tarihi / saati zorunludur." görünür', async () => {
            await setup();
            // Tarih şimdi gelir (H2); kullanıcı silerse zorunlu uyarısı görünür.
            cmp.form.controls.paidAtLocal.setValue('');
            cmp.form.controls.paidAtLocal.markAsTouched();
            fixture.detectChanges();

            expect(fixture.nativeElement.textContent).toContain('Ödeme tarihi / saati zorunludur.');
        });
    });

    describe('kaydedilmemiş değişiklik (O2)', () => {
        it('bağlamdan dolan müşteri ve tutar kaydedilmemiş sayılmaz', async () => {
            query = { clientId: 'cl1', examinationId: 'ex1' };
            clients.getClientBalance.mockReturnValue(of(balance([openCharge('ch1', { examinationId: 'ex1' })])));
            await setup();

            expect(cmp.allocations()).toEqual([{ chargeId: 'ch1', amount: 600 }]);
            expect(cmp.hasUnsavedChanges()).toBe(false);
        });

        it('formda olmayan tutar girişi de kaydedilmemiş sayılır', async () => {
            await setup();
            cmp.form.controls.clientId.setValue('cl1');
            fixture.detectChanges();
            expect(cmp.hasUnsavedChanges()).toBe(false);

            cmp.onAmountInput(cmp.openCharges()[0], '400');

            expect(cmp.hasUnsavedChanges()).toBe(true);
        });

        it('kayıt başarılıysa yönlenmeden önce temiz sayılır', async () => {
            payments.createPayment.mockReturnValue(of({ id: 'pay1' }));
            await setup();
            selectClient();
            cmp.form.controls.note.markAsDirty();
            cmp.onAmountInput(cmp.openCharges()[0], '400');
            expect(cmp.hasUnsavedChanges()).toBe(true);
            let dirtyAtNavigate: boolean | undefined;

            vi.mocked(router.navigate).mockImplementation(() => {
                dirtyAtNavigate = cmp.hasUnsavedChanges();

                return Promise.resolve(true);
            });
            cmp.onSubmit();

            expect(router.navigate).toHaveBeenCalledWith(['/panel/payments', 'pay1'], { queryParams: { saved: '1' } });
            expect(dirtyAtNavigate).toBe(false);
        });

        it('kayıt hatasında değişiklik korunur', async () => {
            payments.createPayment.mockReturnValue(throwError(() => new Error('Sunucu hatası')));
            await setup();
            selectClient();
            cmp.form.controls.note.markAsDirty();
            cmp.onAmountInput(cmp.openCharges()[0], '400');
            cmp.onSubmit();

            expect(cmp.hasUnsavedChanges()).toBe(true);
        });
    });
});
