import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { PORTAL_ERROR_CODES, PORTAL_ERROR_MESSAGES } from '@portal/app/core/errors/portal-errors';
import { configurePortalPage, createSessionStub, LINK_MERKEZ, url } from '@portal/app/testing/portal-fixtures';
import type { PortalImagingResult, PortalLabResult } from './portal-results.api';
import { PortalResultDetailComponent, referenceText } from './portal-result-detail.component';

const LAB: PortalLabResult = {
    resultId: 'l1',
    testName: 'Hemogram',
    resultDateUtc: '2026-12-01T09:00:00Z',
    clinicName: 'Merkez',
    resultText: 'Hafif yükseklik.',
    ownerNote: 'İki hafta sonra kontrole gelin.',
    sharedAtUtc: '2026-12-01T10:00:00Z',
    lines: [
        { parameterName: 'Hemoglobin', value: 18.4, unit: 'g/dL', referenceLow: 12, referenceHigh: 17, flag: 'High' },
        { parameterName: 'Glukoz', value: 90, unit: 'mg/dL', referenceLow: 70, referenceHigh: 110, flag: 'Normal' }
    ],
    files: [{ fileId: 'f1', fileName: 'hemogram.pdf', contentType: 'application/pdf', kind: 'Pdf', sizeBytes: 250_000 }]
};

const IMAGING: PortalImagingResult = {
    resultId: 'i1',
    modality: 'XRay',
    title: 'Röntgen',
    performedAtUtc: '2026-12-02T09:00:00Z',
    clinicName: 'Merkez',
    ownerNote: null,
    sharedAtUtc: '2026-12-02T10:00:00Z',
    files: [{ fileId: 'f2', fileName: 'toraks.jpg', contentType: 'image/jpeg', kind: 'Image', sizeBytes: 2_400_000 }]
};

describe('PortalResultDetailComponent (PORTAL-012)', () => {
    let fixture: ComponentFixture<PortalResultDetailComponent>;
    let el: HTMLElement;
    let http: HttpTestingController;

    const base = `links/${LINK_MERKEZ.linkId}/pets/pet-1/results`;

    async function settle(): Promise<void> {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    async function open(kind: string, resultId: string): Promise<void> {
        fixture.componentRef.setInput('petId', 'pet-1');
        fixture.componentRef.setInput('kind', kind);
        fixture.componentRef.setInput('resultId', resultId);
        await settle();
    }

    beforeEach(() => {
        configurePortalPage(PortalResultDetailComponent, createSessionStub());
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(PortalResultDetailComponent);
        el = fixture.nativeElement;
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:onizleme');
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    });

    afterEach(() => {
        http.verify();
        fixture.destroy();
        vi.restoreAllMocks();
    });

    it('lab sonucu: hekim notu, değerler, referans ve yalnız aralık dışına işaret, sonuç metni ve dosya', async () => {
        await open('lab', 'l1');
        http.expectOne(url(`${base}/lab/l1`)).flush(LAB);
        await settle();

        expect(el.querySelector('h1')!.textContent).toContain('Hemogram');
        expect(el.querySelector('[data-testid=result-meta]')!.textContent).toContain('01.12.2026 · Merkez');
        expect(el.querySelector('[data-testid=result-owner-note]')!.textContent).toContain('İki hafta sonra kontrole gelin.');

        const values = Array.from(el.querySelectorAll('[data-testid=result-value]'));

        expect(values).toHaveLength(2);
        expect(values[0].textContent).toContain('18,4');
        expect(values[0].textContent).toContain('Referans: 12 – 17 g/dL');
        expect(values[0].querySelector('[data-testid=result-flag]')!.textContent).toContain('Yüksek');
        expect(values[0].classList).toContain('portal-row--attention');
        expect(values[1].querySelector('[data-testid=result-flag]')).toBeNull();
        expect(el.textContent).toContain('tek başına tanı değildir');
        expect(el.querySelector('[data-testid=result-text]')!.textContent).toContain('Hafif yükseklik.');

        const file = el.querySelector('[data-testid=result-file]')!;

        expect(file.textContent).toContain('hemogram.pdf');
        expect(file.textContent).toContain('244 KB');
        // PDF önizlenmez; içerik yalnız "Aç" / "İndir" ile alınır.
        http.expectNone(url(`${base}/lab/l1/files/f1/content`));
    });

    it('görüntüleme: tür başlığı, not yoksa not kartı yok; görüntü Bearer ile alınıp önizlenir', async () => {
        await open('imaging', 'i1');
        http.expectOne(url(`${base}/imaging/i1`)).flush(IMAGING);
        await settle();

        expect(el.querySelector('h1')!.textContent).toContain('Röntgen');
        expect(el.textContent).toContain('Görüntüleme');
        expect(el.querySelector('[data-testid=result-owner-note]')).toBeNull();
        expect(el.querySelector('[data-testid=result-values]')).toBeNull();

        http.expectOne(url(`${base}/imaging/i1/files/f2/content`)).flush(new Blob(['x'], { type: 'image/jpeg' }));
        await settle();

        const img = el.querySelector<HTMLImageElement>('[data-testid=result-file] img')!;

        expect(img.getAttribute('src')).toBe('blob:onizleme');
        expect(img.alt).toBe('Röntgen: toraks.jpg');
        expect(el.querySelector('[data-testid=result-file]')!.textContent).toContain('2,3 MB');
    });

    it('paylaşımı kaldırılmış sonuç (404) anlaşılır metinle', async () => {
        await open('lab', 'l1');
        http.expectOne(url(`${base}/lab/l1`)).flush({ status: 404, extensions: { code: PORTAL_ERROR_CODES.resultNotFound } }, { status: 404, statusText: 'Not Found' });
        await settle();

        expect(el.textContent).toContain(PORTAL_ERROR_MESSAGES[PORTAL_ERROR_CODES.resultNotFound]);
    });

    it('bilinmeyen tür istek atmadan bulunamadı der', async () => {
        await open('xray', 'l1');

        expect(el.textContent).toContain(PORTAL_ERROR_MESSAGES[PORTAL_ERROR_CODES.resultNotFound]);
        expect(el.querySelector('button')).toBeNull();
    });

    it('referans metni tek uçlu ve aralıksız değerde', () => {
        const line = { parameterName: 'X', value: 1, unit: 'U/L', referenceLow: null, referenceHigh: null, flag: null } as const;

        expect(referenceText({ ...line, referenceLow: 5 })).toBe('≥ 5 U/L');
        expect(referenceText({ ...line, referenceHigh: 40.5 })).toBe('≤ 40,5 U/L');
        expect(referenceText(line)).toBe('');
    });
});
