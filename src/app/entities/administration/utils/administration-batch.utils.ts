import type { ProductStockBatchesVm, StockBatchVm } from '@/app/entities/inventory/models/stock-batch-vm.model';

/**
 * Uygulama partisi "otomatik" bırakıldığında sunucunun FEFO seçimini önceden gösterir (`BATCH_STOCK_API_CONTRACT.md` §1, §6, §11):
 * SKT'si en yakın, süresi geçmemiş, **tek başına yeterli** parti; yoksa yeterli partisiz bakiye. Karar sunucudadır, bu yalnız öneridir.
 * `batches` backend'den FEFO sıralı gelir.
 */
export type AdministrationBatchSuggestion =
    | { kind: 'batch'; batch: StockBatchVm }
    | { kind: 'unbatched' }
    /** Kullanılabilir toplam yeter ama tek parti yetmez: kayıt partilere bölünür (eksik stok değildir). */
    | { kind: 'split' }
    /** Yeterli stok yalnız süresi geçmiş partilerde (kullanılabilir miktar yetmez). */
    | { kind: 'expiredOnly'; available: number }
    /** Kullanılabilir bakiye yetmez; lot takipli olmayan üründe onayla kaydedilebilir (ADR-056 K6). */
    | { kind: 'insufficient'; available: number };

export function suggestAdministrationBatch(info: ProductStockBatchesVm, quantity: number | null): AdministrationBatchSuggestion | null {
    const usable = info.batches.filter((b) => !b.isExpired);

    if (quantity == null || !(quantity > 0)) {
        return usable.length > 0 ? { kind: 'batch', batch: usable[0] } : null;
    }

    const enough = usable.find((b) => b.remainingQuantity >= quantity);

    if (enough) {
        return { kind: 'batch', batch: enough };
    }

    if (info.unbatchedQuantity >= quantity) {
        return { kind: 'unbatched' };
    }

    // Sunucuyla aynı ölçü: kullanılabilir = toplam − süresi geçmiş (eksi değil).
    const available = Math.max(0, info.quantityOnHand - info.expiredQuantity);

    if (available >= quantity) {
        return { kind: 'split' };
    }

    return info.batches.some((b) => b.isExpired && b.remainingQuantity >= quantity) ? { kind: 'expiredOnly', available } : { kind: 'insufficient', available };
}
