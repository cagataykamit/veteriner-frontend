import type { MockedObject } from 'vitest';
import { HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { AuthService } from '@/app/core/auth/auth.service';
import { OverdueChargesReportService } from './overdue-charges-report.service';

describe('OverdueChargesReportService', () => {
    let api: MockedObject<ApiClient>;
    let service: OverdueChargesReportService;
    let authClinicId: string | null;

    beforeEach(() => {
        authClinicId = null;
        api = {
            get: vi.fn().mockName('ApiClient.get'),
            getBlob: vi.fn().mockName('ApiClient.getBlob')
        } as unknown as MockedObject<ApiClient>;
        api.get.mockReturnValue(of({ totalCount: 0, totalOverdueAmount: 0, items: [] }));
        api.getBlob.mockReturnValue(of(new HttpResponse({ body: new Blob(['x']), headers: new HttpHeaders() })));
        TestBed.configureTestingModule({
            providers: [
                { provide: ApiClient, useValue: api },
                { provide: AuthService, useValue: { getClinicId: () => authClinicId } }
            ]
        });
        service = TestBed.inject(OverdueChargesReportService);
    });

    const keys = (p: HttpParams) => p.keys().sort();

    it('liste sözleşmedeki filtreleri ve sayfalamayı gönderir; tarih, müşteri ve hayvan göndermez', () => {
        service.loadReport({ minDaysOverdue: '30', search: 'ayşe', clinicId: 'c1', page: 2, pageSize: 50 }).subscribe();
        const [path, params] = vi.mocked(api.get).mock.lastCall as [string, HttpParams];

        expect(path).toBe('/api/v1/reports/overdue-charges');
        expect(params.get('minDaysOverdue')).toBe('30');
        expect(params.get('search')).toBe('ayşe');
        expect(params.get('clinicId')).toBe('c1');
        expect(params.get('page')).toBe('2');
        expect(params.get('pageSize')).toBe('50');
        expect(keys(params)).toEqual(['clinicId', 'minDaysOverdue', 'page', 'pageSize', 'search']);
    });

    it('CSV, XLSX ve PDF dışa aktarma, sayfalama dışında listeyle aynı filtre kümesini gönderir', () => {
        const q = { minDaysOverdue: '7', search: 'ali', clinicId: 'c1', page: 3, pageSize: 10 };

        service.loadReport(q).subscribe();
        const listParams = vi.mocked(api.get).mock.lastCall![1] as HttpParams;

        service.exportCsvBlob(q).subscribe();
        const [csvPath, csvParams] = vi.mocked(api.getBlob).mock.lastCall as [string, HttpParams];

        service.exportXlsxBlob(q).subscribe();
        const [xlsxPath, xlsxParams] = vi.mocked(api.getBlob).mock.lastCall as [string, HttpParams];

        service.exportPdfBlob(q).subscribe();
        const [pdfPath, pdfParams] = vi.mocked(api.getBlob).mock.lastCall as [string, HttpParams];

        expect(csvPath).toBe('/api/v1/reports/overdue-charges/export');
        expect(xlsxPath).toBe('/api/v1/reports/overdue-charges/export-xlsx');
        expect(pdfPath).toBe('/api/v1/reports/overdue-charges/export-pdf');

        for (const p of [csvParams, xlsxParams, pdfParams]) {
            expect(p.has('page')).toBe(false);
            expect(p.has('pageSize')).toBe(false);
            expect(keys(p)).toEqual(keys(listParams).filter((k) => k !== 'page' && k !== 'pageSize'));

            for (const k of p.keys()) {
                expect(p.get(k)).toBe(listParams.get(k));
            }
        }
    });

    it('filtrete klinik yoksa JWT klinik bağlamı kullanılır; boş filtreler gönderilmez', () => {
        authClinicId = 'jwt-clinic';
        service.loadReport({ minDaysOverdue: ' ', search: '' }).subscribe();
        const params = vi.mocked(api.get).mock.lastCall![1] as HttpParams;

        expect(params.get('clinicId')).toBe('jwt-clinic');
        expect(params.has('minDaysOverdue')).toBe(false);
        expect(params.has('search')).toBe(false);
    });
});
