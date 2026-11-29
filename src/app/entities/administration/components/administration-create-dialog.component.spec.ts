import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { AdministrationCreateDialogComponent } from '@/app/entities/administration/components/administration-create-dialog.component';
import type { AdministrationCreateResultVm } from '@/app/entities/administration/models/administration-vm.model';
import { AdministrationsService } from '@/app/entities/administration/services/administrations.service';
import { StockShortageConfirmationError } from '@/app/entities/administration/utils/administration-error.utils';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ProductStockBatchesVm, StockBatchVm } from '@/app/entities/inventory/models/stock-batch-vm.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { DrugGuideService } from '@/app/entities/drug-guide/services/drug-guide.service';
import { StockBatchService } from '@/app/entities/inventory/services/stock-batch.service';

const product = { id: 'pr1', name: 'Serum', sku: 'SRM-1', categoryName: '—', unit: 'şişe', unitPriceText: '—', currency: 'TRY', isActive: true, statusLabel: 'Aktif', statusSeverity: 'success' };

const batch = (id: string, over: Partial<StockBatchVm> = {}): StockBatchVm => ({
    id,
    lotNumber: `LOT-${id}`,
    expiryDate: '2027-01-01',
    expiryText: '01.01.2027',
    expiryStatus: 'ok',
    expiryBadgeLabel: '',
    expiryBadgeSeverity: 'secondary',
    isExpired: false,
    initialQuantity: 10,
    remainingQuantity: 4,
    remainingText: '4',
    unit: 'şişe',
    supplierName: '—',
    invoiceText: '—',
    receivedText: '—',
    ...over
});

const batchInfo = (batches: StockBatchVm[], unbatchedQuantity = 0): ProductStockBatchesVm => ({
    productId: 'pr1',
    clinicId: 'c1',
    unit: 'şişe',
    quantityOnHand: 10,
    availableText: '10',
    expiredQuantity: 0,
    expiredText: '0',
    quantityOnHandText: '10',
    batchedQuantityText: '8',
    unbatchedQuantity,
    unbatchedQuantityText: String(unbatchedQuantity),
    batches
});

const result = (created: boolean): AdministrationCreateResultVm => ({
    created,
    administration: {
        id: 'a1',
        petId: 'p1',
        examinationId: 'e1',
        treatmentId: null,
        productId: 'pr1',
        productName: 'Serum',
        productSku: null,
        unit: 'şişe',
        quantity: 0.5,
        administeredAtUtc: '2026-10-13T08:00:00Z',
        notes: null,
        isVoided: false,
        voidedAtUtc: null,
        voidReason: null,
        voidStockOutcome: null,
        addedAfterFinalization: false,
        lateEntryReason: null,
        createdAtUtc: '2026-10-13T08:00:00Z',
        batchId: null,
        lotNumber: null,
        expiryDate: null,
        vaccinationId: null,
        route: null,
        site: null,
        productManufacturer: null,
        billing: null,
        includedInPackage: false
    },
    stock: { quantityOnHand: 4.5, availableQuantity: 4.5, minimumStockLevel: 2, isBelowMinimum: false, countRequired: false }
});

