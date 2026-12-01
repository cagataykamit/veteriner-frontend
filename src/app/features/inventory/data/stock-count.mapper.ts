import { formatStockQuantityDisplay } from '@/app/entities/inventory/data/product-stock.mapper';
import type {
    StockCountDto,
    StockCountLineDto,
    StockCountLineVm,
    StockCountPagedDto,
    StockCountsPagedVm,
    StockCountStatusApi,
    StockCountSummaryDto,
    StockCountSummaryVm,
    StockCountVm
} from '@/app/features/inventory/models/stock-count.model';
import { formatDateDisplay, formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';

const EM = '—';

const STATUS: Record<StockCountStatusApi, { label: string; severity: StockCountSummaryVm['statusSeverity'] }> = {
    Draft: { label: 'Sayılıyor', severity: 'info' },
    Completed: { label: 'Tamamlandı', severity: 'success' },
    Cancelled: { label: 'İptal', severity: 'secondary' }
};

/** Fark gösterimi: artı/eksi işaretli; fark yoksa "0". Sayılmamışsa boş. */
export function stockCountDifferenceText(counted: number | null, expected: number): string {
    if (counted == null) {
        return '';
    }

    const diff = counted - expected;

    return diff > 0 ? `+${formatStockQuantityDisplay(diff)}` : formatStockQuantityDisplay(diff);
}

function userAt(name: string | null | undefined, at: string | null | undefined): string {
    if (!at) {
        return EM;
    }

    const when = formatUtcIsoAsLocalDateTimeDisplay(at);

    return name?.trim() ? `${when} · ${name.trim()}` : when;
}

export function mapStockCountSummaryDtoToVm(dto: StockCountSummaryDto): StockCountSummaryVm {
    const status = STATUS[dto.status] ?? STATUS.Draft;
    const closed =
        dto.status === 'Completed'
            ? userAt(dto.completedByName, dto.completedAtUtc)
            : dto.status === 'Cancelled'
              ? `${userAt(null, dto.cancelledAtUtc)}${dto.cancelReason ? ` · ${dto.cancelReason}` : ''}`
              : EM;

    return {
        id: dto.id,
        status: dto.status,
        statusLabel: status.label,
        statusSeverity: status.severity,
        note: dto.note?.trim() || EM,
        progressText: `${dto.countedLineCount} / ${dto.lineCount} satır sayıldı`,
        differenceText: dto.differenceLineCount > 0 ? `${dto.differenceLineCount} satırda fark` : 'Fark yok',
        createdText: userAt(dto.createdByName, dto.createdAtUtc),
        closedText: closed
    };
}

function batchText(l: StockCountLineDto): string {
    const expiry = l.expiryDate ? ` · SKT ${formatDateDisplay(l.expiryDate)}` : '';

    if (l.isFoundBatch) {
        return `Bulunan parti ${l.lotNumber ?? ''}${expiry}`.trim();
    }

    return l.isUnbatched ? 'Partisiz bakiye' : `Parti ${l.lotNumber ?? EM}${expiry}`;
}

export function mapStockCountLineDtoToVm(l: StockCountLineDto): StockCountLineVm {
    return {
        id: l.id,
        productId: l.productId,
        productName: l.productName,
        productSku: l.productSku?.trim() || EM,
        unit: l.unit,
        requiresLotAndExpiry: l.requiresLotAndExpiry,
        batchText: batchText(l),
        isUnbatched: l.isUnbatched,
        isFoundBatch: l.isFoundBatch,
        expectedQuantity: l.expectedQuantity,
        expectedText: formatStockQuantityDisplay(l.expectedQuantity),
        countedQuantity: l.countedQuantity ?? null,
        countRequired: l.countRequired
    };
}

export function mapStockCountDtoToVm(dto: StockCountDto): StockCountVm {
    const lines = dto.lines.map(mapStockCountLineDtoToVm);
    const products = new Map<string, { value: string; label: string; requiresLotAndExpiry: boolean }>();

    for (const l of lines) {
        if (!products.has(l.productId)) {
            products.set(l.productId, { value: l.productId, label: l.productSku !== EM ? `${l.productName} (${l.productSku})` : l.productName, requiresLotAndExpiry: l.requiresLotAndExpiry });
        }
    }

    return {
        summary: mapStockCountSummaryDtoToVm(dto.summary),
        rowVersion: dto.rowVersion,
        isDraft: dto.summary.status === 'Draft',
        lines,
        products: [...products.values()]
    };
}

export function mapPagedStockCountsToVm(dto: StockCountPagedDto): StockCountsPagedVm {
    return {
        items: (dto.items ?? []).map(mapStockCountSummaryDtoToVm),
        page: dto.page,
        pageSize: dto.pageSize,
        totalItems: dto.totalItems,
        totalPages: dto.totalPages
    };
}
