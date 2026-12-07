import { HttpParams } from '@angular/common/http';

/** GET `/api/v1/reports/overdue-charges` filtreleri; tarih aralığı yoktur (bugüne göre anlık durum). */
export interface OverdueChargesReportQuery {
    clinicId?: string;
    /** En eski vadesi en az bu kadar gün geçmiş müşteriler; boşsa 1. */
    minDaysOverdue?: string;
    search?: string;
    page?: number;
    pageSize?: number;
}

export function overdueChargesReportQueryToHttpParams(query: OverdueChargesReportQuery, opts?: { omitPaging?: boolean }): HttpParams {
    let p = new HttpParams();

    if (!opts?.omitPaging) {
        p = p.set('page', String(query.page ?? 1));
        p = p.set('pageSize', String(query.pageSize ?? 25));
    }

    if (query.clinicId?.trim()) {
        p = p.set('clinicId', query.clinicId.trim());
    }

    if (query.minDaysOverdue?.trim()) {
        p = p.set('minDaysOverdue', query.minDaysOverdue.trim());
    }

    if (query.search?.trim()) {
        p = p.set('search', query.search.trim());
    }

    return p;
}
