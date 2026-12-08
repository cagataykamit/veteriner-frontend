import { HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { CreateExpenseBody, ExpenseDto, ExpenseListDto, ExpenseListQuery, IncomeExpenseReportDto } from '@/app/entities/expense/models/expense.model';

/** Gider kaydı ve gelir-gider raporu uçları (M1, M2; `EXPENSES_API_CONTRACT.md`). Liste ve kayıt tek kliniktir; klinik açıkça gönderilir. */
@Injectable({ providedIn: 'root' })
export class ExpensesService {
    private readonly api = inject(ApiClient);

    list(query: ExpenseListQuery): Observable<ExpenseListDto> {
        let params = new HttpParams().set('clinicId', query.clinicId).set('from', query.from).set('to', query.to).set('includeVoided', String(query.includeVoided)).set('page', String(query.page)).set('pageSize', String(query.pageSize));

        if (query.categoryId) {
            params = params.set('categoryId', query.categoryId);
        }

        if (query.method) {
            params = params.set('method', query.method);
        }

        if (query.supplierId) {
            params = params.set('supplierId', query.supplierId);
        }

        return this.api.get<ExpenseListDto>(ApiEndpoints.expenses.list(), params);
    }

    get(id: string): Observable<ExpenseDto> {
        return this.api.get<ExpenseDto>(ApiEndpoints.expenses.byId(id));
    }

    create(body: CreateExpenseBody): Observable<ExpenseDto> {
        return this.api.post<ExpenseDto>(ApiEndpoints.expenses.list(), body);
    }

    /** Nakit giderde bağlı kasa çıkışı da aynı gerekçeyle iptal edilir. */
    void(id: string, reason: string): Observable<void> {
        return this.api.post<void>(ApiEndpoints.expenses.void(id), { reason });
    }

    incomeExpense(from: string, to: string, compare: boolean, clinicId: string | null): Observable<IncomeExpenseReportDto> {
        return this.api.get<IncomeExpenseReportDto>(ApiEndpoints.reports.incomeExpense(), reportParams(from, to, clinicId).set('compare', String(compare)));
    }

    exportIncomeExpense(format: 'xlsx' | 'pdf', from: string, to: string, clinicId: string | null): Observable<HttpResponse<Blob>> {
        const path = format === 'xlsx' ? ApiEndpoints.reports.incomeExpenseExportXlsx() : ApiEndpoints.reports.incomeExpenseExportPdf();

        return this.api.getBlob(path, reportParams(from, to, clinicId));
    }

    /** Muhasebeci dökümü (M6): dönemin e-belgeleri, tahsilatları, giderleri ve kasa/banka hareketleri tek Excel'de; tek klinik. */
    exportAccountantPackage(from: string, to: string, clinicId: string | null): Observable<HttpResponse<Blob>> {
        return this.api.getBlob(ApiEndpoints.reports.accountantPackageExportXlsx(), reportParams(from, to, clinicId));
    }
}

function reportParams(from: string, to: string, clinicId: string | null): HttpParams {
    const params = new HttpParams().set('from', from).set('to', to);

    return clinicId ? params.set('clinicId', clinicId) : params;
}
