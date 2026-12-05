import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import type { PetVaccinationCardVm } from '@/app/entities/printout/models/printout.model';
import { PrintoutsService } from '@/app/entities/printout/services/printouts.service';
import { VaccinationCardPocketPrintComponent } from './vaccination-card-pocket-print.component';

const header = { clinicName: 'Çınaraltı', infoLine: '', phone: null, accentColor: '#2f6f5e', logoUrl: null };
const pet = { name: 'Karamel', speciesName: 'Köpek', breed: '—', gender: 'Male', birthDate: null, weight: '—', microchipNumber: '—', isNeutered: 'Hayır', clientName: 'Selin Kaya' } as PetDetailVm;
const item = (id: string, vaccineName: string, over: Partial<PetVaccinationCardVm['applied'][number]> = {}) => ({ id, vaccineName, appliedAtUtc: null, dueAtUtc: null, lotNumber: null, route: null, site: null, ...over });

describe('VaccinationCardPocketPrintComponent', () => {
    let fixture: ComponentFixture<VaccinationCardPocketPrintComponent>;
    let getPrintHeader: ReturnType<typeof vi.fn>;

    function open(card: PetVaccinationCardVm, clinicId: string | null = null): HTMLElement {
        TestBed.inject(PrintoutsService).getVaccinationCard = vi.fn().mockReturnValue(of(card));
        fixture = TestBed.createComponent(VaccinationCardPocketPrintComponent);
        fixture.componentRef.setInput('petId', 'p1');
        fixture.componentRef.setInput('clinicId', clinicId);
        fixture.detectChanges();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="vaccination-card-print"]')!.click();
        fixture.detectChanges();

        return document.querySelector<HTMLElement>('[data-testid="pocket-doc"]')!;
    }

    beforeEach(async () => {
        getPrintHeader = vi.fn().mockReturnValue(of(header));
        await TestBed.configureTestingModule({
            imports: [VaccinationCardPocketPrintComponent],
            providers: [
                { provide: PrintoutsService, useValue: { getPrintHeader, getVaccinationCard: vi.fn() } },
                { provide: PetsService, useValue: { getPetById: vi.fn().mockReturnValue(of(pet)) } },
                { provide: AuthService, useValue: { getClinicId: () => 'active' } }
            ]
        }).compileComponents();
    });

    afterEach(() => fixture?.destroy());

    it('sıradaki aşı büyük kutuda, sonrakiler yanında; yapılanlar zaman çizgisinde', () => {
        const doc = open({
            applied: [item('a1', 'Kuduz', { appliedAtUtc: '2026-12-06T08:00:00Z', lotNumber: 'RB2610-03', route: 'Subcutaneous' })],
            upcoming: [item('u1', 'Bronşin (KC)', { dueAtUtc: '2099-12-20T08:00:00Z' }), item('u2', 'Karma', { dueAtUtc: '2099-12-27T08:00:00Z' })],
            signatory: null
        });

        expect(getPrintHeader).toHaveBeenCalledWith('active');
        expect(doc.querySelector('[data-testid="pocket-next-vaccine"]')?.textContent).toContain('Bronşin (KC)');
        expect(doc.querySelector('[data-testid="pocket-next-vaccine"] .m')?.textContent).toBe('Aralık 2099');
        expect(doc.querySelector('[data-testid="pocket-next-vaccine"] .overdue')).toBeNull();
        expect(doc.querySelector('.later')?.textContent).toContain('27.12.2099');
        expect(doc.querySelector('[data-testid="pocket-vaccine-timeline"]')?.textContent).toContain('Parti RB2610-03 · Deri altı (SC)');
        expect(doc.querySelector('[data-testid="pocket-signature"] b')?.textContent).toBe('');
    });

    it('gecikmiş aşı notu; aşı yoksa boş durum', () => {
        const doc = open({ applied: [], upcoming: [item('u1', 'Kuduz', { dueAtUtc: '2020-01-10T08:00:00Z' })], signatory: null }, 'c9');

        expect(getPrintHeader).toHaveBeenCalledWith('c9');
        expect(doc.querySelector('.overdue')?.textContent).toContain('Tarihi geçti');
        expect(doc.textContent).toContain('Henüz kayıtlı aşı yok.');
    });
});
