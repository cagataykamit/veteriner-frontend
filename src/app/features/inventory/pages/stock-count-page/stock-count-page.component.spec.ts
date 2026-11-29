import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ConfirmationService, type Confirmation } from 'primeng/api';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { mapStockCountDtoToVm } from '@/app/features/inventory/data/stock-count.mapper';
import type { StockCountDto } from '@/app/features/inventory/models/stock-count.model';
import { StockCountPageComponent } from '@/app/features/inventory/pages/stock-count-page/stock-count-page.component';
import { StockCountService } from '@/app/features/inventory/services/stock-count.service';

const dto = (over: Partial<StockCountDto['summary']> = {}, rowVersion = 'v1'): StockCountDto => ({
    summary: { id: 'sc1', clinicId: 'c1', status: 'Draft', lineCount: 2, countedLineCount: 0, differenceLineCount: 0, createdAtUtc: '2026-11-29T08:00:00Z', ...over },
    rowVersion,
    lines: [
        { id: 'l1', productId: 'p1', productName: 'Serum', productSku: 'SRM', unit: 'şişe', requiresLotAndExpiry: false, batchId: 'b1', lotNumber: 'LOT-1', expiryDate: '2027-01-31', isUnbatched: false, isFoundBatch: false, expectedQuantity: 5, countedQuantity: null, countRequired: true },
        { id: 'l2', productId: 'p2', productName: 'Pamuk', productSku: null, unit: 'paket', requiresLotAndExpiry: false, isUnbatched: true, isFoundBatch: false, expectedQuantity: 10, countedQuantity: null, countRequired: false }
    ]
});

describe('StockCountPageComponent (ADR-056 K7)', () => {
    let fixture: ComponentFixture<StockCountPageComponent>;
    let cmp: StockCountPageComponent;
    let service: { get: ReturnType<typeof vi.fn>; record: ReturnType<typeof vi.fn>; complete: ReturnType<typeof vi.fn>; addFoundBatch: ReturnType<typeof vi.fn>; removeFoundBatch: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };

    beforeEach(() => {
        service = {
            get: vi.fn().mockReturnValue(of(mapStockCountDtoToVm(dto()))),
            record: vi.fn().mockImplementation((_id: string, _rv: string, lines: { lineId: string; countedQuantity: number | null }[]) => {
                const next = dto({}, 'v2');

                next.lines = next.lines.map((l) => ({ ...l, countedQuantity: lines.find((x) => x.lineId === l.id)?.countedQuantity ?? l.countedQuantity }));

                return of(mapStockCountDtoToVm(next));
            }),
            complete: vi.fn().mockReturnValue(of(mapStockCountDtoToVm(dto({ status: 'Completed', completedAtUtc: '2026-11-29T09:00:00Z' }, 'v3')))),
            addFoundBatch: vi.fn(),
            removeFoundBatch: vi.fn(),
            cancel: vi.fn()
        };

        TestBed.configureTestingModule({
            imports: [StockCountPageComponent],
            providers: [
                provideRouter([]),
                { provide: StockCountService, useValue: service },
                { provide: AuthService, useValue: { getClinicId: () => 'c1', hasOperationClaim: () => true } },
                { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'sc1' }), queryParamMap: convertToParamMap({}) } } }
            ]
        });
        fixture = TestBed.createComponent(StockCountPageComponent);
        cmp = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('sayılan girilince fark hesaplanır ve sayfa kaydedilmemiş olur', () => {
        const [l1] = cmp.count()!.lines;

        cmp.setCounted(l1, '3,5');

        expect(cmp.countedValue(l1)).toBe(3.5);
        expect(cmp.differenceText(l1)).toBe('-1,5 şişe');
        expect(cmp.hasUnsavedChanges()).toBe(true);
        expect(cmp.differenceCount()).toBe(1);

        cmp.setCounted(l1, '');
        // Sunucudaki değere dönünce kirli değil.
        expect(cmp.hasUnsavedChanges()).toBe(false);
    });

    it('geçersiz miktar kaydı engeller', () => {
        cmp.setCounted(cmp.count()!.lines[0], '-2');

        expect(cmp.invalidCount()).toBe(1);
    });

    it('Kaydet yalnız değişen satırları sürümle gönderir', () => {
        const [l1] = cmp.count()!.lines;

        cmp.setCounted(l1, '4');
        cmp.save();

        expect(service.record).toHaveBeenCalledWith('sc1', 'v1', [{ lineId: 'l1', countedQuantity: 4 }]);
        expect(cmp.hasUnsavedChanges()).toBe(false);
        expect(cmp.count()!.rowVersion).toBe('v2');
    });

    it('tamamlama onay ister; onayda önce kaydeder, sonra güncel sürümle tamamlar', () => {
        const confirmation = fixture.debugElement.injector.get(ConfirmationService);
        let asked: Confirmation | undefined;

        vi.spyOn(confirmation, 'confirm').mockImplementation((c: Confirmation) => {
            asked = c;

            return confirmation;
        });

        cmp.setCounted(cmp.count()!.lines[0], '5');
        cmp.confirmComplete();

        expect(asked?.message).toContain('Fark yok');
        expect(asked?.message).toContain('Sayılmayan 1 satır değişmez');

        asked!.accept!();

        expect(service.record).toHaveBeenCalledTimes(1);
        expect(service.complete).toHaveBeenCalledWith('sc1', 'v2', expect.any(String));
        expect(cmp.count()!.isDraft).toBe(false);
    });

    it('arama Türkçe ve aksan duyarsızdır', () => {
        cmp.search.set('PAMUK');
        expect(cmp.visibleLines().map((l) => l.id)).toEqual(['l2']);
        cmp.search.set('lot-1');
        expect(cmp.visibleLines().map((l) => l.id)).toEqual(['l1']);
    });
});
