import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { TrialLimitError } from '@/app/shared/utils/api-error.utils';
import type { CardDocumentUploadEvent } from '@/app/entities/card-document/models/card-document.model';
import { cardDocumentsPath, CardDocumentsService } from './card-documents.service';

describe('CardDocumentsService', () => {
    let service: CardDocumentsService;
    let http: HttpTestingController;
    const card = cardDocumentsPath('Pet', 'p1');
    const file = () => new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'hemogram.pdf', { type: 'application/pdf' });

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }]
        });
        service = TestBed.inject(CardDocumentsService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('kart yolu hasta ve müşteri için doğru kurulur', () => {
        expect(card).toBe('pets/p1');
        expect(cardDocumentsPath('Client', 'c 1')).toBe('clients/c%201');
    });

    it('yükleme dosya, tür ve açıklamayı form alanı olarak gönderir; sonuç belge olur', () =>
        new Promise<void>((done) => {
            const events: CardDocumentUploadEvent[] = [];

            service.upload(card, { file: file(), category: 'LabResult', description: 'Dış laboratuvar' }).subscribe({
                next: (e) => events.push(e),
                complete: () => {
                    const last = events[events.length - 1];

                    expect(last.type).toBe('done');
                    expect(last.type === 'done' && last.document.category).toBe('LabResult');
                    done();
                }
            });

            const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/api/v1/pets/p1/documents'));
            const body = req.request.body as FormData;

            expect((body.get('file') as File).name).toBe('hemogram.pdf');
            expect(body.get('category')).toBe('LabResult');
            expect(body.get('description')).toBe('Dış laboratuvar');
            req.flush({
                id: 'd1',
                subject: 'Pet',
                subjectId: 'p1',
                category: 'LabResult',
                description: 'Dış laboratuvar',
                clinicId: 'c1',
                createdAtUtc: '2026-12-10T09:00:00Z',
                file: { id: 'f1', fileName: 'hemogram.pdf', contentType: 'application/pdf', kind: 'Pdf', sizeBytes: 4, uploadedAtUtc: '2026-12-10T09:00:00Z' }
            });
        }));

    it('açıklama boşsa form alanı gönderilmez', () => {
        service.upload(card, { file: file(), category: 'Other', description: null }).subscribe({ error: () => undefined });

        const req = http.expectOne((r) => r.method === 'POST');

        expect((req.request.body as FormData).has('description')).toBe(false);
        req.flush(null, { status: 500, statusText: 'Server Error' });
    });

    it('kart sınırı kodu Türkçe metne çevrilir', () =>
        new Promise<void>((done) => {
            service.upload(card, { file: file(), category: 'Other', description: null }).subscribe({
                error: (e: Error) => {
                    expect(e).not.toBeInstanceOf(TrialLimitError);
                    expect(e.message).toContain('500');
                    done();
                }
            });
            http.expectOne((r) => r.method === 'POST').flush({ status: 409, code: 'CardDocuments.LimitReached' }, { status: 409, statusText: 'Conflict' });
        }));

    it('deneme depolama kotası TrialLimitError olur', () =>
        new Promise<void>((done) => {
            service.upload(card, { file: file(), category: 'Other', description: null }).subscribe({
                error: (e: unknown) => {
                    expect(e).toBeInstanceOf(TrialLimitError);
                    done();
                }
            });
            http.expectOne((r) => r.method === 'POST').flush({ status: 422, detail: 'Kota doldu.', code: 'Trial.StorageQuotaExceeded' }, { status: 422, statusText: 'Unprocessable Entity' });
        }));

    it('silme DELETE ucunu çağırır', () => {
        let completed = false;

        service.delete(cardDocumentsPath('Client', 'c1'), 'd9').subscribe({ complete: () => (completed = true) });
        http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/api/v1/clients/c1/documents/d9')).flush(null, { status: 204, statusText: 'No Content' });

        expect(completed).toBe(true);
    });
});
