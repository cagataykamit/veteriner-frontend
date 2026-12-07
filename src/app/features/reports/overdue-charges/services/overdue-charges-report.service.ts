import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import { mapOverdueChargesReportDtoToVm } from '@/app/features/reports/overdue-charges/data/overdue-charges-report.mapper';
import type { OverdueChargesReportDto } from '@/app/features/reports/overdue-charges/models/overdue-charges-report-api.model';
import {
    overdueChargesReportQueryToHttpParams,
    type OverdueChargesReportQuery
} from '@/app/features/reports/overdue-charges/models/overdue-charges-report-query.model';
import type { OverdueChargesReportResultVm } from '@/app/features/reports/overdue-charges/models/overdue-charges-report.model';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { userErrorFromHttp } from '@/app/shared/utils/api-error.utils';

@Injectable({ providedIn: 'root' })
export class OverdueChargesReportService {
    private readonly api = inject(ApiClient);
    private readonly auth = inject(AuthService);

    /** GET `/api/v1/reports/overdue-charges` */
    loadReport(query: OverdueChargesReportQuery): Observable<OverdueChargesReportResultVm> {
        const merged = this.mergeClinicContext(query);
        const params = overdueChargesReportQueryToHttpParams(merged);
        const page = merged.page ?? 1;
        const pageSize = merged.pageSize ?? 25;

        return this.api
            .get<OverdueChargesReportDto>(ApiEndpoints.reports.overdueCharges(), params)
            .pipe(map((raw) => mapOverdueChargesReportDtoToVm(raw, { page, pageSize })));
    }

    /** GET `/api/v1/reports/overdue-charges/export` — aynı filtreler, sayfalama yok. */
    exportCsvBlob(query: OverdueChargesReportQuery) {
        const params = overdueChargesReportQueryToHttpParams(this.mergeClinicContext(query), { omitPaging: true });

        return this.api.getBlob(ApiEndpoints.reports.overdueChargesExport(), params).pipe(
            catchError((err) => throwError(() => userErrorFromHttp(err, PANEL_COPY.reportsExportFailedFallback)))
        );
    }

    /** GET `/api/v1/reports/overdue-charges/export-xlsx` — aynı filtreler, sayfalama yok. */
    exportXlsxBlob(query: OverdueChargesReportQuery) {
        const params = overdueChargesReportQueryToHttpParams(this.mergeClinicContext(query), { omitPaging: true });

        return this.api.getBlob(ApiEndpoints.reports.overdueChargesExportXlsx(), params).pipe(
            catchError((err) => throwError(() => userErrorFromHttp(err, PANEL_COPY.reportsExportFailedFallback)))
        );
    }

    /** GET `/api/v1/reports/overdue-charges/export-pdf` — aynı filtreler, sayfalama yok. */
    exportPdfBlob(query: OverdueChargesReportQuery) {
        const params = overdueChargesReportQueryToHttpParams(this.mergeClinicContext(query), { omitPaging: true });

        return this.api.getBlob(ApiEndpoints.reports.overdueChargesExportPdf(), params).pipe(
            catchError((err) => throwError(() => userErrorFromHttp(err, PANEL_COPY.reportsExportFailedFallback)))
        );
    }

    private mergeClinicContext(query: OverdueChargesReportQuery): OverdueChargesReportQuery {
        const clinicFromAuth = this.auth.getClinicId()?.trim() ?? '';

        return { ...query, clinicId: query.clinicId?.trim() ? query.clinicId.trim() : clinicFromAuth || undefined };
    }
}
