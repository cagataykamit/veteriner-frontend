import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import { GoodsReceiptPageComponent } from '@/app/features/inventory/pages/goods-receipt-page/goods-receipt-page.component';
import type { CreateGoodsReceiptRequest } from '@/app/features/inventory/models/goods-receipt-api.model';
import { GoodsReceiptSubmitError, type GoodsReceiptProductPick } from '@/app/features/inventory/models/goods-receipt-form.model';
import { GoodsReceiptService } from '@/app/features/inventory/services/goods-receipt.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import type { ProductDetailVm, ProductListItemVm } from '@/app/entities/inventory/models/product-vm.model';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { SupplierDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';

const plain: GoodsReceiptProductPick = { id: 'p1', label: 'Serum (S1)', barcode: '869', requiresLotAndExpiry: false };
const vaccine: GoodsReceiptProductPick = { id: 'p2', label: 'Kuduz aşısı (V1)', barcode: '', requiresLotAndExpiry: true };

describe('GoodsReceiptPageComponent', () => {
    let fixture: ComponentFixture<GoodsReceiptPageComponent>;
    let cmp: GoodsReceiptPageComponent;
    let service: MockedObject<GoodsReceiptService>;
    let products: MockedObject<ProductService>;

    const setup = async (query: Record<string, string> = {}, claims: string[] = []) => {
        service = {
            create: vi.fn().mockName('GoodsReceiptService.create')
        } as unknown as MockedObject<GoodsReceiptService>;
        products = {
            getProducts: vi.fn().mockName('ProductService.getProducts'),
            getById: vi.fn().mockName('ProductService.getById'),
            findByBarcode: vi.fn().mockName('ProductService.findByBarcode')
        } as unknown as MockedObject<ProductService>;
        products.getById.mockReturnValue(of({ id: 'p1', name: 'Serum', sku: 'S1', barcode: '869', requiresLotAndExpiry: false } as unknown as ProductDetailVm));
        await TestBed.configureTestingModule({
            imports: [GoodsReceiptPageComponent],
            providers: [
                provideRouter([]),
                { provide: GoodsReceiptService, useValue: service },
                { provide: ProductService, useValue: products },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } },
                { provide: ClinicsService, useValue: { listClinics: () => of([{ id: 'c1', name: 'Merkez', isActive: true }]) } },
                { provide: AuthService, useValue: { getClinicId: () => 'c1', getClinicName: () => 'Merkez', hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: SuppliersService, useValue: { listActive: () => of([{ id: 's1', name: 'Anadolu Ecza', balance: 0, isActive: true }]), create: vi.fn() } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(GoodsReceiptPageComponent);
        cmp = fixture.componentInstance;
        fixture.detectChanges();
    };

    const fillFirstLine = (product: GoodsReceiptProductPick, extra: Record<string, unknown> = {}) => cmp.lines.at(0).patchValue({ product, quantity: 2, ...extra });

    it("S-03 telefon: girilen satır tek satır özete iner, aynı anda tek satır açık; eksik zorunlu seri/lot özette kırmızı; Sil Tamam'ın sağında", async () => {
        const narrow = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList);

        await setup();
        const root = fixture.nativeElement as HTMLElement;

        expect(root.querySelector('table')).toBeNull();
        expect(root.querySelector('[data-testid="gr-row-0"]')).not.toBeNull();

        fillFirstLine(vaccine, { unitCost: 45 });
        cmp.addLine();
        fixture.detectChanges();

        expect(cmp.openLine()).toBe(cmp.lines.at(1));
        const summary = root.querySelector('[data-testid="gr-line-summary-0"]')!;

        expect(summary.textContent).toContain('Kuduz aşısı (V1)');
        expect(summary.textContent).toContain('2 × 45,00');
        expect(summary.querySelector('[data-testid="gr-line-problem"]')?.textContent).toContain('Seri/lot ve SKT zorunlu');
        expect(summary.querySelector('.text-danger')).not.toBeNull();

        const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-testid="gr-row-1"] button')).map((b) => b.textContent?.trim());

        expect(buttons.indexOf('Sil')).toBe(buttons.indexOf('Tamam') + 1);

        (summary as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(root.querySelectorAll('[data-testid^="gr-row-"]').length).toBe(1);
        expect(root.querySelector('[data-testid="gr-row-0"]')).not.toBeNull();

        cmp.lines.at(0).patchValue({ lotNumber: 'A24117', expiryDate: '2030-06-30' });
        root.querySelector<HTMLButtonElement>('[data-testid="gr-line-done"]')!.click();
        fixture.detectChanges();
        const done = root.querySelector('[data-testid="gr-line-summary-0"]')!;

        expect(done.textContent).toContain('Lot A24117 · SKT 06.2030');
        expect(done.querySelector('[data-testid="gr-line-problem"]')).toBeNull();
        narrow.mockRestore();
    });

    it('düşük stok kısayolu: ürün ve önerilen miktar ilk satıra ön dolu gelir', async () => {
        await setup({ productId: 'p1', quantity: '7' });
        expect(products.getById).toHaveBeenCalledWith('p1');
        const v = cmp.lines.at(0).getRawValue();

        expect((v.product as GoodsReceiptProductPick).id).toBe('p1');
        expect(v.quantity).toBe(7);
        expect(cmp.form.controls.clinicId.value).toBe('c1');
    });

    it('aşı satırında seri+SKT yoksa gönderilmez; geçmiş SKT onaysızsa gönderilmez, onaylı gönderilir', async () => {
        await setup();
        service.create.mockReturnValue(of({ created: true, lineCount: 1 }));
        fillFirstLine(vaccine);
        cmp.onSubmit();
        expect(service.create).not.toHaveBeenCalled();
        expect(cmp.lines.at(0).hasError('lotRequired')).toBe(true);

        cmp.lines.at(0).patchValue({ lotNumber: 'L1', expiryDate: '2020-01-01' });
        cmp.onSubmit();
        expect(service.create).not.toHaveBeenCalled();
        expect(cmp.lines.at(0).hasError('expiredNotAcknowledged')).toBe(true);

        cmp.lines.at(0).patchValue({ acknowledgeExpired: true });
        cmp.onSubmit();
        const sent = vi.mocked(service.create).mock.lastCall![0] as CreateGoodsReceiptRequest;

        expect(sent.lines[0]).toEqual(expect.objectContaining({ productId: 'p2', lotNumber: 'L1', expiryDate: '2020-01-01', acknowledgeExpired: true }));
    });

    it('M5: gider izni olmadan tedarikçi cari alanı yok, gövdede tedarikçi gitmez', async () => {
        await setup();
        service.create.mockReturnValue(of({ created: true, lineCount: 1 }));

        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="gr-supplier-account"]')).toBeNull();
        fillFirstLine(plain, { unitCost: 50 });
        cmp.onSubmit();
        const sent = vi.mocked(service.create).mock.lastCall![0] as CreateGoodsReceiptRequest;

        expect(sent.supplierId).toBeUndefined();
        expect(sent.payableAmount).toBeUndefined();
    });

    it('M5: tedarikçi seçilince firma adı dolar; tutar ve vade borç olarak gönderilir, tedarikçi kaldırılınca temizlenir', async () => {
        await setup({}, ['Expenses.Create']);
        service.create.mockReturnValue(of({ created: true, lineCount: 1, supplierBillId: 'b1', supplierId: 's1' }));
        const root = fixture.nativeElement as HTMLElement;

        expect(root.querySelector('[data-testid="gr-supplier-account"]')).not.toBeNull();
        cmp.setSupplier('s1');
        cmp.onSupplierSelected({ id: 's1', name: 'Anadolu Ecza' } as SupplierDto);
        fixture.detectChanges();
        expect(cmp.form.controls.supplierName.value).toBe('Anadolu Ecza');
        expect(root.querySelector('[data-testid="gr-supplier-hint"]')?.textContent).toContain('borç yazılır');

        cmp.form.patchValue({ payableAmount: 1180, dueDate: '2099-01-31' });
        fillFirstLine(plain, { unitCost: 500 });
        cmp.onSubmit();
        const sent = vi.mocked(service.create).mock.lastCall![0] as CreateGoodsReceiptRequest;

        expect(sent).toEqual(expect.objectContaining({ supplierId: 's1', payableAmount: 1180, dueDate: '2099-01-31', supplierName: 'Anadolu Ecza' }));
        fixture.detectChanges();
        expect(root.querySelector('[data-testid="goods-receipt-debt"]')).not.toBeNull();
        expect(root.querySelector('[data-testid="goods-receipt-supplier-link"]')).not.toBeNull();

        cmp.startNew();
        cmp.setSupplier('s1');
        cmp.form.patchValue({ payableAmount: 10 });
        cmp.setSupplier(null);
        expect(cmp.form.controls.payableAmount.value).toBeNull();
    });

    it('hata sonrası form korunur ve yeniden gönderim aynı requestId ile gider; hata satıra yansır', async () => {
        await setup();
        service.create.mockReturnValueOnce(throwError(() => new GoodsReceiptSubmitError('Satır 1 kaydedilemedi. Hiçbir satır kaydedilmedi.', { 0: 'Ürün pasif.' }))).mockReturnValueOnce(of({ created: true, lineCount: 1 }));
        fillFirstLine(plain);
        cmp.onSubmit();
        expect(cmp.submitError()).toContain('Hiçbir satır kaydedilmedi');
        expect(cmp.result()).toBeNull();
        expect(cmp.lines.at(0).getRawValue().quantity).toBe(2);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="gr-row-notes-0"]')?.textContent).toContain('Ürün pasif.');

        cmp.onSubmit();
        const [first, second] = vi.mocked(service.create).mock.calls.map((a) => a[0] as CreateGoodsReceiptRequest);

        expect(second.requestId).toBe(first.requestId);
        expect(cmp.result()).toEqual({ created: true, lineCount: 1 });
    });

    it('başarıdan sonra yeni mal kabul yeni requestId üretir', async () => {
        await setup();
        service.create.mockReturnValue(of({ created: false, lineCount: 1 }));
        fillFirstLine(plain);
        cmp.onSubmit();
        const first = (vi.mocked(service.create).mock.lastCall![0] as CreateGoodsReceiptRequest).requestId;

        cmp.startNew();
        fillFirstLine(plain);
        cmp.onSubmit();
        expect((vi.mocked(service.create).mock.lastCall![0] as CreateGoodsReceiptRequest).requestId).not.toBe(first);
    });

    it('kamerayla okunan barkod stok takipli aktif ürünü ilk boş satıra, sonra yeni satıra yazar', async () => {
        await setup();
        products.findByBarcode.mockReturnValue(of({ id: 'p1', name: 'Serum', sku: 'S1', barcode: '869', requiresLotAndExpiry: false } as unknown as ProductListItemVm));

        cmp.onScanned('869');
        cmp.onScanned('869');

        expect(products.findByBarcode).toHaveBeenCalledWith('869', { isActive: true, stockTrackedOnly: true });
        expect(cmp.lines.length).toBe(2);
        expect((cmp.lines.at(0).getRawValue().product as GoodsReceiptProductPick).label).toBe('Serum (S1)');
        expect((cmp.lines.at(1).getRawValue().product as GoodsReceiptProductPick).id).toBe('p1');
        expect(cmp.scanNotice()).toBeNull();
    });

    it('barkodla ürün bulunmazsa satır değişmez ve elle arama önerilir', async () => {
        await setup();
        products.findByBarcode.mockReturnValue(of(null));

        cmp.onScanned('000');
        fixture.detectChanges();

        expect(cmp.lines.at(0).getRawValue().product).toBeFalsy();
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="gr-scan-notice"]')?.textContent).toContain('"000" barkodlu');
    });

    it('satır sayısı 100 ile sınırlıdır; son satır silinmez', async () => {
        await setup();

        for (let i = 0; i < 150; i++) {
            cmp.addLine();
        }

        expect(cmp.lines.length).toBe(100);

        while (cmp.lines.length > 1) {
            cmp.removeLine(0);
        }

        cmp.removeLine(0);
        expect(cmp.lines.length).toBe(1);
    });
});
