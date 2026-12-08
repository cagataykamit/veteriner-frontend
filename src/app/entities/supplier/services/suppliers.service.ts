import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { CreateSupplierBillBody, SupplierBillDto, SupplierBody, SupplierDto, SupplierListDto, SupplierListQuery, SupplierStatementDto, SupplierStatementPeriod } from '@/app/entities/supplier/models/supplier.model';
import { toUserError } from '@/app/shared/utils/api-error.utils';
import { fileNameFromContentDisposition } from '@/app/shared/utils/file-download.utils';

/** Seçim listeleri için tek istekte gelen en çok aktif tedarikçi (sunucu sayfa tavanı). */
const SELECT_PAGE_SIZE = 200;

/**
 * Tedarikçi cari uçları (M5, `SUPPLIERS_API_CONTRACT.md`). Bakiye ve vade sunucudadır; ödeme gider kaydıdır
 * (`ExpensesService.create`, `supplierId`).
 */
@Injectable({ providedIn: 'root' })
export class SuppliersService {
    private readonly api = inject(ApiClient);

    list(query: SupplierListQuery): Observable<SupplierListDto> {
        let params = new HttpParams().set('status', query.status).set('withBalanceOnly', String(query.withBalanceOnly)).set('page', String(query.page)).set('pageSize', String(query.pageSize));

        if (query.search?.trim()) {
            params = params.set('search', query.search.trim());
        }

        return this.api.get<SupplierListDto>(ApiEndpoints.suppliers.list(), params);
    }

    /** Gider ve mal kabul formlarındaki seçim için aktif tedarikçiler (ada göre). */
    listActive(): Observable<SupplierDto[]> {
        return this.list({ search: null, status: 'Active', withBalanceOnly: false, page: 1, pageSize: SELECT_PAGE_SIZE }).pipe(map((r) => r.items));
    }

    get(id: string): Observable<SupplierDto> {
        return this.api.get<SupplierDto>(ApiEndpoints.suppliers.byId(id));
    }

    create(body: SupplierBody): Observable<SupplierDto> {
        return this.api.post<SupplierDto>(ApiEndpoints.suppliers.list(), body);
    }

    update(id: string, body: SupplierBody): Observable<SupplierDto> {
        return this.api.put<SupplierDto>(ApiEndpoints.suppliers.byId(id), body);
    }

    createBill(supplierId: string, body: CreateSupplierBillBody): Observable<SupplierBillDto> {
        return this.api.post<SupplierBillDto>(ApiEndpoints.suppliers.bills(supplierId), body);
    }

    /** Ödemesi yapılmış alış iptal edilemez (409); önce ödeme (gider) iptal edilir. */
    voidBill(billId: string, reason: string): Observable<void> {
        return this.api.post<void>(ApiEndpoints.suppliers.voidBill(billId), { reason });
    }

    statement(id: string, period: SupplierStatementPeriod): Observable<SupplierStatementDto> {
        return this.api.get<SupplierStatementDto>(ApiEndpoints.suppliers.statement(id), statementParams(period));
    }

    exportStatement(id: string, format: 'pdf' | 'xlsx', period: SupplierStatementPeriod): Observable<{ blob: Blob; fileName: string }> {
        const path = format === 'pdf' ? ApiEndpoints.suppliers.statementPdf(id) : ApiEndpoints.suppliers.statementXlsx(id);

        return this.api.getBlob(path, statementParams(period)).pipe(
            map((response) => ({
                blob: response.body ?? new Blob([]),
                fileName: fileNameFromContentDisposition(response.headers.get('content-disposition')) ?? `tedarikci-ekstresi.${format}`
            })),
            toUserError(format === 'pdf' ? 'Ekstre PDF olarak indirilemedi.' : 'Ekstre Excel olarak indirilemedi.')
        );
    }
}

function statementParams(period: SupplierStatementPeriod): HttpParams {
    let params = new HttpParams();

    if (period.from) {
        params = params.set('from', period.from);
    }

    if (period.to) {
        params = params.set('to', period.to);
    }

    return params;
}
