import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { type QuickProductCreated, QuickProductDialogComponent } from './quick-product-dialog.component';

describe('QuickProductDialogComponent (O1)', () => {
    let fixture: ComponentFixture<QuickProductDialogComponent>;
    let cmp: QuickProductDialogComponent;
    const createFromFormValue = vi.fn();
    const createWithStock = vi.fn();

    beforeEach(() => {
        createFromFormValue.mockReset();
        createWithStock.mockReset();
        TestBed.configureTestingModule({
            imports: [QuickProductDialogComponent],
            providers: [
                { provide: ProductService, useValue: { createFromFormValue, createWithStock } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        fixture = TestBed.createComponent(QuickProductDialogComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('initialName', ' Kuduz aşısı ');
        fixture.componentRef.setInput('kinds', ['Vaccine']);
        fixture.detectChanges();
        cmp.onShow();
    });

    it('seçicide yazılan adı ve ilk türü taşır; dolu sayılır', () => {
        expect(cmp.form.controls.name.value).toBe('Kuduz aşısı');
        expect(cmp.form.controls.kind.value).toBe('Vaccine');
        expect(cmp.form.controls.unit.value).toBe('Adet');
        expect(cmp.form.dirty).toBe(true);
    });

    it('fiyat boşsa kaydetmez ve eksik alanı söyler', () => {
        cmp.onSubmit();
        cmp.form.markAllAsTouched();

        expect(createFromFormValue).not.toHaveBeenCalled();
        expect(cmp.message('unitPrice')).toContain('Satış fiyatını');
    });

    it('kayıtta ürünü oluşturur, sonucu yayar ve kapanır', () => {
        const created: QuickProductCreated[] = [];

        createFromFormValue.mockReturnValue(of('p9'));
        cmp.productCreated.subscribe((p) => created.push(p));
        cmp.visible.set(true);
        cmp.form.controls.unitPrice.setValue(150);
        cmp.onSubmit();

        expect(createFromFormValue).toHaveBeenCalledWith(expect.objectContaining({ name: 'Kuduz aşısı', kind: 'Vaccine', unit: 'Adet', unitPrice: 150, currency: 'TRY' }));
        expect(created).toEqual([{ id: 'p9', name: 'Kuduz aşısı', kind: 'Vaccine', unit: 'Adet', unitPrice: 150 }]);
        expect(cmp.visible()).toBe(false);
        expect(cmp.form.dirty).toBe(false);
    });

    it('sunucu hatasında diyalog açık kalır ve mesaj gösterir', () => {
        createFromFormValue.mockReturnValue(throwError(() => new Error('Ürün oluşturulamadı.')));
        cmp.visible.set(true);
        cmp.form.controls.unitPrice.setValue(0);
        cmp.onSubmit();

        expect(cmp.submitError()).toBe('Ürün oluşturulamadı.');
        expect(cmp.visible()).toBe(true);
    });

    describe('stokla ekleme (hızlı satış)', () => {
        beforeEach(() => {
            fixture.componentRef.setInput('initialName', '');
            fixture.componentRef.setInput('initialBarcode', ' 12345 ');
            fixture.componentRef.setInput('kinds', ['Other', 'Medicine']);
            fixture.componentRef.setInput('stockClinicId', 'c1');
            fixture.detectChanges();
            cmp.onShow();
        });

        it('barkodu taşır, eldeki adedi zorunlu sorar', () => {
            expect(cmp.form.controls.barcode.value).toBe('12345');
            expect(cmp.form.controls.name.value).toBe('');
            expect(cmp.form.dirty).toBe(true);

            cmp.form.controls.name.setValue('Kedi maması');
            cmp.form.controls.unitPrice.setValue(150);
            cmp.onSubmit();
            cmp.form.markAllAsTouched();

            expect(createWithStock).not.toHaveBeenCalled();
            expect(cmp.message('quantity')).toBe('Elinizdeki adedi yazın.');

            cmp.form.controls.quantity.setValue(0);
            expect(cmp.message('quantity')).toContain('büyük olmalı');
        });

        it('ürünü stoğuyla tek istekte oluşturur ve barkod ile adedi yayar', () => {
            const created: QuickProductCreated[] = [];

            createWithStock.mockReturnValue(of({ id: 'p9' }));
            cmp.productCreated.subscribe((p) => created.push(p));
            cmp.visible.set(true);
            cmp.form.patchValue({ name: ' Kedi maması ', unitPrice: 150, quantity: 7 });
            cmp.onSubmit();

            expect(createFromFormValue).not.toHaveBeenCalled();
            expect(createWithStock).toHaveBeenCalledWith(
                expect.objectContaining({ clinicId: 'c1', name: 'Kedi maması', barcode: '12345', unit: 'Adet', unitPrice: 150, currency: 'TRY', quantity: 7, kind: 'Other' })
            );
            expect(created).toEqual([{ id: 'p9', name: 'Kedi maması', kind: 'Other', unit: 'Adet', unitPrice: 150, barcode: '12345', stockQuantity: 7 }]);
            expect(cmp.visible()).toBe(false);
        });

        it('hata sonrası yeniden gönderim aynı requestId ile gider (ikinci ürün açılmaz); yeni açılış yeni kimlik alır', () => {
            createWithStock.mockReturnValueOnce(throwError(() => new Error('Bağlantı kesildi.'))).mockReturnValueOnce(of({ id: 'p9' }));
            cmp.visible.set(true);
            cmp.form.patchValue({ name: 'Kedi maması', unitPrice: 150, quantity: 2 });
            cmp.onSubmit();
            expect(cmp.submitError()).toBe('Bağlantı kesildi.');
            cmp.onSubmit();

            const [first, second] = createWithStock.mock.calls.map((c) => c[0].requestId);

            expect(first).toBeTruthy();
            expect(second).toBe(first);

            cmp.onShow();
            cmp.form.patchValue({ name: 'Başka', unitPrice: 1, quantity: 1 });
            createWithStock.mockReturnValueOnce(of({ id: 'p10' }));
            cmp.onSubmit();
            expect(createWithStock.mock.calls[2][0].requestId).not.toBe(first);
        });

        it('barkod boşsa null gönderir', () => {
            createWithStock.mockReturnValue(of({ id: 'p9' }));
            cmp.form.patchValue({ name: 'Tasma', barcode: '  ', unitPrice: 80, quantity: 3 });
            cmp.onSubmit();

            expect(createWithStock).toHaveBeenCalledWith(expect.objectContaining({ barcode: null }));
        });
    });
});
