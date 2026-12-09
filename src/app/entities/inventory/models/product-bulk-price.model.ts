import type { ProductKindApi } from '@/app/entities/inventory/models/product-api.model';

/** Toplu fiyat (PRODUCT_BULK_PRICE_API_CONTRACT.md §2). */
export type BulkPriceOperationApi = 'PercentIncrease' | 'PercentDecrease' | 'AmountIncrease' | 'AmountDecrease';
export type PriceRoundingApi = 'None' | 'One' | 'Five' | 'Ten';

export interface BulkPriceRuleRequest {
    operation: BulkPriceOperationApi;
    value: number;
    rounding: PriceRoundingApi;
}

/** §3: filtrelerin hepsi isteğe bağlı; hiçbiri yoksa tüm ürünler. */
export interface BulkPricePreviewRequest extends BulkPriceRuleRequest {
    productCategoryIds?: string[];
    kind?: ProductKindApi;
    isActive?: boolean;
    search?: string;
}

export interface BulkPricePreviewItemDto {
    productId: string;
    name: string;
    productCategoryName: string | null;
    kind: ProductKindApi;
    isActive: boolean;
    unit: string;
    currency: string;
    currentUnitPrice: number;
    /** `null`: sonuç sıfırın altına düşer, satır seçilemez. */
    newUnitPrice: number | null;
}

export interface BulkPricePreviewDto {
    totalCount: number;
    applicableCount: number;
    items: BulkPricePreviewItemDto[];
}

/** §4: `expectedUnitPrice` önizlemedeki eski fiyattır; tutmazsa sunucu hiçbir ürünü değiştirmez (409). */
export interface BulkPriceApplyRequest extends BulkPriceRuleRequest {
    items: { productId: string; expectedUnitPrice: number }[];
}

export interface BulkPriceApplyResultDto {
    updatedCount: number;
}
