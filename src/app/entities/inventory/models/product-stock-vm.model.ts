import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';

export interface ProductStockVm {
    id: string;
    /** Global stok listesinden gelir; tek ürün stoklarında DTO dolu olabilir. */
    productId: string;
    productName: string;
    productSkuText: string;
    productCategoryName: string;
    clinicId: string;
    clinicName: string;
    quantityOnHand: number;
    quantityText: string;
    /** Kullanılabilir = süresi geçmemiş; düşük stok yalnız buna bakar. */
    availableQuantity: number;
    availableText: string;
    expiredQuantity: number;
    expiredText: string;
    hasExpired: boolean;
    minimumStockLevel: number;
    minimumStockLevelText: string;
    isBelowMinimum: boolean;
    /** Eksik stokla uygulama kaydedildi; stok sayımı bekliyor (ADR-056 K6). Durum etiketinde önceliklidir. */
    countRequired: boolean;
    statusLabel: string;
    statusSeverity: StatusTagSeverity;
    updatedAtText: string;
}
