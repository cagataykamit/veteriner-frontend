import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { DEFAULT_TENANT_ACCOUNT_FILTER } from '@/app/features/tenant-accounts/models/tenant-account.model';
import { TenantAccountsService } from './tenant-accounts.service';

describe('TenantAccountsService (ADR-058)', () => {
    let service: TenantAccountsService;
    let http: HttpTestingController;
    const base = 'http://api.test/api/v1/admin/tenants';

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }]
        });
        service = TestBed.inject(TenantAccountsService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('okuma ve yazma uçları sözleşmedeki yollara ve gövdelere gider', () => {
        service.list(DEFAULT_TENANT_ACCOUNT_FILTER).subscribe();
        http.expectOne(`${base}?status=Open&pageSize=200`).flush({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0, counts: { open: 0, closed: 0 } });
        service.deleted().subscribe();
        http.expectOne(`${base}/deleted?pageSize=200`).flush({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 });
        service.detail('t1').subscribe();
        http.expectOne(`${base}/t1`).flush({});

        const calls: [() => void, string, unknown][] = [
            [() => service.close('t1', 'Pati', 'Sözleşme feshi'), `${base}/t1/close`, { confirmName: 'Pati', reason: 'Sözleşme feshi' }],
            [() => service.reopen('t1', 'Klinik döndü'), `${base}/t1/reopen`, { reason: 'Klinik döndü' }],
            [() => service.requestDeletion('t1', 'Pati', 'Fesih sonrası'), `${base}/t1/deletion-requests`, { confirmName: 'Pati', reason: 'Fesih sonrası' }],
            [() => service.approveDeletion('t1', 'r1', 'Pati'), `${base}/t1/deletion-requests/r1/approve`, { confirmName: 'Pati' }],
            [() => service.cancelDeletion('t1', 'r1', 'Vazgeçildi'), `${base}/t1/deletion-requests/r1/cancel`, { reason: 'Vazgeçildi' }]
        ];

        for (const [call, url, body] of calls) {
            (call() as unknown as { subscribe: () => void }).subscribe();
            const req = http.expectOne(url);

            expect(req.request.method).toBe('POST');
            expect(req.request.body).toEqual(body);
            req.flush({});
        }
    });

    it('liste ve CSV filtreyi sorguya yazar; VKN okuma ve iç hesap işareti sözleşmedeki uçlara gider', () => {
        const filter = { status: 'Closed' as const, state: 'Paid' as const, excludeInternal: true, search: ' ayşe ' };

        service.list(filter).subscribe();
        http.expectOne(`${base}?status=Closed&state=Paid&excludeInternal=true&search=ay%C5%9Fe&pageSize=200`).flush({});
        service.exportCsv(filter).subscribe();
        const csv = http.expectOne(`${base}/export.csv?status=Closed&state=Paid&excludeInternal=true&search=ay%C5%9Fe`);

        expect(csv.request.responseType).toBe('blob');
        csv.flush(new Blob(['x']));

        let tax: string | null = 'eski';

        service.taxIdentity('t1').subscribe((v) => (tax = v));
        http.expectOne(`${base}/t1/tax-identity`).flush({ taxIdentityNumber: null });
        expect(tax).toBeNull();

        service.setInternal('t1', true).subscribe();
        const put = http.expectOne(`${base}/t1/internal`);

        expect(put.request.method).toBe('PUT');
        expect(put.request.body).toEqual({ isInternal: true });
        put.flush({});
    });

    it('sözleşme hata kodunu Türkçe mesaja çevirir', () => {
        let message = '';

        service.approveDeletion('t1', 'r1', 'Pati').subscribe({ error: (e: Error) => (message = e.message) });
        http.expectOne(`${base}/t1/deletion-requests/r1/approve`).flush({ code: 'Tenants.DeletionSecondApproverRequired', detail: 'x' }, { status: 409, statusText: 'Conflict' });

        expect(message).toBe('Talebi başka bir platform yöneticisi onaylamalı.');
    });
});
