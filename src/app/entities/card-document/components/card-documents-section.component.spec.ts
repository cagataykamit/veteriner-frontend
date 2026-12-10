import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import type { CardDocumentVm } from '@/app/entities/card-document/models/card-document.model';
import { CardDocumentsService } from '@/app/entities/card-document/services/card-documents.service';
import { CardDocumentsSectionComponent } from './card-documents-section.component';

const vm = (id: string, category: CardDocumentVm['category'], createdAtUtc: string): CardDocumentVm => ({
    id,
    category,
    description: null,
    createdByName: 'Dr. Deniz Ak',
    createdAtUtc,
    file: { id: 'f' + id, fileName: id + '.pdf', contentType: 'application/pdf', kind: 'Pdf', sizeBytes: 2048, uploadedAtUtc: createdAtUtc }
});

describe('CardDocumentsSectionComponent', () => {
    let fixture: ComponentFixture<CardDocumentsSectionComponent>;
    let service: { list: ReturnType<typeof vi.fn>; upload: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn>; accessUrl: ReturnType<typeof vi.fn>; content: ReturnType<typeof vi.fn> };

    const create = (docs: CardDocumentVm[], canWrite: boolean) => {
        service = {
            list: vi.fn(() => of(docs)),
            upload: vi.fn(),
            delete: vi.fn(() => of(undefined)),
            accessUrl: vi.fn(() => of('http://api.test/signed')),
            content: vi.fn()
        };
        TestBed.configureTestingModule({
            imports: [CardDocumentsSectionComponent],
            providers: [provideRouter([]), { provide: CardDocumentsService, useValue: service }]
        });
        fixture = TestBed.createComponent(CardDocumentsSectionComponent);
        fixture.componentRef.setInput('subject', 'Pet');
        fixture.componentRef.setInput('subjectId', 'p1');
        fixture.componentRef.setInput('cardName', 'Pamuk');
        fixture.componentRef.setInput('canWrite', canWrite);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    it('hasta kartının belgelerini ister, aylara ve türlere göre gösterir', () => {
        const el = create([vm('a', 'LabResult', '2026-12-05T10:00:00Z'), vm('b', 'Consent', '2026-11-12T08:00:00Z')], true);

        expect(service.list).toHaveBeenCalledWith('pets/p1');
        expect(el.querySelectorAll('[data-testid="card-document-row"]').length).toBe(2);
        expect(el.textContent).toContain('Aralık 2026');
        expect(el.textContent).toContain('Kasım 2026');
        expect(el.textContent).toContain('Tahlil sonucu');
        expect(el.textContent).toContain('Onam formu');
    });

    it('tür filtresi listeyi daraltır', () => {
        create([vm('a', 'LabResult', '2026-12-05T10:00:00Z'), vm('b', 'Consent', '2026-11-12T08:00:00Z')], true);
        fixture.componentInstance.activeFilter.set('Consent');
        fixture.detectChanges();

        const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="card-document-row"]');

        expect(rows.length).toBe(1);
        expect(rows[0].textContent).toContain('b.pdf');
    });

    it('yazma izni yoksa ekleme ve silme çizilmez, bırakılan dosya alınmaz', () => {
        const el = create([vm('a', 'Other', '2026-12-05T10:00:00Z')], false);

        expect(el.querySelector('[data-testid="card-documents-add"]')).toBeNull();
        expect(el.querySelector('[data-testid="card-document-delete"]')).toBeNull();

        fixture.componentInstance.stage([new File(['x'], 'a.pdf', { type: 'application/pdf' })]);

        expect(fixture.componentInstance.staged().length).toBe(0);
    });

    it('seçilen dosyalar ön kontrol ve tür tahminiyle bekletilir; izinsiz tür yüklenmez', () => {
        create([], true);
        fixture.componentInstance.stage([new File(['x'], 'hemogram.pdf', { type: 'application/pdf' }), new File(['x'], 'not.docx', { type: 'application/msword' })]);
        fixture.detectChanges();

        const [ok, bad] = fixture.componentInstance.staged();

        expect(ok.status).toBe('pending');
        expect(ok.category).toBe('LabResult');
        expect(bad.status).toBe('rejected');
        expect(fixture.componentInstance.uploadableCount()).toBe(1);
    });

    it('yüklenen belge listeye eklenir, bekleyenlerden çıkar', () => {
        create([], true);
        const uploaded = vm('n', 'LabResult', '2026-12-10T09:00:00Z');

        service.upload.mockReturnValue(of({ type: 'progress', percent: 50 }, { type: 'done', document: uploaded }));
        fixture.componentInstance.stage([new File(['x'], 'hemogram.pdf', { type: 'application/pdf' })]);
        fixture.componentInstance.uploadStaged();
        fixture.detectChanges();

        expect(service.upload).toHaveBeenCalledWith('pets/p1', expect.objectContaining({ category: 'LabResult', description: null }));
        expect(fixture.componentInstance.staged().length).toBe(0);
        expect(fixture.componentInstance.documents().map((d) => d.id)).toEqual(['n']);
    });

    it('silme onaydan sonra belgeyi listeden kaldırır', () => {
        const doc = vm('a', 'Other', '2026-12-05T10:00:00Z');

        create([doc], true);
        fixture.componentInstance.remove(doc);

        expect(service.delete).toHaveBeenCalledWith('pets/p1', 'a');
        expect(fixture.componentInstance.documents().length).toBe(0);
    });
});
