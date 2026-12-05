import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject, of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { PrintoutsService } from '@/app/entities/printout/services/printouts.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { PrescriptionDetailVm } from '@/app/entities/prescription/models/prescription-vm.model';
import { PrescriptionsService } from '@/app/entities/prescription/services/prescriptions.service';
import { HbsService } from '@/app/entities/hbs/services/hbs.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { RecordHistoryService } from '@/app/entities/record-history/services/record-history.service';
import { PrescriptionDetailPageComponent } from './prescription-detail-page.component';

describe('PrescriptionDetailPageComponent — rota kimliği değişimi', () => {
    it('aynı bileşende başka reçeteye geçince yeni kaydı yükler; onay toast ı yalnız kayıttan dönülen reçetede gösterilir', async () => {
        const paramMap = new BehaviorSubject(convertToParamMap({ id: 'rx1' }));
        const route = { paramMap, snapshot: { queryParamMap: convertToParamMap({ saved: '1' }) } };
        const getPrescriptionById = vi.fn((id: string) => of({ id } as PrescriptionDetailVm));

        TestBed.configureTestingModule({
            imports: [PrescriptionDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: route },
                { provide: PrescriptionsService, useValue: { getPrescriptionById } },
                { provide: PrintoutsService, useValue: {} },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        TestBed.overrideTemplate(PrescriptionDetailPageComponent, '');
        const fixture = TestBed.createComponent(PrescriptionDetailPageComponent);
        const page = fixture.componentInstance;
        const toastAdd = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add').mockReturnValue(undefined);

        fixture.detectChanges();
        await Promise.resolve();
        expect(toastAdd).toHaveBeenCalledTimes(1);
        expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', detail: 'Reçete kaydedildi.' }));

        route.snapshot = { queryParamMap: convertToParamMap({}) };
        paramMap.next(convertToParamMap({ id: 'rx2' }));
        await Promise.resolve();

        expect(getPrescriptionById).toHaveBeenLastCalledWith('rx2');
        expect(page.row()?.id).toBe('rx2');
        expect(toastAdd).toHaveBeenCalledTimes(1);
    });
});

/** RECORD-008: gerekçeli iptal, iptal bilgisi ve sonradan ekleme rozeti. */
describe('PrescriptionDetailPageComponent — iptal', () => {
    const base: PrescriptionDetailVm = {
        id: 'rx1', clinicId: 'c1', petId: 'p1', petName: 'Pamuk', clientId: 'cl1', clientName: 'Ali Veli', examinationId: null, treatmentId: null,
        prescribedAtUtc: '2026-10-30T07:00:00Z', title: 'Antibiyotik', content: 'İçerik', notes: '—', followUpDateUtc: null, createdAtUtc: null,
        updatedAtUtc: null, items: [], hbs: null, isCancelled: false, cancelledAtUtc: null, cancelledByName: null, cancelReason: null,
        addedAfterFinalization: false, lateEntryReason: null, rowVersion: 'V1', documentNumber: null, prescribedBy: null
    };

    const render = (vm: PrescriptionDetailVm, cancelPrescription = vi.fn(() => of(undefined))) => {
        TestBed.configureTestingModule({
            imports: [PrescriptionDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: vm.id })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: PrescriptionsService, useValue: { getPrescriptionById: () => of(vm), cancelPrescription } },
                { provide: PetsService, useValue: { getPetById: () => of({ petAlerts: { flags: [], note: null } }) } },
                { provide: HbsService, useValue: { getHbsData: () => of(null), updateHbsEntry: () => of(null) } },
                { provide: RecordHistoryService, useValue: { getHistory: () => of([]) } },
                { provide: PrintoutsService, useValue: {} },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        const fixture = TestBed.createComponent(PrescriptionDetailPageComponent);

        fixture.detectChanges();

        return fixture;
    };

    // Düzenle kimlik kartında, İptal et / Ödeme eylem şeridinde (müşteri/hasta kartıyla aynı dil).
    const buttons = (el: HTMLElement) =>
        Array.from(el.querySelectorAll('[data-testid="prescription-identity-card"] a, [data-testid="prescription-identity-card"] button, [data-testid="detail-action-bar"] a, [data-testid="detail-action-bar"] button')).map((b) => b.textContent?.trim());

    it('etkin reçetede Düzenle ve İptal et görünür; iptal servis çağrısı gerekçeyle yapılır', () => {
        const cancelPrescription = vi.fn(() => of(undefined));
        const fixture = render(base, cancelPrescription);

        expect(buttons(fixture.nativeElement)).toEqual(expect.arrayContaining(['Düzenle', 'İptal et']));
        fixture.componentInstance.cancelPrescription('Yanlış hastaya yazıldı').subscribe();
        expect(cancelPrescription).toHaveBeenCalledWith('rx1', 'Yanlış hastaya yazıldı', 'V1');
    });

    it('iptal edilmiş reçetede düzenleme/iptal yok; iptal gerekçesi görünür', () => {
        const fixture = render({ ...base, isCancelled: true, cancelledAtUtc: '2026-10-30T08:00:00Z', cancelledByName: 'Dr. Ayşe', cancelReason: 'Yanlış hastaya yazıldı' });
        const el = fixture.nativeElement as HTMLElement;

        expect(buttons(el)).not.toContain('Düzenle');
        expect(buttons(el)).not.toContain('İptal et');
        expect(el.querySelector('[data-testid="prescription-cancelled"]')?.textContent).toContain('İptal');
        expect(el.textContent).toContain('Yanlış hastaya yazıldı');
        expect(el.textContent).toContain('Dr. Ayşe');
    });

    it('sonradan eklenen reçetede rozet ve gerekçe görünür', () => {
        const el = render({ ...base, addedAfterFinalization: true, lateEntryReason: 'Kesinleştirmeden sonra yazıldı' }).nativeElement as HTMLElement;

        expect(el.querySelector('[data-testid="prescription-late-entry"]')?.textContent).toContain('Kesinleştirmeden sonra eklendi');
        expect(el.textContent).toContain('Kesinleştirmeden sonra yazıldı');
    });

    it('"Kopyasını oluştur" oluşturma formuna kaynak kimliğiyle gider; iptal edilmiş reçetede de vardır (RECORD-004)', () => {
        const link = (vm: PrescriptionDetailVm) => (render(vm).nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('[data-testid="prescription-copy"]');

        expect(link(base)?.getAttribute('href')).toBe('/panel/prescriptions/new?copyFrom=rx1');
        TestBed.resetTestingModule();
        expect(link({ ...base, isCancelled: true })).not.toBeNull();
    });
});
