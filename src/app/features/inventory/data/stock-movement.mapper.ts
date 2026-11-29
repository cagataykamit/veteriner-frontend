import { HttpParams } from '@angular/common/http';
import type {
    CreateStockMovementRequest,
    StockMovementDto,
    StockMovementDtoPagedResult,
    StockMovementTypeApiValue
} from '@/app/features/inventory/models/stock-movement-api.model';
import type {
    StockMovementFormMovementType,
    StockMovementUpsertFormValue
} from '@/app/features/inventory/models/stock-movement-form.model';
import type { StockMovementsListQuery } from '@/app/features/inventory/models/stock-movement-query.model';
import type { StockMovementVm } from '@/app/features/inventory/models/stock-movement-vm.model';
import { formatStockQuantityDisplay } from '@/app/entities/inventory/data/product-stock.mapper';
import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';
import {
    dateOnlyInputToIstanbulEndUtcIso,
    dateOnlyInputToIstanbulStartUtcIso,
    formatUtcIsoAsLocalDateTimeDisplay
} from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

const EM = '—';

export type MovementKind = 'Initial' | 'In' | 'Out' | 'Adjustment' | 'Reversal' | 'Unknown';

function str(v: string | null | undefined): string {
    return v?.trim() ? v.trim() : EM;
}

function num(v: number | string | null | undefined): number | null {
    if (v == null || v === '') {
        return null;
    }

    const n = Number(v);

    return Number.isFinite(n) && !Number.isNaN(n) ? n : null;
}

/** Backend enum string veya sayı → kanonik hareket tipi. */
export function normalizeMovementKind(raw: unknown): MovementKind {
    if (raw === null || raw === undefined) {
        return 'Unknown';
    }

    if (typeof raw === 'number') {
        if (raw === 0) {
            return 'Initial';
        }

        if (raw === 1) {
            return 'In';
        }

        if (raw === 2) {
            return 'Out';
        }

        if (raw === 3) {
            return 'Adjustment';
        }

        if (raw === 4) {
            return 'Reversal';
        }

        return 'Unknown';
    }

    const s = String(raw).trim();

    if (!s) {
        return 'Unknown';
    }

    const lower = s.toLowerCase();

    if (lower === 'initial' || s === '0') {
        return 'Initial';
    }

    if (lower === 'in' || s === '1') {
        return 'In';
    }

    if (lower === 'out' || s === '2') {
        return 'Out';
    }

    if (lower === 'adjustment' || s === '3') {
        return 'Adjustment';
    }

    if (lower === 'reversal' || s === '4') {
        return 'Reversal';
    }

    return 'Unknown';
}

export function movementKindToApiParam(kind: MovementKind): string | null {
    if (kind === 'Unknown') {
        return null;
    }

    return kind;
}

/** CREATE gövdesi — backend C# enum numeric (JsonStringEnumConverter yok). */
export function mapMovementTypeToApiValue(kind: StockMovementFormMovementType): StockMovementTypeApiValue {
    switch (kind) {
        case 'Initial':
            return 0;
        case 'In':
            return 1;
        case 'Out':
            return 2;
        case 'Adjustment':
            return 3;
    }
}

export function movementKindLabel(kind: MovementKind): string {
    switch (kind) {
        case 'Initial':
            return 'İlk stok';
        case 'In':
            return 'Stok girişi';
        case 'Out':
            return 'Stok çıkışı';
        case 'Adjustment':
            return 'Stok düzeltme';
        case 'Reversal':
            return 'Geri alma (iade)';
        default:
            return 'Bilinmiyor';
    }
}

export function movementKindSeverity(kind: MovementKind): StatusTagSeverity {
    switch (kind) {
        case 'Initial':
            return 'info';
        case 'In':
            return 'success';
        case 'Out':
            return 'warn';
        case 'Adjustment':
            return 'secondary';
        case 'Reversal':
            return 'info';
        default:
            return 'secondary';
    }
}

function referenceLine(type: string | null | undefined, id: string | null | undefined): string {
    const tt = type?.trim();
    const ii = id?.trim();

    if (tt && ii) {
        return `${tt} · ${ii}`;
    }

    if (tt) {
        return tt;
    }

    if (ii) {
        return ii;
    }

    return EM;
}

