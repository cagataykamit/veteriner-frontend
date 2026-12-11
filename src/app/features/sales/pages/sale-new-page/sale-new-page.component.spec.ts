import type { Mock } from 'vitest';
import { signal, type WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { TenantPlanFeatureVm } from '@/app/core/tenant/models/tenant-access-state-vm.model';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { ClientSearchService } from '@/app/entities/client/services/client-search.service';
import { mapProductStockBatchesDtoToVm } from '@/app/entities/inventory/data/stock-batch.mapper';
import { QuickProductDialogComponent } from '@/app/entities/inventory/components/quick-product-dialog.component';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { StockBatchService } from '@/app/entities/inventory/services/stock-batch.service';
import { mapCreateSaleResponseToVm } from '@/app/features/sales/data/sale.mapper';
import type { CreateSaleRequest } from '@/app/features/sales/models/sale-api.model';
import type { SaleProductVm } from '@/app/features/sales/models/sale-vm.model';
import { SaleProductSearchService } from '@/app/features/sales/services/sale-product-search.service';
import { SalesService } from '@/app/features/sales/services/sales.service';
import type { CashRegisterDto } from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { SaleNewPageComponent } from './sale-new-page.component';
import { EDocumentsService } from '@/app/entities/e-document/services/e-documents.service';

/** e-belge diyaloğu ve bağlantı kartı sayfaya gömülü; gerçek HTTP yerine sessiz taklit. */
const eDocumentsStub = {
    preview: () => of({ connection: { status: 'NotConnected', environment: null, providerName: null }, groups: [], skipped: [], missingBuyerFields: [], buyer: null, clientId: '', clientName: '' }),
    getConnection: () => of({ clinicId: '', status: 'NotConnected', availableProviders: [] })
};

const mama: SaleProductVm = {
    id: 'p1',
    name: 'Mama 1 kg',
    sku: 'MAMA-1',
    barcode: '8690001',
    unit: 'adet',
    unitPrice: 45.5,
    currency: 'TRY',
    kind: 'Other',
    controlledClass: 'None'
};
const sampuan: SaleProductVm = { ...mama, id: 'p2', name: 'Şampuan', sku: 'SMP-1', barcode: '8690002', unitPrice: 20 };

const saleResponse = (created = true) =>
    mapCreateSaleResponseToVm({
        created,
        sale: {
            id: 's1',
            clinicId: 'c1',
            clientId: 'w1',
            clientName: 'Peşin müşteri',
            isWalkIn: true,
            status: 'Active',
            soldAtUtc: '2026-10-14T08:00:00Z',
            totalAmount: 45.5,
            paidAmount: 45.5,
            outstandingAmount: 0,
            lines: [{ id: 'sl1', productId: 'p1', productName: 'Mama 1 kg', unit: 'adet', quantity: 1, unitPrice: 45.5, lineAmount: 45.5 }]
        },
        stocks: [{ productId: 'p1', quantityOnHand: 2, isBelowMinimum: true }]
    });

describe('SaleNewPageComponent', () => {
    let fixture: ComponentFixture<SaleNewPageComponent>;
    let cmp: SaleNewPageComponent;
    let search: Mock;
    let findByBarcode: Mock;
    let createSale: Mock;
    let mutationBlocked: boolean;
    let registers: CashRegisterDto[];
    let locked: WritableSignal<TenantPlanFeatureVm | null>;
    let claims: string[];

    const el = () => fixture.nativeElement as HTMLElement;
    const searchInput = () => el().querySelector<HTMLInputElement>('#sale-search')!;
    const submitButton = () => el().querySelector<HTMLButtonElement>('button[data-testid="sale-submit"]')!;

    const typeAndEnter = async (text: string) => {
        const input = searchInput();

        input.value = text;
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        mutationBlocked = false;
        registers = [];
        locked = signal(null);
        claims = ['Sales.Read', 'CashRegisters.Read'];
        findByBarcode = vi.fn().mockName('findByBarcode');
        search = vi
            .fn()
            .mockName('search')
            .mockImplementation((term: string) => of([mama, sampuan].filter((p) => p.barcode === term || p.name.toLowerCase().includes(term.toLowerCase()))));
        createSale = vi
            .fn()
            .mockName('createSale')
            .mockImplementation(() => of(saleResponse()));
        const batches = mapProductStockBatchesDtoToVm({
            productId: 'p1',
            clinicId: 'c1',
            unit: 'adet',
            quantityOnHand: 15,
            availableQuantity: 10,
            expiredQuantity: 5,
            batchedQuantity: 15,
            unbatchedQuantity: 0,
            batches: [
                { id: 'old', clinicId: 'c1', productId: 'p1', lotNumber: 'L-OLD', expiryDate: '2020-01-01', initialQuantity: 5, remainingQuantity: 5, isExpired: true },
                { id: 'ok', clinicId: 'c1', productId: 'p1', lotNumber: 'L-OK', expiryDate: '2099-01-01', initialQuantity: 10, remainingQuantity: 10 }
            ]
        });

        await TestBed.configureTestingModule({
            imports: [SaleNewPageComponent],
            providers: [
                { provide: EDocumentsService, useValue: eDocumentsStub },
                provideRouter([]),
                { provide: SaleProductSearchService, useValue: { search, findByBarcode } },
                { provide: SalesService, useValue: { createSale } },
                { provide: StockBatchService, useValue: { getByProduct: () => of(batches) } },
                { provide: ClientSearchService, useValue: { search: () => of([]), getById: () => of({ id: 'cl1', fullName: 'Ali Veli', phone: '—', petNames: [], label: 'Ali Veli' }) } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c), getClinicId: () => 'c1' } },
                { provide: ProductService, useValue: { createWithStock: vi.fn() } },
                { provide: TenantReadOnlyContextService, useValue: { paymentsComingSoon: () => false, mutationBlocked: () => mutationBlocked, lockedPlanFeature: () => locked() } },
                { provide: CashRegistersService, useValue: { list: () => of(registers) } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(SaleNewPageComponent);
        cmp = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('sayfa açılınca arama kutusuna odaklanır; sepet boşken gönderim kapalıdır', async () => {
        await fixture.whenStable();
        expect(document.activeElement).toBe(searchInput());
        expect(el().querySelector('[data-testid="sale-cart"]')!.textContent).toContain('Sepet boş');
        expect(submitButton().disabled).toBe(true);
    });

    it('Enter ile barkod eşleşmesi doğrudan sepete eklenir ve arama kutusu temizlenir', async () => {
        await typeAndEnter('8690001');
        expect(el().querySelectorAll('[data-testid="sale-line"]')).toHaveLength(1);
        expect(el().querySelector('[data-testid="sale-line"]')!.textContent).toContain('Mama 1 kg');
        expect(searchInput().value).toBe('');
        expect(el().querySelector('[data-testid="sale-totals"]')!.textContent).toContain('45,50');
    });

    it('aynı ürün tekrar okutulunca yeni satır açılmaz, miktar artar', async () => {
        await typeAndEnter('8690001');
        await typeAndEnter('8690001');
        expect(el().querySelectorAll('[data-testid="sale-line"]')).toHaveLength(1);
        expect(cmp['lines']()[0].quantity).toBe(2);
        expect(el().querySelector('[data-testid="sale-totals"]')!.textContent).toContain('91,00');
    });

    it('kamerayla okunan barkod tam eşleşen ürünü sepete ekler', async () => {
        findByBarcode.mockReturnValue(of(mama));
        cmp['onScanned']('8690001');
        fixture.detectChanges();
        expect(findByBarcode).toHaveBeenCalledWith('8690001');
        expect(cmp['lines']().map((l) => l.product.id)).toEqual(['p1']);
        expect(searchInput().value).toBe('');
    });

    it('kamerayla okunan barkodla ürün yoksa barkod kutuda kalır ve bulunamadı yazılır', async () => {
        findByBarcode.mockReturnValue(of(null));
        cmp['onScanned']('000');
        fixture.detectChanges();
        expect(cmp['lines']()).toHaveLength(0);
        expect(searchInput().value).toBe('000');
        expect(el().textContent).toContain('Satılabilir ürün bulunamadı');
    });

    describe('bulunamayan ürünü yerinde ekleme', () => {
        const recreate = () => {
            fixture.destroy();
            fixture = TestBed.createComponent(SaleNewPageComponent);
            cmp = fixture.componentInstance;
            fixture.detectChanges();
        };

        const dialog = () => fixture.debugElement.query(By.directive(QuickProductDialogComponent))?.componentInstance as QuickProductDialogComponent | undefined;
        const newProductButton = () => el().querySelector<HTMLButtonElement>('[data-testid="sale-new-product"]');

        it('ürün ve stok girişi yetkisi yoksa düğme yok, nedeni yazılır', async () => {
            claims = [...claims, 'Products.Create'];
            recreate();
            await typeAndEnter('12345');

            expect(el().querySelector('[data-testid="sale-not-found"]')!.textContent).toContain('yöneticinize başvurun');
            expect(newProductButton()).toBeNull();
            expect(dialog()).toBeUndefined();
        });

        it('barkod gibi aramada pencere barkodu dolu, satılabilir türlerle ve aktif klinikle açılır', async () => {
            claims = [...claims, 'Products.Create', 'StockMovements.Create'];
            recreate();
            await typeAndEnter('12345');
            newProductButton()!.click();
            fixture.detectChanges();

            const d = dialog()!;

            expect(d.visible()).toBe(true);
            expect(d.initialBarcode()).toBe('12345');
            expect(d.initialName()).toBe('');
            expect(d.kinds()).toEqual(['Other', 'Medicine']);
            expect(d.stockClinicId()).toBe('c1');
        });

        it('ad gibi aramada metin ada yazılı gelir', async () => {
            claims = [...claims, 'Products.Create', 'StockMovements.Create'];
            recreate();
            await typeAndEnter('kedi maması');
            newProductButton()!.click();
            fixture.detectChanges();

            expect(dialog()!.initialName()).toBe('kedi maması');
            expect(dialog()!.initialBarcode()).toBe('');
        });

        it('oluşan ürün sepete 1 adet eklenir; eldeki daha azsa o kadar', () => {
            claims = [...claims, 'Products.Create', 'StockMovements.Create'];
            recreate();
            cmp['onProductCreated']({ id: 'p9', name: 'Kedi maması', kind: 'Other', unit: 'Adet', unitPrice: 150, barcode: '12345', stockQuantity: 7 });
            cmp['onProductCreated']({ id: 'p10', name: 'Toz', kind: 'Other', unit: 'kg', unitPrice: 10, barcode: '', stockQuantity: 0.5 });
            fixture.detectChanges();

            expect(cmp['lines']().map((l) => [l.product.id, l.quantity, l.unitPrice, l.product.barcode])).toEqual([
                ['p9', 1, 150, '12345'],
                ['p10', 0.5, 10, '']
            ]);
            expect(el().querySelector('[data-testid="sale-totals"]')!.textContent).toContain('155,00');
        });
    });

    it('kamera paketi kilitliyse kilitli düğme gösterilir, elle arama açık kalır', async () => {
        locked.set({ feature: 'MobileBarcode', isEnabled: false, requiredPlanCode: 'Pro' });
        fixture.detectChanges();
        expect(el().querySelector('[data-testid="barcode-scan-locked"]')).not.toBeNull();
        expect(el().querySelector('[data-testid="barcode-scan-button"]')).toBeNull();
        await typeAndEnter('8690001');
        expect(cmp['lines']()).toHaveLength(1);
    });

    it('belirsiz aramada Enter listeyi gösterir, satıra tıklayınca ekler', async () => {
        search.mockReturnValue(of([mama, sampuan]));
        await typeAndEnter('a');
        expect(cmp['lines']()).toHaveLength(0);
        const options = el().querySelectorAll<HTMLButtonElement>('[data-testid="sale-results"] button');

        expect(options).toHaveLength(2);
        options[1].click();
        fixture.detectChanges();
        expect(cmp['lines']().map((l) => l.product.id)).toEqual(['p2']);
    });

    it('birim fiyat satırda düzenlenir ve toplama yansır', async () => {
        await typeAndEnter('8690001');
        const price = el().querySelector<HTMLInputElement>('[id^="p-"]')!;

        price.value = '50';
        price.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(cmp['lines']()[0].unitPrice).toBe(50);
        expect(el().querySelector('[data-testid="sale-totals"]')!.textContent).toContain('50,00');
    });

    it('parti seçeneklerinde süresi geçmiş parti seçilemez ve kullanılabilir/süresi geçmiş miktar gösterilir', async () => {
        await typeAndEnter('8690001');
        const batch = cmp['lineViews']()[0].batch!;

        expect(batch.options!.find((o) => o.value === 'old')!.disabled).toBe(true);
        expect(el().querySelector('[data-testid="sale-batch"]')!.textContent).toContain('Kullanılabilir 10 adet · Süresi geçmiş 5 adet');
    });

    it('peşin müşteri: ödeme modu seçimi yok, istek clientId olmadan tam ödemeyle gider; başarıda fiş gösterilir', async () => {
        await typeAndEnter('8690001');
        expect(el().querySelector('[data-testid="sale-mode"]')).toBeNull();
        expect(el().querySelector('[data-testid="sale-walk-in"]')).not.toBeNull();
        expect(submitButton().disabled).toBe(false);

        cmp['submit']();
        fixture.detectChanges();

        const req = vi.mocked(createSale).mock.lastCall![0] as CreateSaleRequest;

        expect(req.clientId).toBeUndefined();
        expect(req.clinicId).toBe('c1');
        expect(req.lines).toEqual([{ productId: 'p1', quantity: 1, unitPrice: 45.5, batchId: undefined }]);
        expect(req.payment).toEqual({ method: 'Cash', amount: 45.5 });
        expect(req.requestId).toBeTruthy();
        expect(el().querySelector('[data-testid="sale-done"]')).not.toBeNull();
        expect(el().querySelector('.sale-receipt')!.textContent).toContain('resmî belge, fatura veya e-belge değildir');
        expect(el().querySelector('[data-testid="sale-low-stock"]')!.textContent).toContain('Mama 1 kg');
    });

    it('müşterili satışta veresiye: ödeme gönderilmez', async () => {
        await typeAndEnter('8690001');
        cmp['onClientChange']('cl1');
        cmp['mode'].set('credit');
        fixture.detectChanges();
        expect(el().querySelector('[data-testid="sale-mode"]')).not.toBeNull();
        expect(el().querySelector('[data-testid="sale-totals"]')!.textContent).toContain('Veresiye');

        cmp['submit']();

        const req = vi.mocked(createSale).mock.lastCall![0] as CreateSaleRequest;

        expect(req.clientId).toBe('cl1');
        expect(req.payment).toBeUndefined();
    });

    it('kısmi ödeme tutarı toplamdan azsa gider, değilse gönderim kapalıdır', async () => {
        await typeAndEnter('8690001');
        cmp['onClientChange']('cl1');
        cmp['mode'].set('partial');
        cmp['partialAmount'].set(100);
        fixture.detectChanges();
        expect(submitButton().disabled).toBe(true);
        expect(el().textContent).toContain('toplamdan az olmalı');

        cmp['partialAmount'].set(20);
        fixture.detectChanges();
        expect(submitButton().disabled).toBe(false);
        cmp['submit']();
        expect((vi.mocked(createSale).mock.lastCall![0] as CreateSaleRequest).payment).toEqual({ method: 'Cash', amount: 20 });
    });

    it('peşin müşteride nakitte kasa sorulur ve seçilen kasa gider; veresiyede kasa sorulmaz', async () => {
        registers = [
            { id: 'r-main', clinicId: 'c1', code: 'ANA', name: 'Ana kasa', isMain: true, isActive: true, kind: 'Cash', isDefault: false },
            { id: 'r2', clinicId: 'c1', code: 'ONB', name: 'Ön büro', isMain: false, isActive: true, kind: 'Cash', isDefault: false }
        ];
        fixture = TestBed.createComponent(SaleNewPageComponent);
        cmp = fixture.componentInstance;
        fixture.detectChanges();
        const registerSelect = () => el().querySelector('[data-testid="cash-register-select"]');

        await typeAndEnter('8690001');
        cmp['onClientChange']('cl1');
        cmp['mode'].set('credit');
        fixture.detectChanges();
        expect(registerSelect()).toBeNull();
        expect(cmp['cashRegisterId']()).toBeNull();

        cmp['onClientChange']('');
        fixture.detectChanges();
        expect(registerSelect()).not.toBeNull();
        expect(cmp['cashRegisterId']()).toBe('r-main');

        cmp['cashRegisterId'].set('r2');
        cmp['submit']();
        expect((vi.mocked(createSale).mock.lastCall![0] as CreateSaleRequest).payment).toEqual({ method: 'Cash', amount: 45.5, cashRegisterId: 'r2' });
    });

    it('müşteri temizlenince ödeme modu tam ödemeye döner', async () => {
        cmp['onClientChange']('cl1');
        cmp['mode'].set('credit');
        cmp['onClientChange']('');
        expect(cmp['mode']()).toBe('full');
    });

    it('hata sonrası mesaj gösterilir; yeniden gönderim aynı requestId ile yapılır, başarıdan sonra yenilenir', async () => {
        createSale
            .mockReturnValueOnce(throwError(() => new Error('Sunucuya ulaşılamıyor. Bağlantıyı kontrol edin.')))
            .mockReturnValueOnce(of(saleResponse(false)))
            .mockReturnValueOnce(of(saleResponse()));
        await typeAndEnter('8690001');

        cmp['submit']();
        fixture.detectChanges();
        expect(el().querySelector('[data-testid="sale-error"]')!.textContent).toContain('Sunucuya ulaşılamıyor');
        expect(el().textContent).toContain('satış iki kez kaydedilmez');
        const firstId = (vi.mocked(createSale).mock.lastCall![0] as CreateSaleRequest).requestId;

        cmp['submit']();
        fixture.detectChanges();
        expect((vi.mocked(createSale).mock.lastCall![0] as CreateSaleRequest).requestId).toBe(firstId);
        expect(el().querySelector('[data-testid="sale-done"]')!.textContent).toContain('daha önce kaydedilmişti');

        el().querySelector<HTMLButtonElement>('button[data-testid="sale-new"]')!.click();
        fixture.detectChanges();
        await typeAndEnter('8690001');
        cmp['submit']();
        expect((vi.mocked(createSale).mock.lastCall![0] as CreateSaleRequest).requestId).not.toBe(firstId);
    });

    it('abonelik salt okunursa gönderim kapalıdır', async () => {
        mutationBlocked = true;
        await typeAndEnter('8690001');
        expect(submitButton().disabled).toBe(true);
        cmp['submit']();
        expect(createSale).not.toHaveBeenCalled();
    });

    it('arama hatası kutunun altında gösterilir', async () => {
        search.mockReturnValue(throwError(() => new Error('Ürünler aranamadı.')));
        await typeAndEnter('xyz');
        expect(el().textContent).toContain('Ürünler aranamadı.');
    });
});
