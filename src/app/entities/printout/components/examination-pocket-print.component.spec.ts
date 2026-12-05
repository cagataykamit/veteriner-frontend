import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ExaminationDetailVm, ExaminationRelatedSummaryVm } from '@/app/entities/examination/models/examination-vm.model';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { PrintoutsService } from '@/app/entities/printout/services/printouts.service';
import { ExaminationPocketPrintComponent } from './examination-pocket-print.component';

const header = { clinicName: 'Çınaraltı', infoLine: '', phone: '0 (312) 000 24 24', accentColor: '#2f6f5e', logoUrl: null };
const pet = { name: 'Karamel', speciesName: 'Köpek', breed: '—', gender: 'Male', birthDate: null, weight: '—', microchipNumber: '—', isNeutered: 'Hayır', clientName: 'Selin Kaya' } as PetDetailVm;
const summary = {
    treatments: [{ id: 't1', treatmentDateUtc: null, clinicId: null, clinicName: null, title: 'Kulak temizliği', followUpDateUtc: '2026-12-16T09:00:00Z' }],
    prescriptions: [],
    labResults: [],
    hospitalizations: [],
    vaccinations: [],
    imaging: []
} as unknown as ExaminationRelatedSummaryVm;
const exam = {
    id: 'e1',
    clinicId: 'c1',
    petId: 'p1',
    petName: 'Karamel',
    examinedAtUtc: '2020-01-10T07:42:00Z',
    visitReason: 'Üç gündür kulağını kaşıyor.',
    anamnesis: 'Geçen yaz da benzer şikâyet olmuş.',
    findings: 'Sol dış kulak yolunda kızarıklık.',
    assessment: 'Sol otitis eksterna.',
    plan: 'Kulak damlası 7 gün.',
    notes: 'İç not: sahibi ödemeyi geciktiriyor.',
    weightKg: 28.6,
    temperatureC: 38.9,
    heartRateBpm: null,
    respiratoryRatePerMin: null,
    documentNumber: 'M-200110-E1E1E1',
    signatory: { name: 'Deniz Arslan', title: null, diplomaNumber: null, chamberRegistrationNumber: null }
} as ExaminationDetailVm;

describe('ExaminationPocketPrintComponent', () => {
    let fixture: ComponentFixture<ExaminationPocketPrintComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ExaminationPocketPrintComponent],
            providers: [
                { provide: PrintoutsService, useValue: { getPrintHeader: vi.fn().mockReturnValue(of(header)) } },
                { provide: PetsService, useValue: { getPetById: vi.fn().mockReturnValue(of(pet)) } },
                { provide: ExaminationsService, useValue: { getExaminationRelatedSummary: vi.fn().mockReturnValue(of(summary)) } },
                { provide: AuthService, useValue: { getClinicId: () => 'active' } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(ExaminationPocketPrintComponent);
        fixture.componentRef.setInput('examination', exam);
        fixture.detectChanges();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="examination-print"]')!.click();
        fixture.detectChanges();
    });

    afterEach(() => fixture.destroy());

    it('anamnez, bulgular, tanı, yapılanlar ve kontrol günü basılır; iç not basılmaz', () => {
        const doc = document.querySelector<HTMLElement>('[data-testid="pocket-doc"]')!;
        const text = doc.textContent ?? '';

        expect(doc.querySelector('h1')?.textContent?.trim()).toBe('Muayene özetiKaramel');
        expect(doc.querySelector('[data-testid="pocket-anamnesis"]')?.textContent).toContain('Geçen yaz da benzer şikâyet olmuş.');
        expect(text).toContain('Sol otitis eksterna.');
        expect(doc.querySelectorAll('.vit div').length).toBe(2);
        expect(doc.querySelector('.done')?.textContent).toContain('Kulak temizliği');
        expect(doc.querySelector('[data-testid="pocket-follow-up"]')?.textContent).toContain('Randevu için: 0 (312) 000 24 24');
        expect(text).toContain('No: M-200110-E1E1E1');
        expect(text).not.toContain('İç not');
    });
});
