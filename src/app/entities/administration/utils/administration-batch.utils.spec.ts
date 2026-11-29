import { suggestAdministrationBatch } from '@/app/entities/administration/utils/administration-batch.utils';
import type { ProductStockBatchesVm, StockBatchVm } from '@/app/entities/inventory/models/stock-batch-vm.model';

const batch = (id: string, remaining: number, isExpired = false): StockBatchVm => ({
    id,
    lotNumber: id,
    expiryDate: '2027-01-01',
    expiryText: '01.01.2027',
    expiryStatus: isExpired ? 'expired' : 'ok',
    expiryBadgeLabel: '',
    expiryBadgeSeverity: 'secondary',
    isExpired,
    initialQuantity: remaining,
    remainingQuantity: remaining,
    remainingText: String(remaining),
    unit: 'şişe',
    supplierName: '—',
    invoiceText: '—',
    receivedText: '—'
});

const info = (batches: StockBatchVm[], unbatched = 0): ProductStockBatchesVm => ({
    productId: 'p',
    clinicId: 'c',
    unit: 'şişe',
    quantityOnHand: batches.reduce((sum, b) => sum + b.remainingQuantity, 0) + unbatched,
    quantityOnHandText: '0',
    availableText: '0',
    expiredQuantity: batches.filter((b) => b.isExpired).reduce((sum, b) => sum + b.remainingQuantity, 0),
    expiredText: '0',
    batchedQuantityText: '0',
    unbatchedQuantity: unbatched,
    unbatchedQuantityText: String(unbatched),
    batches
});

describe('suggestAdministrationBatch', () => {
    it('miktar yokken ilk (SKT en yakın) geçerli partiyi önerir', () => {
        const s = suggestAdministrationBatch(info([batch('old', 5, true), batch('a', 1), batch('b', 9)]), null);

        expect(s).toEqual({ kind: 'batch', batch: expect.objectContaining({ id: 'a' }) });
    });

    it('ilk yeterli ve süresi geçmemiş partiyi seçer (bölünmüş düşüm yok)', () => {
        const s = suggestAdministrationBatch(info([batch('a', 1), batch('b', 9)]), 4);

        expect(s).toEqual({ kind: 'batch', batch: expect.objectContaining({ id: 'b' }) });
    });

    it('yeterli parti yoksa yeterli partisiz bakiyeyi önerir', () => {
        expect(suggestAdministrationBatch(info([batch('a', 1)], 5), 4)).toEqual({ kind: 'unbatched' });
    });

    it('yeterli stok yalnız süresi geçmiş partideyse expiredOnly', () => {
        expect(suggestAdministrationBatch(info([batch('old', 9, true), batch('a', 1)]), 4)).toEqual({ kind: 'expiredOnly', available: 1 });
    });

    it('toplam yeter ama tek parti yetmezse split (eksik stok değil)', () => {
        expect(suggestAdministrationBatch(info([batch('a', 2), batch('b', 3)]), 4)).toEqual({ kind: 'split' });
        expect(suggestAdministrationBatch(info([batch('a', 2)], 2), 4)).toEqual({ kind: 'split' });
    });

    it('kullanılabilir toplam yetmezse insufficient ve kullanılabilir miktar; parti hiç yoksa ve miktar yoksa null', () => {
        expect(suggestAdministrationBatch(info([batch('a', 1), batch('b', 2)]), 4)).toEqual({ kind: 'insufficient', available: 3 });
        expect(suggestAdministrationBatch(info([], -2), 1)).toEqual({ kind: 'insufficient', available: 0 });
        expect(suggestAdministrationBatch(info([]), null)).toBeNull();
    });
});
