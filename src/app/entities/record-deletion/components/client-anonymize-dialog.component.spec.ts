import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ClientAnonymizationPreviewVm } from '@/app/entities/record-deletion/models/record-deletion.model';
import { RecordDeletionService } from '@/app/entities/record-deletion/services/record-deletion.service';
import { ANONYMIZATION_RESPONSE_TEMPLATE, ClientAnonymizeDialogComponent } from './client-anonymize-dialog.component';

const PREVIEW: ClientAnonymizationPreviewVm = {
    clientId: 'c1',
    fullName: 'Ayşe Yılmaz',
    isAnonymized: false,
    canAnonymize: true,
    blocked: null,
    petCount: 2,
    clinicalRecordCount: 7,
    financialRecordCount: 3,
    eDocumentCount: 1,
    activePortalLinkCount: 1,
    openDataRequests: [{ id: 'r1', type: 'Erasure', dueAtUtc: '2026-12-29T09:00:00Z' }],
    rowVersion: 'AAAAAAAAB9E='
};

/** Süreç denetimi bulgu 54 / ADR-055: iki adımlı KVKK anonimleştirme. */
describe('ClientAnonymizeDialogComponent', () => {
    let fixture: ComponentFixture<ClientAnonymizeDialogComponent>;
    let preview: Mock;
    let anonymize: Mock;
    let canManagePortal = true;

    const create = (dataRequestId: string | null = null) => {
        TestBed.configureTestingModule({
            imports: [ClientAnonymizeDialogComponent],
            providers: [
                provideRouter([]),
                { provide: RecordDeletionService, useValue: { anonymizationPreview: preview, anonymize } },
                { provide: AuthService, useValue: { hasOperationClaim: () => canManagePortal } }
            ]
        });
        fixture = TestBed.createComponent(ClientAnonymizeDialogComponent);
        fixture.componentRef.setInput('clientId', 'c1');
        fixture.componentRef.setInput('dataRequestId', dataRequestId);
        fixture.componentInstance.visible.set(true);
        fixture.detectChanges();

        return fixture.componentInstance;
    };

    const q = (testId: string) => document.body.querySelector(`[data-testid="${testId}"]`);

    beforeEach(() => {
        preview = vi.fn().mockName('anonymizationPreview').mockReturnValue(of(PREVIEW));
        anonymize = vi.fn().mockName('anonymize').mockReturnValue(of(void 0));
        canManagePortal = true;
    });

    afterEach(() => fixture?.destroy());

    it('birinci adım silinen ve saklanan kümeleri sayılarla gösterir; açık silme talebi seçili gelir', () => {
        const c = create();

        const step = (q('anonymize-step-1')?.parentElement?.textContent ?? '').replace(/\s+/g, ' ');

        expect(step).toContain('Ayşe Yılmaz ve 2 hayvanının');
        expect(step).toContain('7 klinik kayıt');
        expect(step).toContain('3 ücret ve ödeme kaydı');
        expect(c.requestId()).toBe('r1');
        expect(c.responseNote()).toBe(ANONYMIZATION_RESPONSE_TEMPLATE);
    });

    it('ikinci adımda ad yazılmadan gönderilmez; ad Türkçe büyük/küçük harf duyarsız eşleşince talep ve not ile gider', () => {
        const c = create();
        const done = vi.fn().mockName('anonymized');

        c.anonymized.subscribe(done);
        c.step.set(2);
        fixture.detectChanges();
        expect((q('anonymize-submit') as HTMLButtonElement).disabled).toBe(true);

        c.confirmation.set('  AYŞE   YILMAZ ');
        fixture.detectChanges();
        expect(c.nameMatches()).toBe(true);
        c.submit();

        expect(anonymize).toHaveBeenCalledWith('c1', {
            confirmationName: '  AYŞE   YILMAZ ',
            rowVersion: PREVIEW.rowVersion,
            dataRequestId: 'r1',
            responseNote: ANONYMIZATION_RESPONSE_TEMPLATE
        });
        expect(done).toHaveBeenCalledTimes(1);
    });

    it('açık iş varsa devam edilemez; gelen kutusu yetkisi yoksa talep gönderilmez', () => {
        canManagePortal = false;
        preview.mockReturnValue(
            of({ ...PREVIEW, canAnonymize: false, blocked: { reasons: ['OpenAccount'], activeHospitalizationCount: 0, openVisitCount: 0, futureAppointmentCount: 0 } })
        );
        const c = create('r1');

        expect(q('anonymize-blocked')).not.toBeNull();
        expect(c.canContinue()).toBe(false);
        expect(c.requestId()).toBeNull();
    });
});
