import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import {
    mapSupplierPayablesReportDtoToVm,
    supplierPayablesReportQueryToHttpParams,
    type SupplierPayablesReportDto,
    type SupplierPayablesReportQuery,
    type SupplierPayablesReportResultVm
} from '@/app/features/reports/supplier-payables/models/supplier-payables-report.model';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { userErrorFromHttp } from '@/app/shared/utils/api-error.utils';

/** Tedarikçi borçları raporu (M5): liste ve aynı filtrelerle CSV, Excel, PDF; klinik seçili değilse aktif klinik. */
@Injectable({ providedIn: 'root' })
export class SupplierPayablesReportService {
    private readonly api = inject(ApiClient);
    private readonly auth = inject(AuthService);

    /** GET `/api/v1/reports/supplier-payables` */
    loadReport(query: SupplierPayablesReportQuery): Observable<SupplierPayablesReportResultVm> {
        const merged = this.mergeClinicContext(query);
        const page = merged.page ?? 1;
        const pageSize = merged.pageSize ?? 25;

        return this.api.get<SupplierPayablesReportDto>(ApiEndpoints.reports.supplierPayables(), supplierPayablesReportQueryToHttpParams(merged)).pipe(map((raw) => mapSupplierPayablesReportDtoToVm(raw, { page, pageSize })));
    }

    exportCsvBlob(query: SupplierPayablesReportQuery) {
        return this.exportBlob(ApiEndpoints.reports.supplierPayablesExport(), query);
    }

    exportXlsxBlob(query: SupplierPayablesReportQuery) {
        return this.exportBlob(ApiEndpoints.reports.supplierPayablesExportXlsx(), query);
    }

    exportPdfBlob(query: SupplierPayablesReportQuery) {
        return this.exportBlob(ApiEndpoints.reports.supplierPayablesExportPdf(), query);
    }

    /** Aynı filtreler, sayfalama yok. */
    private exportBlob(path: string, query: SupplierPayablesReportQuery) {
        const params = supplierPayablesReportQueryToHttpParams(this.mergeClinicContext(query), { omitPaging: true });

        return this.api.getBlob(path, params).pipe(catchError((err) => throwError(() => userErrorFromHttp(err, PANEL_COPY.reportsExportFailedFallback))));
    }

    private mergeClinicContext(query: SupplierPayablesReportQuery): SupplierPayablesReportQuery {
        const clinicFromAuth = this.auth.getClinicId()?.trim() ?? '';

        return { ...query, clinicId: query.clinicId?.trim() ? query.clinicId.trim() : clinicFromAuth || undefined };
    }
}
