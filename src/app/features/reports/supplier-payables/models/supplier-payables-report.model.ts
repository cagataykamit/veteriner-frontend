import { HttpParams } from '@angular/common/http';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';

/** GET `/api/v1/reports/supplier-payables` — `docs/SUPPLIERS_API_CONTRACT.md` §6 (M5). */
export interface SupplierPayableItemDto {
    supplierId: string;
    supplierName: string;
    phone?: string | null;
    balance: number;
    overdueAmount: number;
    oldestOverdueDueDate?: string | null;
    daysOverdue?: number | null;
    nextDueDate?: string | null;
    lastMovementDate?: string | null;
}

export interface SupplierPayablesReportDto {
    currency?: string | null;
    totalCount: number;
    totalBalance: number;
    totalOverdueAmount: number;
    items?: SupplierPayableItemDto[] | null;
}

/** Filtreler; tarih aralığı yoktur (bugüne göre anlık durum). `onlyOverdue` = `'true'` yalnız vadesi geçen borcu olanlar. */
export interface SupplierPayablesReportQuery {
    clinicId?: string;
    onlyOverdue?: string;
    search?: string;
    page?: number;
    pageSize?: number;
}

/** Tablo satırı; telefon ve tarihler yoksa `null`. */
export interface SupplierPayableRowVm {
    /** Ortak rapor satır anahtarı (`reportTableRowTrackKey`) için tedarikçi kimliği. */
    readonly id: string;
    readonly supplierId: string;
    readonly supplierName: string;
    readonly phone: string | null;
    readonly balance: number;
    readonly overdueAmount: number;
    readonly oldestOverdueDueDate: string | null;
    readonly daysOverdue: number | null;
    readonly nextDueDate: string | null;
    readonly lastMovementDate: string | null;
}

export interface SupplierPayablesReportResultVm {
    readonly items: readonly SupplierPayableRowVm[];
    readonly totalCount: number;
    /** Filtreye uyan tüm tedarikçilere borç toplamı (yalnız sayfa değil). */
    readonly totalBalance: number;
    readonly totalOverdueAmount: number;
    readonly currency: string;
    readonly page: number;
    readonly pageSize: number;
}

export function supplierPayablesReportQueryToHttpParams(query: SupplierPayablesReportQuery, opts?: { omitPaging?: boolean }): HttpParams {
    let p = new HttpParams();

    if (!opts?.omitPaging) {
        p = p.set('page', String(query.page ?? 1));
        p = p.set('pageSize', String(query.pageSize ?? 25));
    }

    if (query.clinicId?.trim()) {
        p = p.set('clinicId', query.clinicId.trim());
    }

    if (query.onlyOverdue === 'true') {
        p = p.set('onlyOverdue', 'true');
    }

    if (query.search?.trim()) {
        p = p.set('search', query.search.trim());
    }

    return p;
}

export function mapSupplierPayablesReportDtoToVm(raw: SupplierPayablesReportDto, q: { page: number; pageSize: number }): SupplierPayablesReportResultVm {
    return {
        items: (raw.items ?? []).map((i) => ({
            id: i.supplierId,
            supplierId: i.supplierId,
            supplierName: i.supplierName,
            phone: i.phone?.trim() ? formatClientPhoneForDisplay(i.phone) : null,
            balance: i.balance,
            overdueAmount: i.overdueAmount,
            oldestOverdueDueDate: i.oldestOverdueDueDate ?? null,
            daysOverdue: i.daysOverdue ?? null,
            nextDueDate: i.nextDueDate ?? null,
            lastMovementDate: i.lastMovementDate ?? null
        })),
        totalCount: raw.totalCount ?? 0,
        totalBalance: raw.totalBalance ?? 0,
        totalOverdueAmount: raw.totalOverdueAmount ?? 0,
        currency: raw.currency?.trim() || 'TRY',
        page: q.page,
        pageSize: q.pageSize
    };
}