describe('AdministrationCreateDialogComponent', () => {
    let fixture: ComponentFixture<AdministrationCreateDialogComponent>;
    let cmp: AdministrationCreateDialogComponent;
    let service: MockedObject<AdministrationsService>;
    let saved: AdministrationCreateResultVm[];
    let batches: MockedObject<StockBatchService>;

    beforeEach(async () => {
        service = {
            createAdministration: vi.fn().mockName('AdministrationsService.createAdministration')
        } as unknown as MockedObject<AdministrationsService>;
        service.createAdministration.mockReturnValue(of(result(true)));
        batches = {
            getByProduct: vi.fn().mockName('StockBatchService.getByProduct')
        } as unknown as MockedObject<StockBatchService>;
        batches.getByProduct.mockReturnValue(of(batchInfo([batch('b1', { expiryDate: '2026-12-01' }), batch('b2', { remainingQuantity: 9, remainingText: '9' })])));
        await TestBed.configureTestingModule({
            imports: [AdministrationCreateDialogComponent],
            providers: [
                { provide: AdministrationsService, useValue: service },
                { provide: StockBatchService, useValue: batches },
                { provide: AuthService, useValue: { getClinicId: () => 'c1' } },
                // Rehber notu (REF-001) bu testlerin konusu değil; boş bilgi döner.
                { provide: DrugGuideService, useValue: { getProductInfo: () => of([]) } },
                { provide: ProductService, useValue: { getProducts: () => of({ items: [product], page: 1, pageSize: 200, totalItems: 1, totalPages: 1 }) } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(AdministrationCreateDialogComponent);
        cmp = fixture.componentInstance;
        saved = [];
        cmp.saved.subscribe((r) => saved.push(r));
        fixture.componentRef.setInput('petId', 'p1');
        fixture.componentRef.setInput('examinationId', 'e1');
        cmp.visible.set(true);
        fixture.detectChanges();
    });

    it('ürün ve miktar olmadan gönderilmez', () => {
        cmp.onSubmit();
        expect(service.createAdministration).not.toHaveBeenCalled();
        expect(cmp.form.controls.productId.touched).toBe(true);
    });

    it('sınır dışı miktarlar reddedilir (0, 4 ondalık, 100000 üstü)', () => {
        cmp.form.patchValue({ productId: 'pr1' });

        for (const q of [0, -1, 0.0001, 100001]) {
            cmp.form.controls.quantity.setValue(q);
            expect(cmp.form.controls.quantity.valid, String(q)).toBe(false);
        }

        cmp.form.controls.quantity.setValue(0.5);
        expect(cmp.form.controls.quantity.valid).toBe(true);
    });

    it('seçilen ürünün birimi miktar etiketinde gösterilir', () => {
        cmp.form.patchValue({ productId: 'pr1' });
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).ownerDocument.body.textContent).toContain('(şişe)');
    });

    it('geçerli formda bağlam ve requestId ile çağırır, başarıda kapanır ve saved yayar', () => {
        cmp.form.patchValue({ productId: 'pr1', quantity: 0.5, notes: 'Damar yolu' });
        cmp.onSubmit();
        const arg = vi.mocked(service.createAdministration).mock.lastCall![0];

        expect(arg).toEqual(expect.objectContaining({ petId: 'p1', examinationId: 'e1', productId: 'pr1', quantity: 0.5, notes: 'Damar yolu', administeredAtUtc: null }));
        expect(arg.requestId).toBeTruthy();
        expect(cmp.visible()).toBe(false);
        expect(saved.length).toBe(1);
    });

    it('sunucu hatası (ör. yetersiz stok) miktar veya ürün değişince temizlenir', () => {
        service.createAdministration.mockReturnValue(throwError(() => new Error('Yetersiz stok.')));
        cmp.form.patchValue({ productId: 'pr1', quantity: 10 });
        cmp.onSubmit();
        expect(cmp.submitError()).toBe('Yetersiz stok.');
        cmp.form.controls.quantity.setValue(2);
        expect(cmp.submitError()).toBeNull();
    });

    it('ürün seçilince Miktar hatası kullanıcı yazmadan görünmez', () => {
        cmp.form.controls.productId.setValue('pr1');
        cmp.form.controls.quantity.markAsTouched();
        fixture.detectChanges();
        expect(document.body.textContent).not.toContain("0'dan büyük");
        cmp.form.controls.quantity.setValue(0);
        cmp.form.controls.quantity.markAsDirty();
        fixture.detectChanges();
        expect(document.body.textContent).toContain("0'dan büyük");
    });

    it('hata sonrası yeniden denemede aynı requestId kullanılır; başarıdan sonra yenilenir', () => {
        service.createAdministration.mockReturnValue(throwError(() => new Error('Stok aynı anda başka bir işlemle değişti.')));
        cmp.form.patchValue({ productId: 'pr1', quantity: 1 });
        cmp.onSubmit();
        expect(cmp.submitError()).toBe('Stok aynı anda başka bir işlemle değişti.');
        expect(cmp.visible()).toBe(true);
        service.createAdministration.mockReturnValue(of(result(true)));
        cmp.onSubmit();
        const [first, second] = vi.mocked(service.createAdministration).mock.calls.map((c) => c[0].requestId);

        expect(second).toBe(first);

        cmp.visible.set(true);
        fixture.detectChanges();
        cmp.form.patchValue({ productId: 'pr1', quantity: 1 });
        cmp.onSubmit();
        expect(vi.mocked(service.createAdministration).mock.lastCall![0].requestId).not.toBe(first);
    });

    it('taslak muayenede gerekçe alanı yok ve lateEntryReason gönderilmez', () => {
        expect((fixture.nativeElement as HTMLElement).ownerDocument.querySelector('[data-testid="late-entry-reason"]')).toBeNull();
        cmp.form.patchValue({ productId: 'pr1', quantity: 1, lateEntryReason: 'yok sayılmalı' });
        cmp.onSubmit();
        expect(vi.mocked(service.createAdministration).mock.lastCall![0].lateEntryReason).toBeNull();
    });

    it('sonradan eklemede gerekçe 5–500 karakter zorunlu; geçerliyse lateEntryReason ile gider', () => {
        fixture.componentRef.setInput('lateEntry', true);
        cmp.visible.set(false);
        fixture.detectChanges();
        cmp.visible.set(true);
        fixture.detectChanges();
        const doc = (fixture.nativeElement as HTMLElement).ownerDocument;

        expect(doc.querySelector('[data-testid="late-entry-reason"]')).not.toBeNull();
        expect(doc.body.textContent).toContain('Kesinleştirmeden sonra eklendi');

        cmp.form.patchValue({ productId: 'pr1', quantity: 1, lateEntryReason: 'abc' });
        cmp.onSubmit();
        expect(service.createAdministration).not.toHaveBeenCalled();

        cmp.form.patchValue({ lateEntryReason: '  İlaç yazılmayı unutuldu ' });
        cmp.onSubmit();
        expect(vi.mocked(service.createAdministration).mock.lastCall![0].lateEntryReason).toBe('  İlaç yazılmayı unutuldu ');
    });

    it('ürün seçilince aktif klinik için parti listesi istenir ve otomatik seçenek varsayılandır', () => {
        cmp.form.patchValue({ productId: 'pr1' });
        fixture.detectChanges();
        expect(batches.getByProduct).toHaveBeenCalledWith('pr1', 'c1');
        expect(cmp.form.controls.batchId.value).toBe('');
        expect(cmp.batchOptions().map((o) => o.value)).toEqual(['', 'b1', 'b2']);
    });

    it("otomatikte batchId gönderilmez ve SKT'si en yakın yeterli parti önerilir", () => {
        cmp.form.patchValue({ productId: 'pr1', quantity: 2 });
        fixture.detectChanges();
        expect(cmp.batchGuide()?.text).toContain('LOT-b1');
        cmp.onSubmit();
        expect(vi.mocked(service.createAdministration).mock.lastCall![0].batchId).toBeNull();
    });

    it('miktar ilk partiyi aşınca öneri sıradaki yeterli partiye geçer', () => {
        cmp.form.patchValue({ productId: 'pr1', quantity: 6 });
        expect(cmp.batchGuide()?.text).toContain('LOT-b2');
    });

    it('seçilen parti batchId olarak gider; kalanı aşan miktar uyarılır', () => {
        cmp.form.patchValue({ productId: 'pr1', quantity: 5 });
        cmp.form.controls.batchId.setValue('b1');
        expect(cmp.batchGuide()).toEqual(expect.objectContaining({ warn: true }));
        cmp.form.controls.quantity.setValue(3);
        expect(cmp.batchGuide()?.warn).toBe(false);
        expect(cmp.batchGuide()?.text).toContain('kalan 4');
        cmp.onSubmit();
        expect(vi.mocked(service.createAdministration).mock.lastCall![0].batchId).toBe('b1');
    });

    it('süresi geçmiş parti seçilemez (devre dışı)', () => {
        batches.getByProduct.mockReturnValue(of(batchInfo([batch('old', { isExpired: true, expiryStatus: 'expired' }), batch('b2')])));
        cmp.form.patchValue({ productId: 'pr2' });
        const old = cmp.batchOptions().find((o) => o.value === 'old');

        expect(old?.disabled).toBe(true);
        expect(old?.label).toContain('süresi geçmiş');
    });

    it('eksik stok onayı istenince uyarı görünür; "Eksik stokla kaydet" aynı requestId ile onaylı yineler (ADR-055 K6)', () => {
        service.createAdministration.mockReturnValueOnce(
            throwError(() => new StockShortageConfirmationError('Yetersiz bakiye: kullanılabilir 4. Ürünü uyguladıysanız yine de kaydedebilirsiniz.'))
        );
        cmp.form.patchValue({ productId: 'pr1', quantity: 6 });
        cmp.onSubmit();
        fixture.detectChanges();

        expect(cmp.submitError()).toBeNull();
        expect(document.body.querySelector('[data-testid="administration-shortage"]')?.textContent).toContain('kullanılabilir 4');
        expect(cmp.visible()).toBe(true);

        (document.body.querySelector('[data-testid="administration-accept-shortage"]') as HTMLButtonElement).click();
        const [first, second] = vi.mocked(service.createAdministration).mock.calls.map((c) => c[0]);

        expect(first.acceptStockShortage).toBe(false);
        expect(second.acceptStockShortage).toBe(true);
        expect(second.requestId).toBe(first.requestId);
        expect(cmp.visible()).toBe(false);
    });

    it('eksik stok uyarısı miktar değişince kalkar', () => {
        service.createAdministration.mockReturnValueOnce(throwError(() => new StockShortageConfirmationError('Yetersiz bakiye: kullanılabilir 4.')));
        cmp.form.patchValue({ productId: 'pr1', quantity: 6 });
        cmp.onSubmit();
        expect(cmp.shortageMessage()).toContain('kullanılabilir 4');
        cmp.form.controls.quantity.setValue(3);
        expect(cmp.shortageMessage()).toBeNull();
    });

    it('parti okunamazsa (yetki vb.) uygulama otomatik FEFO ile kaydedilebilir', () => {
        batches.getByProduct.mockReturnValue(throwError(() => new Error('Parti bilgileri yüklenemedi.')));
        cmp.form.patchValue({ productId: 'pr1', quantity: 1 });
        fixture.detectChanges();
        expect(cmp.batchesError()).toBe('Parti bilgileri yüklenemedi.');
        cmp.onSubmit();
        expect(vi.mocked(service.createAdministration).mock.lastCall![0].batchId).toBeNull();
    });

    it('ürün değişince seçili parti sıfırlanır', () => {
        cmp.form.patchValue({ productId: 'pr1' });
        cmp.form.controls.batchId.setValue('b1');
        cmp.form.controls.productId.setValue('pr9');
        expect(cmp.form.controls.batchId.value).toBe('');
    });

    it('çağrı sürerken ikinci gönderim yoksayılır', () => {
        service.createAdministration.mockReturnValue(new Subject<AdministrationCreateResultVm>());
        cmp.form.patchValue({ productId: 'pr1', quantity: 1 });
        cmp.onSubmit();
        cmp.onSubmit();
        expect(service.createAdministration).toHaveBeenCalledTimes(1);
        expect(cmp.submitting()).toBe(true);
    });

    describe('"Tekrar uygula" ön dolumu (RECORD-004)', () => {
        const reopen = (prefill: unknown) => {
            cmp.visible.set(false);
            fixture.detectChanges();
            fixture.componentRef.setInput('prefill', prefill);
            cmp.visible.set(true);
            fixture.detectChanges();
        };

        it('ürün, miktar, yol ve bölge dolar; parti, zaman ve not boş gelir; kayıt bu bağlama yeni istekle gider', () => {
            reopen({ productId: 'pr1', productName: 'Serum', quantity: 0.5, route: 'Intravenous', site: 'Sol ön bacak' });

            expect(cmp.form.getRawValue()).toEqual(expect.objectContaining({ productId: 'pr1', quantity: 0.5, route: 'Intravenous', site: 'Sol ön bacak', batchId: '', administeredAtLocal: '', notes: '' }));
            expect(document.body.querySelector('[data-testid="administration-repeat-note"]')?.textContent).toContain('parti yeniden seçilir');
            cmp.onSubmit();
            expect(service.createAdministration).toHaveBeenCalledWith(expect.objectContaining({ petId: 'p1', examinationId: 'e1', productId: 'pr1', quantity: 0.5, batchId: null }));
        });

        it('ürün artık seçilemiyorsa ürün boşalır ve uyarı görünür', () => {
            reopen({ productId: 'gone', productName: 'Eski serum', quantity: 1, route: null, site: '' });

            expect(cmp.form.controls.productId.value).toBe('');
            expect(cmp.prefillUnavailable()).toBe(true);
            expect(document.body.querySelector('[data-testid="administration-repeat-note"]')?.textContent).toContain('Eski serum');
        });
    });
});