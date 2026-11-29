import type { ProductKindApi } from '@/app/entities/inventory/models/product-api.model';

/** Ürün kategorisi listesi GET parametreleri. */
export interface ProductCategoriesListQuery {
    page?: number;
    pageSize?: number;
    search?: string;
    isActive?: boolean;
}

/** Ürün listesi GET parametreleri (istemci tarafı). */
export interface ProductsListQuery {
    page?: number;
    pageSize?: number;
    search?: string;
    /** Backend ile uyumlu; bu MVP’de UI göndermez. */
    productCategoryId?: string;
    /** Tanımlı değil → tümü; true/false → filtre. */
    isActive?: boolean;
    /** Tam eşleşme (TIER-006, `MOBILE_BARCODE_API_CONTRACT.md`); barkod kiracıda tektir. */
    barcode?: string;
    /** İstemcide uygulanır (sunucuda `kind` süzgeci yok): hizmetler (`Service`) sonuçtan çıkarılır. Stok, uygulama, reçete ve satış seçicileri için. */
    stockTrackedOnly?: boolean;
    /** Sunucuda türe göre süzer (ör. `Service`: hizmet seçicileri, ADR-055). */
    kind?: ProductKindApi;
}
