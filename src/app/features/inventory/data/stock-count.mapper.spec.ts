import { mapStockCountDtoToVm, stockCountDifferenceText } from '@/app/features/inventory/data/stock-count.mapper';
import type { StockCountDto } from '@/app/features/inventory/models/stock-count.model';

const dto: StockCountDto = {
    summary: {
        id: 'sc1',
        clinicId: 'c1',
        status: 'Draft',
        note: 'Ay sonu',
        lineCount: 3,
        countedLineCount: 1,
        differenceLineCount: 1,
        createdAtUtc: '2026-11-29T08:00:00Z',
        createdByName: 'Ayşe'
    },
    rowVersion: 'AAAA',
    lines: [
        { id: 'l1', productId: 'p1', productName: 'Serum', productSku: 'SRM', unit: 'şişe', requiresLotAndExpiry: false, batchId: 'b1', lotNumber: 'LOT-1', expiryDate: '2027-01-31', isUnbatched: false, isFoundBatch: false, expectedQuantity: 5, countedQuantity: 3, difference: -2, countRequired: true },
        { id: 'l2', productId: 'p1', productName: 'Serum', productSku: 'SRM', unit: 'şişe', requiresLotAndExpiry: false, isUnbatched: true, isFoundBatch: false, expectedQuantity: -7, countedQuantity: null, countRequired: true },
        { id: 'l3', productId: 'p2', productName: 'Kuduz aşısı', productSku: null, unit: 'doz', requiresLotAndExpiry: true, lotNumber: 'BUL-9', isUnbatched: false, isFoundBatch: true, expectedQuantity: 0, countedQuantity: 2, countRequired: false }
    ]
};

describe('stock-count.mapper (ADR-055 K7)', () => {
    it('satırları parti, partisiz ve bulunan parti olarak adlandırır; ürünleri tekilleştirir', () => {
        const vm = mapStockCountDtoToVm(dto);

        expect(vm.isDraft).toBe(true);
        expect(vm.summary.statusLabel).toBe('Sayılıyor');
        expect(vm.summary.progressText).toBe('1 / 3 satır sayıldı');
        expect(vm.summary.createdText).toContain('Ayşe');
        expect(vm.lines.map((l) => l.batchText)).toEqual(['Parti LOT-1 · SKT 31.01.2027', 'Partisiz bakiye', 'Bulunan parti BUL-9']);
        expect(vm.lines[1].expectedText).toBe('-7');
        expect(vm.products).toEqual([
            { value: 'p1', label: 'Serum (SRM)', requiresLotAndExpiry: false },
            { value: 'p2', label: 'Kuduz aşısı', requiresLotAndExpiry: true }
        ]);
    });

    it('fark işaretli gösterilir; sayılmamış satırda boş', () => {
        expect(stockCountDifferenceText(3, 5)).toBe('-2');
        expect(stockCountDifferenceText(0, -7)).toBe('+7');
        expect(stockCountDifferenceText(5, 5)).toBe('0');
        expect(stockCountDifferenceText(null, 5)).toBe('');
    });

    it('tamamlanan sayım kapanış bilgisini taşır', () => {
        const vm = mapStockCountDtoToVm({ ...dto, summary: { ...dto.summary, status: 'Completed', completedAtUtc: '2026-11-29T10:00:00Z', completedByName: 'Mehmet' } });

        expect(vm.isDraft).toBe(false);
        expect(vm.summary.statusLabel).toBe('Tamamlandı');
        expect(vm.summary.closedText).toContain('Mehmet');
    });
});