/** Eksik stokla kaydedilen çıkış nedende görünür: "sayım gerekli" izinin kaynağı (ADR-056 K6). */
function reasonWithShortage(reason: string, shortage: number | null): string {
    if (shortage == null || !(shortage > 0)) {
        return reason;
    }

    const note = `stokta olmayan ${formatStockQuantityDisplay(shortage)} kaydedildi (sayım gerekli)`;

    return reason === EM ? note : `${reason} · ${note}`;
}

export function mapStockMovementDtoToVm(dto: StockMovementDto): StockMovementVm {
    const kind = normalizeMovementKind(dto.movementType);
    const qty = num(dto.quantity);
    const unitCost = num(dto.unitCost);
    const productName = dto.productName?.trim() ?? '';
    const sku = dto.productSku?.trim() ?? '';
    const productDisplayName =
        productName && sku ? `${productName} (${sku})` : productName || sku || EM;

    return {
        id: dto.id,
        productId: dto.productId?.trim() ?? '',
        productName: productName || EM,
        productSku: sku || EM,
        productDisplayName,
        productCategoryName: str(dto.productCategoryName),
        clinicName: str(dto.clinicName),
        movementType: kind,
        movementTypeLabel: movementKindLabel(kind),
        movementTypeSeverity: movementKindSeverity(kind),
        quantity: qty ?? 0,
        quantityText: formatStockQuantityDisplay(qty),
        unitCostText: formatMoney(unitCost, 'TRY'),
        reason: reasonWithShortage(str(dto.reason), num(dto.shortageQuantity)),
        referenceText: referenceLine(dto.referenceType, dto.referenceId),
        occurredAtText: dto.occurredAtUtc?.trim() ? formatUtcIsoAsLocalDateTimeDisplay(dto.occurredAtUtc) : EM,
        createdAtText: dto.createdAtUtc?.trim() ? formatUtcIsoAsLocalDateTimeDisplay(dto.createdAtUtc) : EM,
        notes: str(dto.notes)
    };
}

export function mapPagedStockMovementsToVm(raw: StockMovementDtoPagedResult): {
    items: StockMovementVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
} {
    const items = (raw.items ?? []).map((row) => mapStockMovementDtoToVm(row));

    return {
        items,
        page: raw.page,
        pageSize: raw.pageSize,
        totalItems: raw.totalItems,
        totalPages: raw.totalPages
    };
}

export function stockMovementsListQueryToHttpParams(
    query: StockMovementsListQuery,
    opts?: { omitPaging?: boolean; omitSearch?: boolean }
): HttpParams {
    let p = new HttpParams();

    if (!opts?.omitPaging) {
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 10;

        p = p.set('Page', String(page));
        p = p.set('PageSize', String(pageSize));
    }

    if (!opts?.omitSearch && query.search?.trim()) {
        p = p.set('Search', query.search.trim());
    }

    if (query.clinicId?.trim()) {
        p = p.set('ClinicId', query.clinicId.trim());
    }

    if (query.productId?.trim()) {
        p = p.set('ProductId', query.productId.trim());
    }

    if (query.productCategoryId?.trim()) {
        p = p.set('ProductCategoryId', query.productCategoryId.trim());
    }

    if (query.movementType?.trim()) {
        const k = normalizeMovementKind(query.movementType.trim());
        const apiVal = movementKindToApiParam(k);

        if (apiVal) {
            p = p.set('MovementType', apiVal);
        }
    }

    if (query.dateFromUtc?.trim()) {
        const iso = dateOnlyInputToIstanbulStartUtcIso(query.dateFromUtc.trim());

        if (iso) {
            p = p.set('DateFromUtc', iso);
        }
    }

    if (query.dateToUtc?.trim()) {
        const iso = dateOnlyInputToIstanbulEndUtcIso(query.dateToUtc.trim());

        if (iso) {
            p = p.set('DateToUtc', iso);
        }
    }

    return p;
}

export function mapStockMovementUpsertFormValueToCreateRequest(
    value: StockMovementUpsertFormValue
): CreateStockMovementRequest {
    return {
        clinicId: value.clinicId.trim(),
        productId: value.productId.trim(),
        movementType: mapMovementTypeToApiValue(value.movementType),
        quantity: value.quantity,
        unitCost: value.unitCost,
        reason: value.reason,
        referenceType: null,
        referenceId: null,
        occurredAtUtc: value.occurredAtUtc,
        notes: value.notes,
        ...(value.requestId ? { requestId: value.requestId } : {}),
        ...(value.batch ? { batch: value.batch } : {}),
        ...(value.batch && value.acknowledgeExpired ? { acknowledgeExpired: true } : {})
    };
}
