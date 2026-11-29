import { HttpParams } from '@angular/common/http';
import type {
    CreateProductRequest,
    ProductCategoryDto,
    ProductDto,
    ProductDtoPagedResult,
    UpdateProductRequest
} from '@/app/entities/inventory/models/product-api.model';
import type { ProductCategoriesListQuery, ProductsListQuery } from '@/app/entities/inventory/models/product-query.model';
import type { ProductUpsertFormValue } from '@/app/entities/inventory/models/product-upsert-form.model';
import type { ChargeCatalogItemVm, ProductDetailVm, ProductListItemVm } from '@/app/entities/inventory/models/product-vm.model';
import {
    productControlledClassFromApi,
    productControlledClassLabel,
    productKindFromApi,
    productKindLabel,
    productRequiresLotAndExpiry
} from '@/app/entities/inventory/utils/product-classification.utils';
import { chargeVatRateLabel } from '@/app/entities/charge/utils/charge-tax.utils';
import type { SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatMoney } from '@/app/shared/utils/money.utils';

const EM = '—';

function str(v: string | null | undefined): string {
    return v?.trim() ? v.trim() : EM;
}

function num(v: number | string | null | undefined): number | null {
    if (v == null || Number.isNaN(Number(v))) {
        return null;
    }

    return Number(v);
}

function productActiveSeverity(isActive: boolean): StatusTagSeverity {
    return isActive ? 'success' : 'secondary';
}

function productActiveLabel(isActive: boolean): string {
    return isActive ? 'Aktif' : 'Pasif';
}

export function currencyCode(dto: ProductDto): string {
    const c = dto.currency?.trim();

    return c || 'TRY';
}

function optionalTrimmedOrNull(v: string | null | undefined): string | null {
    const t = v?.trim() ?? '';

    return t ? t : null;
}

/** Boş veya yalnızca boşluk → null (SKU / barkod / açıklama / kategori). */
export function mapProductUpsertFormValueToCreateRequest(value: ProductUpsertFormValue): CreateProductRequest {
    const unitPrice = value.unitPrice;

    if (unitPrice == null || Number.isNaN(unitPrice)) {
        throw new Error('PRODUCT_UPSERT_UNIT_PRICE_REQUIRED');
    }

    const currency = (value.currency?.trim() || 'TRY').trim();
    const service = value.kind === 'Service';

    return {
        productCategoryId: optionalTrimmedOrNull(value.productCategoryId),
        name: value.name.trim(),
        sku: optionalTrimmedOrNull(value.sku),
        barcode: optionalTrimmedOrNull(value.barcode),
        description: optionalTrimmedOrNull(value.description),
        unit: value.unit.trim(),
        unitPrice,
        currency,
        kind: value.kind,
        controlledClass: service ? 'None' : value.controlledClass,
        pharmacologicalForm: service ? null : optionalTrimmedOrNull(value.pharmacologicalForm),
        presentationForm: service ? null : optionalTrimmedOrNull(value.presentationForm),
        packaging: service ? null : optionalTrimmedOrNull(value.packaging),
        manufacturer: service ? null : optionalTrimmedOrNull(value.manufacturer),
        vatRate: value.vatRate ?? null,
        purchasePrice: value.purchasePrice ?? null
    };
}

/**
 * Sözleşme §2: PUT'ta `null` dokunmaz; boşaltılan metin alanı `""` ile temizlenir.
 * §2.1: boş KDV oranı / alış fiyatı `clear…: true` ile temizlenir (değer `null` kalır).
 */
export function mapProductUpsertFormValueToUpdateRequest(value: ProductUpsertFormValue): UpdateProductRequest {
    const service = value.kind === 'Service';
    const create = mapProductUpsertFormValueToCreateRequest(value);

    return {
        ...create,
        pharmacologicalForm: service ? '' : value.pharmacologicalForm.trim(),
        presentationForm: service ? '' : value.presentationForm.trim(),
        packaging: service ? '' : value.packaging.trim(),
        manufacturer: service ? '' : value.manufacturer.trim(),
        clearVatRate: create.vatRate == null,
        clearPurchasePrice: create.purchasePrice == null
    };
}

export function mapProductDtoToUpsertFormValue(dto: ProductDto): ProductUpsertFormValue {
    const price = num(dto.unitPrice);

    return {
        name: dto.name?.trim() ?? '',
        productCategoryId: dto.productCategoryId?.trim() ?? '',
        sku: dto.sku?.trim() ?? '',
        barcode: dto.barcode?.trim() ?? '',
        unit: dto.unit?.trim() ?? '',
        unitPrice: price,
        currency: currencyCode(dto),
        description: dto.description?.trim() ?? '',
        kind: productKindFromApi(dto.kind),
        controlledClass: productControlledClassFromApi(dto.controlledClass),
        pharmacologicalForm: dto.pharmacologicalForm?.trim() ?? '',
        presentationForm: dto.presentationForm?.trim() ?? '',
        packaging: dto.packaging?.trim() ?? '',
        manufacturer: dto.manufacturer?.trim() ?? '',
        vatRate: num(dto.vatRate),
        purchasePrice: num(dto.purchasePrice)
    };
}

