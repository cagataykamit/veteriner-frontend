import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject, of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { HospitalizationDetailVm } from '@/app/entities/hospitalization/models/hospitalization-vm.model';
import { HospitalizationsService } from '@/app/entities/hospitalization/services/hospitalizations.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { HospitalizationDetailPageComponent } from './hospitalization-detail-page.component';

describe('HospitalizationDetailPageComponent — rota kimliği değişimi', () => {
    it('aynı bileşende başka yatışa geçince yeni kaydı yükler; onay toast ı yalnız kayıttan dönülen yatışta, eski bant ve taburcu diyaloğu kalmaz, taburcu yeni kayda gider', async () => {
        const paramMap = new BehaviorSubject(convertToParamMap({ id: 'h1' }));
        const route = { paramMap, snapshot: { queryParamMap: convertToParamMap({ saved: 'created' }) } };
        const service = {
            getHospitalizationById: vi.fn((id: string) => of({ id, rowVersion: `V-${id}` } as HospitalizationDetailVm)),
            dischargeHospitalization: vi.fn(() => of(void 0))
        };

        TestBed.configureTestingModule({
            imports: [HospitalizationDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: route },
                { provide: HospitalizationsService, useValue: service },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } },
                { provide: VisitsService, useValue: { getVisitById: vi.fn(() => of({ id: 'v1', careStatus: 'Completed', isVoided: false })), completeVisit: vi.fn(() => of({})) } }
            ]
        });
        TestBed.overrideTemplate(HospitalizationDetailPageComponent, '');
        const fixture = TestBed.createComponent(HospitalizationDetailPageComponent);
        const page = fixture.componentInstance;
        const toastAdd = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add').mockReturnValue(undefined);

        fixture.detectChanges();
        await Promise.resolve();
        expect(toastAdd).toHaveBeenCalledTimes(1);
        expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', detail: 'Kayıt oluşturuldu.' }));
        page.dischargeVisitId.set('v1');
        page.completeVisitError.set('Geliş tamamlanamadı.');
        page.openDischargeDialog();
        // Süreç denetimi 39: taburcu tarihi şimdiyle dolu gelir.
        expect(page.dischargeForm.controls.dischargedAtLocal.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

        route.snapshot = { queryParamMap: convertToParamMap({}) };
        paramMap.next(convertToParamMap({ id: 'h2' }));
        await Promise.resolve();

        expect(service.getHospitalizationById).toHaveBeenLastCalledWith('h2');
        expect(page.row()?.id).toBe('h2');
        expect(toastAdd).toHaveBeenCalledTimes(1);
        expect(page.completeVisitError()).toBeNull();
        expect(page.dischargeVisitId()).toBeNull();
        expect(page.dischargeDialogVisible()).toBe(false);

        page.dischargeForm.setValue({ dischargedAtLocal: '2026-10-20T10:00', dischargeNote: '' });
        page.onDischargeSubmit();

        expect(service.dischargeHospitalization).toHaveBeenCalledWith('h2', expect.objectContaining({ rowVersion: 'V-h2' }));
        expect(toastAdd).toHaveBeenLastCalledWith(expect.objectContaining({ severity: 'success', detail: 'Taburcu işlemi kaydedildi.' }));
    });
});

describe('HospitalizationDetailPageComponent — gerekçeli iptal (ADR-043 AK-5)', () => {
    it('iptal ekranın açıldığı sürümle ve gerekçeyle gönderilir', () => {
        const service = {
            getHospitalizationById: vi.fn((id: string) => of({ id, reason: 'Gözlem', petName: 'Pamuk', rowVersion: 'V1', isCancelled: false } as HospitalizationDetailVm)),
            cancelHospitalization: vi.fn(() => of({ id: 'h1', rowVersion: 'V2' }))
        };

        TestBed.configureTestingModule({
            imports: [HospitalizationDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'h1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: HospitalizationsService, useValue: service },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } },
                { provide: VisitsService, useValue: { getVisitById: vi.fn(() => of({ id: 'v1', careStatus: 'Completed', isVoided: false })), completeVisit: vi.fn(() => of({})) } }
            ]
        });
        TestBed.overrideTemplate(HospitalizationDetailPageComponent, '');
        const fixture = TestBed.createComponent(HospitalizationDetailPageComponent);
        const page = fixture.componentInstance as unknown as {
            cancelSummary: () => string | null;
            cancelHospitalization: (reason: string) => unknown;
        };

        fixture.detectChanges();
        expect(page.cancelSummary()).toBe('Gözlem · Pamuk');

        page.cancelHospitalization('Yanlış hastaya açıldı');

        expect(service.cancelHospitalization).toHaveBeenCalledWith('h1', 'Yanlış hastaya açıldı', 'V1');
    });
});

describe('HospitalizationDetailPageComponent — taburcuda gelişi tamamla önerisi', () => {
    function setup(careStatus: string) {
        const route = { paramMap: new BehaviorSubject(convertToParamMap({ id: 'h1' })), snapshot: { queryParamMap: convertToParamMap({}) } };
        const service = {
            getHospitalizationById: vi.fn(() => of({ id: 'h1', visitId: 'v1', rowVersion: 'V1' } as HospitalizationDetailVm)),
            dischargeHospitalization: vi.fn(() => of(void 0))
        };
        const visits = { getVisitById: vi.fn(() => of({ id: 'v1', careStatus, isVoided: false })), completeVisit: vi.fn(() => of({})) };

        TestBed.configureTestingModule({
            imports: [HospitalizationDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: route },
                { provide: HospitalizationsService, useValue: service },
                { provide: VisitsService, useValue: visits },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        TestBed.overrideTemplate(HospitalizationDetailPageComponent, '');
        const fixture = TestBed.createComponent(HospitalizationDetailPageComponent);

        fixture.detectChanges();
        const page = fixture.componentInstance;

        page.dischargeForm.setValue({ dischargedAtLocal: '2026-10-20T10:00', dischargeNote: '' });
        page.onDischargeSubmit();

        return { page, visits };
    }

    it('bağlı geliş muayenedeyse taburcudan sonra önerilir; tamamlanınca öneri kalkar', () => {
        const { page, visits } = setup('InProgress');

        expect(page.dischargeVisitId()).toBe('v1');
        page.completeDischargedVisit('v1');
        expect(visits.completeVisit).toHaveBeenCalledWith('v1');
        expect(page.dischargeVisitId()).toBeNull();
        expect(page.visitCompleted()).toBe(true);
    });

    it('geliş zaten tamamlanmışsa öneri yok', () => {
        const { page } = setup('Completed');

        expect(page.dischargeVisitId()).toBeNull();
    });
});
