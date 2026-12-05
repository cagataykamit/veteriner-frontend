import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import type { PrescriptionDetailVm } from '@/app/entities/prescription/models/prescription-vm.model';
import { PrintoutsService } from '@/app/entities/printout/services/printouts.service';
import { PrescriptionPocketPrintComponent } from './prescription-pocket-print.component';

const header = { clinicName: 'Çınaraltı Veteriner Kliniği', infoLine: 'Çankaya / Ankara · 0 (312) 000 24 24', phone: '0 (312) 000 24 24', accentColor: '#2f6f5e', logoUrl: null };
const pet = { name: 'Karamel', speciesName: 'Köpek', breed: 'Golden Retriever', gender: 'Male', birthDate: null, weight: '—', microchipNumber: '—', isNeutered: 'Hayır', clientName: 'Selin Kaya' } as PetDetailVm;

const prescription = (over: Partial<PrescriptionDetailVm> = {}): PrescriptionDetailVm =>
    ({
        id: 'r1',
        clinicId: 'c1',
        petId: 'p1',
        petName: 'Karamel',
        prescribedAtUtc: '2026-12-06T08:00:00Z',
        title: 'Sol dış kulak iltihabı tedavisi',
        content: '—',
        notes: 'Kulağa su kaçırmayın.',
        followUpDateUtc: '2026-12-16T09:00:00Z',
        items: [
            { id: 'i1', name: 'Kulak damlası', productId: null, instructions: 'Günde 2 kez, 7 gün.', quantity: 1, dose: '4 damla', unit: 'şişe', lotNumber: 'GBK-1' },
            { id: 'i2', name: 'Meloksikam', productId: null, instructions: '', quantity: null, dose: '', unit: '', lotNumber: '' }
        ],
        hbs: null,
        isCancelled: false,
        documentNumber: 'R-261206-3F9A2C',
        prescribedBy: { name: 'Deniz Arslan', title: 'Vet. Hek.', diplomaNumber: '12345', chamberRegistrationNumber: 'ANK-77' },
        ...over
    }) as PrescriptionDetailVm;

describe('PrescriptionPocketPrintComponent', () => {
    let fixture: ComponentFixture<PrescriptionPocketPrintComponent>;
    let getPrintHeader: ReturnType<typeof vi.fn>;

    function open(vm: PrescriptionDetailVm): HTMLElement {
        fixture = TestBed.createComponent(PrescriptionPocketPrintComponent);
        fixture.componentRef.setInput('prescription', vm);
        fixture.detectChanges();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="prescription-print"]')!.click();
        fixture.detectChanges();

        return document.querySelector<HTMLElement>('[data-testid="pocket-doc"]')!;
    }

    beforeEach(async () => {
        getPrintHeader = vi.fn().mockReturnValue(of(header));
        await TestBed.configureTestingModule({
            imports: [PrescriptionPocketPrintComponent],
            providers: [
                { provide: PrintoutsService, useValue: { getPrintHeader } },
                { provide: PetsService, useValue: { getPetById: vi.fn().mockReturnValue(of(pet)) } },
                { provide: AuthService, useValue: { getClinicId: () => 'active' } }
            ]
        }).compileComponents();
    });

    afterEach(() => fixture?.destroy());

    it('ilaç kartları, belge no, imza ve kontrol günü basılır', () => {
        const doc = open(prescription());
        const text = doc.textContent ?? '';

        expect(getPrintHeader).toHaveBeenCalledWith('c1');
        expect(text).toContain("Karamel'in ilaçları");
        expect(text).toContain('No: R-261206-3F9A2C');
        expect(doc.querySelectorAll('[data-testid="pocket-med"]').length).toBe(2);
        expect(doc.querySelector('.med-meta')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Doz: 4 damla · Miktar: 1 şişe · Parti no: GBK-1');
        expect(text).toContain('Unutmayın:');
        expect(doc.querySelector('[data-testid="pocket-follow-up"]')?.textContent).toContain('Kontrol günü · Çarşamba');
        expect(doc.querySelector('[data-testid="pocket-signature"]')?.textContent).toContain('Vet. Hek. Deniz Arslan');
        expect(doc.querySelector('[data-testid="pocket-signature"]')?.textContent).toContain('Diploma no: 12345 · Oda sicil no: ANK-77');
        expect(doc.querySelector('[data-testid="pocket-e-recete-note"]')).toBeNull();
    });

    it('HBS e-Reçete numarası girilmişse imzanın altında bilgilendirme notuyla basılır', () => {
        const doc = open(prescription({ hbs: { status: 'Entered', referenceNumber: '41526378', notRequiredReason: null, markedAtUtc: null, markedByName: null, isTracked: true } }));

        expect(doc.querySelector('[data-testid="pocket-signature"]')?.textContent).toContain('e-Reçete no: 41526378');
        expect(doc.querySelector('[data-testid="pocket-e-recete-note"]')?.textContent).toBe("Bu belge bilgilendirme amaçlıdır; resmî e-reçete HBS'dedir.");
    });

    it('eski kayıtta imza adsız kalır, kontrol günü yoksa kutu basılmaz', () => {
        const doc = open(prescription({ prescribedBy: null, followUpDateUtc: null, documentNumber: null }));

        expect(doc.querySelector('[data-testid="pocket-signature"] b')?.textContent).toBe('');
        expect(doc.querySelector('[data-testid="pocket-follow-up"]')).toBeNull();
        expect(doc.querySelector('[data-testid="pocket-doc-number"]')).toBeNull();
    });
});
