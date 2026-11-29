/**
 * Backend — ürün stoku (GET /products/{id}/stocks, PUT /product-stocks/{id}/minimum-stock-level).
 */

export interface ProductStockDto {
    id: string;
    productId?: string | null;
    productName?: string | null;
    productSku?: string | null;
    productCategoryId?: string | null;
    productCategoryName?: string | null;
    clinicId?: string | null;
    clinicName?: string | null;
    /** Toplam eldeki (süresi geçmiş dahil). */
    quantityOnHand?: number | string | null;
    /** Süresi geçmemiş partiler + partisiz bakiye; düşük stok buna göre hesaplanır. */
    availableQuantity?: number | string | null;
    expiredQuantity?: number | string | null;
    minimumStockLevel?: number | string | null;
    isBelowMinimum?: boolean | null;
    /** Onaylı stoktan fazla uygulamadan sonra sayım bekliyor (ADR-056 K6); `quantityOnHand` eksi olabilir. */
    countRequired?: boolean | null;
    countRequiredSinceUtc?: string | null;
    updatedAtUtc?: string | null;
}

export interface UpdateProductStockMinimumStockLevelRequest {
    minimumStockLevel: number;
}

/** GET `/api/v1/product-stocks` — sayfalı liste sorgusu (backend ile uyumlu). */
export interface ProductStocksListQuery {
    page?: number;
    pageSize?: number;
    search?: string;
    clinicId?: string;
    productId?: string;
    productCategoryId?: string;
    isBelowMinimum?: boolean;
    /** Yalnız "sayım gerekli" satırlar (ADR-056 K6). */
    countRequired?: boolean;
}

export interface ProductStockDtoPagedResult {
    items?: ProductStockDto[] | null;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}
