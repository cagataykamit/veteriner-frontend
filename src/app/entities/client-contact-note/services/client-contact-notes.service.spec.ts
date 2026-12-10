import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import type { ClientContactNoteInput } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { ClientContactNotesService } from './client-contact-notes.service';

describe('ClientContactNotesService', () => {
    let service: ClientContactNotesService;
    let http: HttpTestingController;
    const input: ClientContactNoteInput = { channel: 'Phone', text: 'Aradım, açmadı', contactedAtUtc: null, petId: null, followUpOn: '2026-12-11' };
    const dto = { id: 'n1', clientId: 'c1', clinicId: 'k1', contactedAtUtc: '2026-12-10T08:00:00Z', channel: 'Phone', text: 'Aradım, açmadı', followUpOn: '2026-12-11', createdAtUtc: '2026-12-10T08:00:00Z', canEdit: true };

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }]
        });
        service = TestBed.inject(ClientContactNotesService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('liste müşteri yolundan alınır ve görünüm modeline çevrilir', () => {
        let rows: unknown[] = [];

        service.list('c 1').subscribe((r) => (rows = r));
        http.expectOne('http://api.test/api/v1/clients/c%201/contact-notes').flush([dto]);

        expect(rows).toEqual([expect.objectContaining({ id: 'n1', channel: 'Phone', followUpOn: '2026-12-11', canEdit: true })]);
    });

    it('ekleme POST, düzenleme PUT, silme DELETE gönderir', () => {
        service.create('c1', input).subscribe();
        const post = http.expectOne('http://api.test/api/v1/clients/c1/contact-notes');

        expect(post.request.method).toBe('POST');
        expect(post.request.body).toEqual(input);
        post.flush(dto);

        service.update('c1', 'n1', input).subscribe();
        const put = http.expectOne('http://api.test/api/v1/clients/c1/contact-notes/n1');

        expect(put.request.method).toBe('PUT');
        put.flush(dto);

        service.delete('c1', 'n1').subscribe();
        const del = http.expectOne('http://api.test/api/v1/clients/c1/contact-notes/n1');

        expect(del.request.method).toBe('DELETE');
        del.flush(null, { status: 204, statusText: 'No Content' });
    });

    it('başkasının notunu değiştirme hatası Türkçe iletiye çevrilir', () => {
        let message = '';

        service.delete('c1', 'n1').subscribe({ error: (e: Error) => (message = e.message) });
        http.expectOne('http://api.test/api/v1/clients/c1/contact-notes/n1').flush(
            { status: 403, code: 'ClientContactNotes.EditForbidden', detail: 'x' },
            { status: 403, statusText: 'Forbidden', headers: { 'Content-Type': 'application/problem+json' } }
        );

        expect(message).toBe('Başkasının yazdığı görüşme notunu değiştirme yetkiniz yok.');
    });
});
