import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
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
        service.list().subscribe();
        http.expectOne(`${base}?pageSize=200`).flush({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 });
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

    it('sözleşme hata kodunu Türkçe mesaja çevirir', () => {
        let message = '';
        service.approveDeletion('t1', 'r1', 'Pati').subscribe({ error: (e: Error) => (message = e.message) });
        http.expectOne(`${base}/t1/deletion-requests/r1/approve`).flush({ code: 'Tenants.DeletionSecondApproverRequired', detail: 'x' }, { status: 409, statusText: 'Conflict' });

        expect(message).toBe('Talebi başka bir platform yöneticisi onaylamalı.');
    });
});