export function mapProductCategoryDtoToSelectOption(dto: ProductCategoryDto): SelectOption {
    const label = dto.name?.trim() ? dto.name.trim() : '—';

    return { label, value: dto.id };
}

export function productCategoriesQueryToHttpParams(query: ProductCategoriesListQuery): HttpParams {
    let p = new HttpParams();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    p = p.set('Page', String(page));
    p = p.set('PageSize', String(pageSize));

    if (query.search?.trim()) {
        p = p.set('Search', query.search.trim());
    }

    if (query.isActive === true) {
        p = p.set('IsActive', 'true');
    } else if (query.isActive === false) {
        p = p.set('IsActive', 'false');
    }

    return p;
}

export function mapProductDtoToListVm(dto: ProductDto): ProductListItemVm {
    const isActive = dto.isActive === true;
    const currency = currencyCode(dto);
    const unitPrice = num(dto.unitPrice);

    return {
        id: dto.id,
        name: str(dto.name),
        kind: productKindFromApi(dto.kind),
        sku: str(dto.sku),
        barcode: str(dto.barcode),
        requiresLotAndExpiry: productRequiresLotAndExpiry(productKindFromApi(dto.kind), productControlledClassFromApi(dto.controlledClass)),
        categoryName: str(dto.productCategoryName),
        unit: str(dto.unit),
        unitPriceText: formatMoney(unitPrice, currency),
        currency,
        isActive,
        statusLabel: productActiveLabel(isActive),
        statusSeverity: productActiveSeverity(isActive)
    };
}

export function mapProductDtoToChargeCatalogItem(dto: ProductDto): ChargeCatalogItemVm {
    const unitPrice = num(dto.unitPrice);

    return {
        id: dto.id,
        name: dto.name?.trim() ?? '',
        kind: productKindFromApi(dto.kind),
        unitPrice,
        unitPriceText: formatMoney(unitPrice, currencyCode(dto)),
        vatRate: num(dto.vatRate)
    };
}

export function mapProductDtoToDetailVm(dto: ProductDto): ProductDetailVm {
    const isActive = dto.isActive === true;
    const currency = currencyCode(dto);
    const unitPrice = num(dto.unitPrice);
    const desc = dto.description?.trim() ?? '';
    const kind = productKindFromApi(dto.kind);
    const controlledClass = productControlledClassFromApi(dto.controlledClass);

    return {
        id: dto.id,
        name: str(dto.name),
        sku: str(dto.sku),
        barcode: str(dto.barcode),
        description: desc || EM,
        kind,
        kindLabel: productKindLabel(kind),
        controlledClass,
        controlledClassLabel: productControlledClassLabel(controlledClass),
        requiresLotAndExpiry: productRequiresLotAndExpiry(kind, controlledClass),
        pharmacologicalForm: str(dto.pharmacologicalForm),
        presentationForm: str(dto.presentationForm),
        packaging: str(dto.packaging),
        manufacturer: str(dto.manufacturer),
        categoryName: str(dto.productCategoryName),
        unit: str(dto.unit),
        unitPriceText: formatMoney(unitPrice, currency),
        currency,
        vatRateLabel: chargeVatRateLabel(num(dto.vatRate)),
        purchasePriceText: formatMoney(num(dto.purchasePrice), 'TRY'),
        isActive,
        statusLabel: productActiveLabel(isActive),
        statusSeverity: productActiveSeverity(isActive),
        licensedProductId: dto.licensedProductId?.trim() || null
    };
}

export function mapPagedProductsToVm(raw: ProductDtoPagedResult): {
    items: ProductListItemVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
} {
    const items = (raw.items ?? []).map((row) => mapProductDtoToListVm(row));

    return {
        items,
        page: raw.page,
        pageSize: raw.pageSize,
        totalItems: raw.totalItems,
        totalPages: raw.totalPages
    };
}

export function productsQueryToHttpParams(query: ProductsListQuery, opts?: { omitPaging?: boolean }): HttpParams {
    let p = new HttpParams();

    if (!opts?.omitPaging) {
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 10;

        p = p.set('Page', String(page));
        p = p.set('PageSize', String(pageSize));
    }

    if (query.search?.trim()) {
        p = p.set('Search', query.search.trim());
    }

    if (query.productCategoryId?.trim()) {
        p = p.set('ProductCategoryId', query.productCategoryId.trim());
    }

    if (query.isActive === true) {
        p = p.set('IsActive', 'true');
    } else if (query.isActive === false) {
        p = p.set('IsActive', 'false');
    }

    if (query.barcode?.trim()) {
        p = p.set('Barcode', query.barcode.trim());
    }

    if (query.kind) {
        p = p.set('Kind', query.kind);
    }

    return p;
}
