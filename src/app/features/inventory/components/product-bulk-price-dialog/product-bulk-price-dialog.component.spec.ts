import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { BulkPricePreviewDto, BulkPricePreviewItemDto } from '@/app/entities/inventory/models/product-bulk-price.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { ProductCategoryService } from '@/app/features/inventory/services/product-category.service';
import { ProductBulkPriceDialogComponent } from './product-bulk-price-dialog.component';

const row = (id: string, current: number, next: number | null): BulkPricePreviewItemDto => ({
    productId: id,
    name: `Ürün ${id}`,
    productCategoryName: null,
    kind: 'Other',
    isActive: true,
    unit: 'Adet',
    currency: 'TRY',
    currentUnitPrice: current,
    newUnitPrice: next
});

const previewOf = (...items: BulkPricePreviewItemDto[]): BulkPricePreviewDto => ({
    totalCount: items.length,
    applicableCount: items.filter((x) => x.newUnitPrice !== null).length,
    items
});

describe('ProductBulkPriceDialogComponent (P4-9)', () => {
    const previewBulkPrice = vi.fn();
    const applyBulkPrice = vi.fn();

    const open = () => {
        TestBed.configureTestingModule({
            imports: [ProductBulkPriceDialogComponent],
            providers: [
                { provide: ProductService, useValue: { previewBulkPrice, applyBulkPrice } },
                { provide: ProductCategoryService, useValue: { list: () => of({ items: [] }) } }
            ]
        });
        const fixture = TestBed.createComponent(ProductBulkPriceDialogComponent);
        const c = fixture.componentInstance;

        c.open();

        return c;
    };

    beforeEach(() => {
        previewBulkPrice.mockReset();
        applyBulkPrice.mockReset();
    });

    it('önizleme filtre ve kuralı gönderir; uygulanabilir satırlar varsayılan seçilidir', () => {
        previewBulkPrice.mockReturnValue(of(previewOf(row('a', 100, 110), row('b', 20, null))));
        const c = open();

        c.categoryIds.set(['k1']);
        c.kind.set('Service');
        c.value.set(10);
        c.runPreview();

        expect(previewBulkPrice).toHaveBeenCalledWith({
            operation: 'PercentIncrease',
            value: 10,
            rounding: 'None',
            productCategoryIds: ['k1'],
            kind: 'Service',
            isActive: true,
            search: undefined
        });
        expect(c.selectedCount()).toBe(1);
        expect(c.allSelected()).toBe(true);
    });

    it('işareti kaldırılan satır gönderilmez; eski fiyat beklenen fiyat olarak gider', () => {
        previewBulkPrice.mockReturnValue(of(previewOf(row('a', 100, 110), row('b', 50, 55))));
        applyBulkPrice.mockReturnValue(of({ updatedCount: 1 }));
        const c = open();
        const applied: number[] = [];

        c.applied.subscribe((n) => applied.push(n));
        c.value.set(10);
        c.runPreview();
        c.toggle('b', false);
        c.apply();

        expect(applyBulkPrice).toHaveBeenCalledWith({ operation: 'PercentIncrease', value: 10, rounding: 'None', items: [{ productId: 'a', expectedUnitPrice: 100 }] });
        expect(applied).toEqual([1]);
        expect(c.visible()).toBe(false);
    });

    it('kural ya da filtre değişince önizleme düşer', () => {
        previewBulkPrice.mockReturnValue(of(previewOf(row('a', 100, 110))));
        const c = open();

        c.value.set(10);
        c.runPreview();
        c.rounding.set('Five');
        c.invalidate();

        expect(c.preview()).toBeNull();
        expect(c.selectedCount()).toBe(0);
    });

    it('değer yoksa ya da yüzde azalış 100ü aşarsa sunucuya gitmez', () => {
        const c = open();

        c.runPreview();
        expect(c.error()).toBe('Oranı girin.');

        c.operation.set('PercentDecrease');
        c.value.set(120);
        c.runPreview();

        expect(c.ruleError()).toBe('Yüzde azalış en çok 100 olabilir.');
        expect(previewBulkPrice).not.toHaveBeenCalled();
    });

    it('uygulama hatasında pencere açık kalır ve mesaj gösterilir', () => {
        previewBulkPrice.mockReturnValue(of(previewOf(row('a', 100, 110))));
        applyBulkPrice.mockReturnValue(throwError(() => new Error('Bazı ürünlerin fiyatı önizlemeden sonra değişti.')));
        const c = open();

        c.value.set(10);
        c.runPreview();
        c.apply();

        expect(c.visible()).toBe(true);
        expect(c.error()).toBe('Bazı ürünlerin fiyatı önizlemeden sonra değişti.');
    });
});
