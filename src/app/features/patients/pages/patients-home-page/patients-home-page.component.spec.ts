import { BreedsService } from '@/app/entities/breed/services/breeds.service';
import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { PatientSearchService, type PatientSearchResultVm } from '@/app/features/patients/services/patient-search.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { SpeciesService } from '@/app/entities/species/services/species.service';
import { PatientsHomePageComponent } from './patients-home-page.component';

const PAMUK = { petId: 'p1', petName: 'Pamuk', summary: 'Kedi · Tekir', microchip: '985', clientId: 'c1', ownerName: 'Ali Veli', ownerPhone: '+90 532 123 45 67', deceased: false };

describe('PatientsHomePageComponent (arama-öncelikli Hastalar girişi)', () => {
    let claims: Set<string>;
    let mutationBlocked: boolean;
    let search: Mock;

    const configure = () =>
        TestBed.configureTestingModule({
            imports: [PatientsHomePageComponent],
            providers: [
                provideRouter([{ path: 'panel/patients', component: PatientsHomePageComponent }]),
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c), getClinicId: () => 'cl', getUserId: () => 'u1' } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => mutationBlocked } },
                { provide: PatientSearchService, useValue: { search } },
                { provide: VisitsService, useValue: { getVeterinarians: () => ({ subscribe: () => undefined }) } },
                { provide: ClientsService, useValue: {} },
                { provide: PetsService, useValue: {} },
                { provide: SpeciesService, useValue: { getSpeciesList: () => of([]) } },
                { provide: BreedsService, useValue: { getBreedList: () => of([]) } }
            ]
        });

    const create = () => {
        configure();
        const fixture = TestBed.createComponent(PatientsHomePageComponent);

        fixture.detectChanges();

        return fixture;
    };

    const typeAndSearch = (fixture: ReturnType<typeof create>, text: string) => {
        fixture.componentInstance.term.set(text);
        fixture.componentInstance.onSearch();
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    beforeEach(() => {
        claims = new Set(['Clients.Read', 'Pets.Read', 'Clients.Create', 'Pets.Create', 'Visits.Create', 'Examinations.Create', 'Appointments.Create']);
        mutationBlocked = false;
        search = vi
            .fn()
            .mockName('search')
            .mockReturnValue(of({ patients: [PAMUK], owners: [], failedKinds: [] } satisfies PatientSearchResultVm));
    });

    it('açılışta "Müşteri ve Hasta" başlığı altında önce arama kutusu görünür; tablo yoktur ve arama yapılmaz', () => {
        const el: HTMLElement = create().nativeElement;

        expect(el.querySelector('h1')?.textContent).toBe('Müşteri ve Hasta');
        expect(el.querySelector('input#patientSearch')).not.toBeNull();
        expect(el.querySelector('table')).toBeNull();
        expect(search).not.toHaveBeenCalled();
        expect(el.textContent).toContain('Tümünü listele');
    });

    it('sonuç hayvan ve sahibi birlikte gösterir; satırda Geldi, Muayene başlat ve Randevu al vardır', () => {
        const el = typeAndSearch(create(), 'pamuk');

        expect(search).toHaveBeenCalledWith('pamuk');
        const row = el.querySelector('.patient-row') as HTMLElement;

        expect(row.textContent).toContain('Pamuk');
        expect(row.textContent).toContain('Müşteri: Ali Veli');
        expect(row.textContent).toContain('Mikroçip: 985');
        const labels = Array.from(row.querySelectorAll('a,button')).map((e) => e.textContent?.trim());

        expect(labels).toContain('Geldi');
        const exam = Array.from(row.querySelectorAll('a')).find((a) => a.textContent?.includes('Muayene başlat'))!;

        expect(exam.getAttribute('href')).toContain('/panel/examinations/new');
        expect(exam.getAttribute('href')).toContain('petId=p1');
        expect(exam.getAttribute('href')).toContain('clientId=c1');
        expect(labels).toContain('Randevu al');
    });

    it('vefat eden hayvan rozetle ayrışır; satırda Geldi, Muayene başlat ve Randevu al yoktur', () => {
        search.mockReturnValue(of({ patients: [{ ...PAMUK, deceased: true }], owners: [], failedKinds: [] }));
        const row = typeAndSearch(create(), 'pamuk').querySelector('.patient-row') as HTMLElement;

        expect(row.querySelector('[data-testid="patient-deceased"]')?.textContent).toContain('Vefat');
        expect(row.textContent).not.toContain('Geldi');
        expect(row.textContent).not.toContain('Muayene başlat');
        expect(row.textContent).not.toContain('Randevu al');
    });

    it('yetkisiz eylem satırda görünmez; salt okunur modda eylemler gizlenir', () => {
        claims.delete('Visits.Create');
        claims.delete('Appointments.Create');
        let row = typeAndSearch(create(), 'pamuk').querySelector('.patient-row') as HTMLElement;

        expect(row.textContent).not.toContain('Geldi');
        expect(row.textContent).not.toContain('Randevu al');
        expect(row.textContent).toContain('Muayene başlat');
        TestBed.resetTestingModule();
        mutationBlocked = true;
        row = typeAndSearch(create(), 'pamuk').querySelector('.patient-row') as HTMLElement;
        expect(row.textContent).not.toContain('Muayene başlat');
    });

    it('sonuç yoksa mesaj ve öne çıkan Yeni kayıt eylemi görünür', () => {
        search.mockReturnValue(of({ patients: [], owners: [], failedKinds: [] }));
        const fixture = create();
        const el = typeAndSearch(fixture, 'zzz');

        expect(el.textContent).toContain('için sonuç bulunamadı');
        expect(el.textContent).toContain('Yeni kayıt: müşteri ve hasta');
        expect(fixture.componentInstance.noResults()).toBe(true);
    });

    it('sonuç varken de Yeni kayıt aramanın altında ikincil olarak durur; kayıt izni yoksa yoktur', () => {
        let fixture = create();

        expect(typeAndSearch(fixture, 'pamuk').textContent).toContain('Yeni kayıt: müşteri ve hasta');
        expect(fixture.componentInstance.noResults()).toBe(false);
        TestBed.resetTestingModule();
        claims.delete('Clients.Create');
        fixture = create();
        expect(typeAndSearch(fixture, 'pamuk').textContent).not.toContain('Yeni kayıt');
    });

    it('hayvanı olmayan sahip satırında Yeni hayvan eylemi vardır', () => {
        search.mockReturnValue(of({ patients: [], owners: [{ clientId: 'c9', name: 'Veli Can', phone: '0532' }], failedKinds: [] }));
        const el = typeAndSearch(create(), 'veli');
        const row = el.querySelector('.owner-row') as HTMLElement;

        expect(row.textContent).toContain('Veli Can');
        const link = Array.from(row.querySelectorAll('a')).find((a) => a.textContent?.includes('Yeni hasta'))!;

        expect(link.getAttribute('href')).toContain('/panel/pets/new');
        expect(link.getAttribute('href')).toContain('clientId=c9');
    });

    it('global aramadan gelen metin aranır, istenirse Yeni kayıt formu açık gelir; sorgu adresten temizlenir', async () => {
        search.mockReturnValue(of({ patients: [], owners: [], failedKinds: [] }));
        configure();
        const harness = await RouterTestingHarness.create();
        const page = await harness.navigateByUrl('/panel/patients?search=zzz&register=1', PatientsHomePageComponent);

        await harness.fixture.whenStable();
        expect(search).toHaveBeenCalledWith('zzz');
        expect(page.term()).toBe('zzz');
        expect(page.registering()).toBe(true);
        expect(TestBed.inject(Router).url).toBe('/panel/patients');
    });

    it('kayıt izni yoksa global aramadan gelen Yeni kayıt isteği formu açmaz, yalnız arar', async () => {
        claims.delete('Pets.Create');
        configure();
        const harness = await RouterTestingHarness.create();
        const page = await harness.navigateByUrl('/panel/patients?search=pamuk&register=1', PatientsHomePageComponent);

        expect(search).toHaveBeenCalledWith('pamuk');
        expect(page.registering()).toBe(false);
    });

    it('arama hatasında uyarı gösterilir; kısa terimde arama yapılmaz', () => {
        search.mockReturnValue(throwError(() => new Error('x')));
        const fixture = create();

        expect(typeAndSearch(fixture, 'pa').querySelector('[role="alert"]')?.textContent).toContain('Arama yapılamadı');
        search.mockClear();
        typeAndSearch(fixture, 'p');
        expect(search).not.toHaveBeenCalled();
        expect(fixture.componentInstance.status()).toBe('idle');
    });
});
