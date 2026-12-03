import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { PORTAL_ERROR_CODES, PORTAL_ERROR_MESSAGES } from '@portal/app/core/errors/portal-errors';
import { buttonByText } from '@portal/app/testing/portal-testing';
import {
    configurePortalPage,
    createSessionStub,
    LINK_MERKEZ,
    PET_BONCUK_DETAIL,
    PET_PAMUK_DETAIL,
    url,
    VACCINATIONS_BONCUK,
    VACCINATIONS_PAMUK
} from '@portal/app/testing/portal-fixtures';
import { PortalPetDetailComponent } from './portal-pet-detail.component';

describe('PortalPetDetailComponent (hayvan detayı ve aşılar)', () => {
    let fixture: ComponentFixture<PortalPetDetailComponent>;
    let el: HTMLElement;
    let http: HttpTestingController;

    async function settle(): Promise<void> {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    async function open(petId: string): Promise<void> {
        fixture.componentRef.setInput('petId', petId);
        await settle();
    }

    const petUrl = (petId: string) => url(`links/${LINK_MERKEZ.linkId}/pets/${petId}`);

    beforeEach(() => {
        configurePortalPage(PortalPetDetailComponent, createSessionStub());
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(PortalPetDetailComponent);
        el = fixture.nativeElement;
    });

    afterEach(() => {
        // Bakım talimatı isteği her açılışta gider; ona özel test kendisi yanıtlar (süreç denetimi bulgu 41).
        http.match((r) => r.url.endsWith('/care-instructions')).filter((r) => !r.cancelled).forEach((r) => r.flush([]));
        // Sonuç listesi de her açılışta gider (PORTAL-012); ona özel testler kendisi yanıtlar.
        http.match((r) => r.url.endsWith('/results')).filter((r) => !r.cancelled).forEach((r) => r.flush([]));
        http.verify();
        fixture.destroy();
    });

    it('bakım talimatlarını gösterir; bilinmeyen kısırlaştırma satırı yazılmaz (bulgu 2, 41)', async () => {
        await open(PET_PAMUK_DETAIL.petId);

        http.expectOne(petUrl(PET_PAMUK_DETAIL.petId)).flush({ ...PET_PAMUK_DETAIL, isNeutered: null });
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).flush(VACCINATIONS_PAMUK);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/care-instructions`).flush([
            {
                id: 'c1',
                text: 'Günde iki kez yara bakımı',
                createdAtUtc: '2026-11-28T09:00:00Z',
                updatedAtUtc: null,
                hospitalizationAdmittedAtUtc: '2026-11-26T09:00:00Z',
                hospitalizationDischargedAtUtc: '2026-11-28T09:00:00Z'
            }
        ]);
        await settle();

        const care = el.querySelector('[data-testid=pet-care-instructions]')!.textContent!;

        expect(care).toContain('Günde iki kez yara bakımı');
        expect(care).toContain('Taburcu: 28.11.2026');
        expect(el.querySelector('.portal-dl')!.textContent).not.toContain('Kısırlaştırılmış');
    });

    it('hekimin paylaştığı sonuçlar en yeni önce, detay bağlantısıyla listelenir (PORTAL-012)', async () => {
        await open(PET_PAMUK_DETAIL.petId);

        http.expectOne(petUrl(PET_PAMUK_DETAIL.petId)).flush(PET_PAMUK_DETAIL);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).flush(VACCINATIONS_PAMUK);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/results`).flush([
            { resultId: 'i1', kind: 'Imaging', dateUtc: '2026-12-02T09:00:00Z', title: 'Röntgen', modality: 'XRay', outOfRangeCount: 0, fileCount: 2, hasOwnerNote: false, sharedAtUtc: '2026-12-02T10:00:00Z' },
            { resultId: 'l1', kind: 'Lab', dateUtc: '2026-12-01T09:00:00Z', title: 'Hemogram', modality: null, outOfRangeCount: 1, fileCount: 0, hasOwnerNote: true, sharedAtUtc: '2026-12-01T10:00:00Z' }
        ]);
        await settle();

        const rows = Array.from(el.querySelectorAll<HTMLAnchorElement>('[data-testid=pet-result]'));

        expect(rows.map((a) => a.getAttribute('href'))).toEqual([`/pets/${PET_PAMUK_DETAIL.petId}/results/imaging/i1`, `/pets/${PET_PAMUK_DETAIL.petId}/results/lab/l1`]);
        expect(rows[0].textContent).toContain('Görüntüleme · 02.12.2026');
        expect(rows[0].textContent).toContain('2 dosya');
        expect(rows[1].textContent).toContain('1 değer aralık dışı');
        expect(rows[1].textContent).toContain('Hekim notu var');
        expect(rows[1].classList).toContain('portal-tile--attention');
    });

    it('paylaşılan sonuç yoksa açıklayıcı boş metin', async () => {
        await open(PET_PAMUK_DETAIL.petId);

        http.expectOne(petUrl(PET_PAMUK_DETAIL.petId)).flush(PET_PAMUK_DETAIL);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).flush(VACCINATIONS_PAMUK);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/results`).flush([]);
        await settle();

        expect(el.querySelector('[data-testid=pet-results]')!.textContent).toContain('Henüz paylaşılan sonuç yok');
    });

    it('temel bilgileri Türkçe biçimle gösterir; boş alan satırı yazılmaz', async () => {
        await open(PET_PAMUK_DETAIL.petId);
        expect(el.querySelector('portal-skeleton')).not.toBeNull();

        http.expectOne(petUrl(PET_PAMUK_DETAIL.petId)).flush(PET_PAMUK_DETAIL);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).flush(VACCINATIONS_PAMUK);
        await settle();

        const info = el.querySelector('.portal-dl')!.textContent!;

        expect(el.querySelector('h1')?.textContent).toContain('Pamuk');
        expect(info).toContain('Dişi');
        expect(info).toContain('01.03.2022');
        expect(info).toContain('4,2 kg');
        expect(info).toContain('Kısırlaştırılmış');
        expect(info).toContain('Evet');
    });

    it('gecikmiş aşı sunucunun isOverdue alanına göre işaretlenir; geçmiş durumlarıyla listelenir', async () => {
        await open(PET_PAMUK_DETAIL.petId);
        http.expectOne(petUrl(PET_PAMUK_DETAIL.petId)).flush(PET_PAMUK_DETAIL);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).flush(VACCINATIONS_PAMUK);
        await settle();

        const upcoming = el.querySelectorAll('[data-testid=pet-upcoming] li');

        expect(upcoming.length).toBe(2);
        expect(upcoming[0].querySelector('[data-testid=overdue-badge]')?.textContent).toContain('Gecikmiş');
        expect(upcoming[0].textContent).toContain('Vadesi geçti: 13.10.2026');
        expect(upcoming[1].querySelector('[data-testid=overdue-badge]')).toBeNull();
        expect(upcoming[1].textContent).toContain('Vade: 05.11.2026');

        const history = el.querySelector('[data-testid=pet-history]')!.textContent!;

        expect(history).toContain('İptal edildi');
        expect(history).toContain('Uygulandı');
        expect(history).toContain('Uygulama: 16.09.2026');
    });

    it('vefat eden hayvanda sade not; yaklaşan aşı bölümü ve gecikme işareti yok, geçmiş görünür', async () => {
        await open(PET_BONCUK_DETAIL.petId);
        http.expectOne(petUrl(PET_BONCUK_DETAIL.petId)).flush(PET_BONCUK_DETAIL);
        http.expectOne(`${petUrl(PET_BONCUK_DETAIL.petId)}/vaccinations`).flush(VACCINATIONS_BONCUK);
        await settle();

        expect(el.querySelector('[data-testid=pet-memorial]')?.textContent).toContain('Vefat etti');
        expect(el.textContent).not.toContain('Yaklaşan aşılar');
        expect(el.querySelector('[data-testid=overdue-badge]')).toBeNull();
        expect(el.querySelector('[data-testid=pet-history]')?.textContent).toContain('Kuduz');
    });

    it('aşı kaydı yoksa boş durum metinleri', async () => {
        await open(PET_PAMUK_DETAIL.petId);
        http.expectOne(petUrl(PET_PAMUK_DETAIL.petId)).flush(PET_PAMUK_DETAIL);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).flush({ history: [], upcoming: [] });
        await settle();

        expect(el.textContent).toContain('Planlanmış aşı yok.');
        expect(el.textContent).toContain('Henüz aşı kaydı yok.');
    });

    it('başka müşterinin hayvanı (404) sözleşme mesajıyla; aşı hatası ayrı tekrar denenir', async () => {
        await open('baska');
        http.expectOne(petUrl('baska')).flush({ status: 404, extensions: { code: PORTAL_ERROR_CODES.petNotFound } }, { status: 404, statusText: 'Not Found' });
        http.expectOne(`${petUrl('baska')}/vaccinations`).flush(null, { status: 404, statusText: 'Not Found' });
        await settle();

        expect(el.textContent).toContain(PORTAL_ERROR_MESSAGES[PORTAL_ERROR_CODES.petNotFound]);

        await open(PET_PAMUK_DETAIL.petId);
        http.expectOne(petUrl(PET_PAMUK_DETAIL.petId)).flush(PET_PAMUK_DETAIL);
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).error(new ProgressEvent('error'));
        await settle();

        expect(el.textContent).toContain('Sunucuya ulaşılamadı');
        buttonByText(el, 'Tekrar dene')!.click();
        await settle();
        http.expectOne(`${petUrl(PET_PAMUK_DETAIL.petId)}/vaccinations`).flush(VACCINATIONS_PAMUK);
        await settle();

        expect(el.querySelectorAll('[data-testid=pet-upcoming] li').length).toBe(2);
    });
});
