import { RecordHistoryService } from '@/app/entities/record-history/services/record-history.service';
import { OwnerResultShareService } from '@/app/entities/owner-portal/services/owner-portal.service';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject, of } from 'rxjs';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { AuthService } from '@/app/core/auth/auth.service';
import type { LabResultDetailVm, LabResultStatus } from '@/app/entities/lab-result/models/lab-result-vm.model';
import { LabResultsService } from '@/app/entities/lab-result/services/lab-results.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { StoredFilesService } from '@/app/shared/files/stored-files.service';
import { LabResultDetailPageComponent } from './lab-result-detail-page.component';
import { DeviceCodesService } from '@/app/entities/device/services/device-codes.service';

const vm = (status: LabResultStatus): LabResultDetailVm => ({
    id: 'l1',
    clinicId: 'clinic-1',
    petId: 'pet-1',
    petName: 'Pamuk',
    clientId: 'client-1',
    clientName: 'Ali Veli',
    examinationId: null,
    resultDateUtc: null,
    requestedAtUtc: '2026-10-08T10:30:00Z',
    status,
    awaitingInterpretation: false,
    testName: 'Kan sayımı',
    resultText: null,
    interpretation: '—',
    notes: '—',
    createdAtUtc: null,
    updatedAtUtc: null,
    cancelledAtUtc: null,
    cancelReason: null,
    rowVersion: 'V1',
    lines: []
});

/** Paylaşım kartı (PORTAL-012) kendi spec'inde sınanır; burada yalnız sayfa açılır. */
const UNSHARED = { isShared: false, ownerNote: null, sharedAtUtc: null, canShare: true, shareBlockedCode: null, ownerPortalLinked: true };

describe('LabResultDetailPageComponent — başlık eylemleri', () => {
    const render = (status: LabResultStatus, canUpdate = true, blocked = false): string[] => {
        TestBed.configureTestingModule({
            imports: [LabResultDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: RecordHistoryService, useValue: { getHistory: () => of([]) } },
                { provide: OwnerResultShareService, useValue: { get: () => of(UNSHARED) } },
                { provide: PetsService, useValue: { getPetById: () => of({ petAlerts: { flags: [], note: null } }) } },
                { provide: StoredFilesService, useValue: { list: () => of([]) } },
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'l1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: LabResultsService, useValue: { getLabResultById: () => of(vm(status)) } },
                { provide: AuthService, useValue: { hasOperationClaim: () => canUpdate } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => blocked, lockedPlanFeature: () => null } },
                { provide: DeviceCodesService, useValue: { assignLabRequestCode: () => of({ code: '100016', petId: 'p1', labResultId: 'l1', createdAtUtc: '2026-12-04T08:00:00Z' }) } }
            ]
        });
        const fixture = TestBed.createComponent(LabResultDetailPageComponent);

        fixture.detectChanges();
        // Düzenle/Sonuç gir, geçmiş ve İptal et kimlik kartının sağında; ayrı eylem şeridi yok (tek düğme için şerit açılmaz).
        const actions = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="lab-result-identity-card"] [class*="ml-auto"]');

        return Array.from(actions).flatMap((c) => Array.from(c.querySelectorAll('a, button')).map((e) => e.textContent?.trim() ?? ''));
    };

    it('Requested: "Sonuç gir" ve "İptal et" görünür', () => {
        expect(render('Requested')).toEqual(['Sonuç gir', 'Değişiklikleri gör', 'İptal et']);
    });

    it('Resulted: "Düzenle" ve "İptal et" görünür (muayene durumundan bağımsız)', () => {
        expect(render('Resulted')).toEqual(['Düzenle', 'Değişiklikleri gör', 'İptal et']);
    });

    it('Cancelled: yalnız değişiklik geçmişi', () => {
        expect(render('Cancelled')).toEqual(['Değişiklikleri gör']);
    });

    it('izin yoksa yalnız değişiklik geçmişi', () => {
        expect(render('Requested', false)).toEqual(['Değişiklikleri gör']);
    });

    it('salt okunur kiracıda yalnız kilitli düğme', () => {
        expect(render('Requested', true, true)).toEqual(['Düzenle (salt okunur)', 'Değişiklikleri gör']);
    });

    it('İstendi durumunda cihaz numarası kartı çıkar; sonuçlanmışta, izin yokken ya da salt okunurda çıkmaz', () => {
        const deviceCard = () => document.querySelector('[data-testid="lab-request-device-code"]');

        render('Requested');
        expect(deviceCard()).not.toBeNull();

        for (const [status, canUpdate, blocked] of [['Resulted', true, false], ['Requested', false, false], ['Requested', true, true]] as const) {
            TestBed.resetTestingModule();
            render(status, canUpdate, blocked);
            expect(deviceCard()).toBeNull();
        }
    });
});

describe('LabResultDetailPageComponent — Değerlendir', () => {
    const interpretLink = (awaiting: boolean, canUpdate = true, blocked = false): HTMLAnchorElement | null => {
        TestBed.configureTestingModule({
            imports: [LabResultDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: RecordHistoryService, useValue: { getHistory: () => of([]) } },
                { provide: OwnerResultShareService, useValue: { get: () => of(UNSHARED) } },
                { provide: PetsService, useValue: { getPetById: () => of({ petAlerts: { flags: [], note: null } }) } },
                { provide: StoredFilesService, useValue: { list: () => of([]) } },
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'l1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: LabResultsService, useValue: { getLabResultById: () => of({ ...vm('Resulted'), resultText: 'pH 6,5', awaitingInterpretation: awaiting }) } },
                { provide: AuthService, useValue: { hasOperationClaim: () => canUpdate } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => blocked, lockedPlanFeature: () => null } },
                { provide: DeviceCodesService, useValue: { assignLabRequestCode: () => of({ code: '100016', petId: 'p1', labResultId: 'l1', createdAtUtc: '2026-12-04T08:00:00Z' }) } }
            ]
        });
        const fixture = TestBed.createComponent(LabResultDetailPageComponent);

        fixture.detectChanges();

        return (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('[data-testid="lab-result-interpret"]');
    };

    it('değerlendirme bekleyen sonuçta yorumun yanında düğme çıkar ve formu yorum alanında açar', () => {
        const link = interpretLink(true);

        expect(link?.textContent?.trim()).toBe('Değerlendir');
        expect(link?.getAttribute('href')).toBe('/panel/lab-results/l1/edit?odak=yorum');
    });

    it('değerlendirme beklemiyorsa, izin yoksa ya da salt okunursa düğme yok', () => {
        expect(interpretLink(false)).toBeNull();
        TestBed.resetTestingModule();
        expect(interpretLink(true, false)).toBeNull();
        TestBed.resetTestingModule();
        expect(interpretLink(true, true, true)).toBeNull();
    });
});

describe('LabResultDetailPageComponent — İptal et', () => {
    it('liste satırıyla ortak iptal diyaloğunu açar; onayda ekranın açıldığı sürümle iptal eder ve kaydı yeniler', () => {
        const service = {
            getLabResultById: vi
                .fn()
                .mockName('getLabResultById')
                .mockReturnValue(of(vm('Requested'))),
            cancelLabResult: vi
                .fn()
                .mockName('cancelLabResult')
                .mockReturnValue(of(void 0))
        };

        TestBed.configureTestingModule({
            imports: [LabResultDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: RecordHistoryService, useValue: { getHistory: () => of([]) } },
                { provide: OwnerResultShareService, useValue: { get: () => of(UNSHARED) } },
                { provide: PetsService, useValue: { getPetById: () => of({ petAlerts: { flags: [], note: null } }) } },
                { provide: StoredFilesService, useValue: { list: () => of([]) } },
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'l1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: LabResultsService, useValue: service },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } },
                { provide: DeviceCodesService, useValue: { assignLabRequestCode: () => of({ code: '100016', petId: 'p1', labResultId: 'l1', createdAtUtc: '2026-12-04T08:00:00Z' }) } }
            ]
        });
        const fixture = TestBed.createComponent(LabResultDetailPageComponent);

        fixture.detectChanges();
        const cancelButton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="lab-result-identity-card"] button')).find((b) => b.textContent?.trim() === 'İptal et') as HTMLElement;

        cancelButton.click();
        fixture.detectChanges();

        expect(fixture.debugElement.query((d) => d.name === 'app-lab-result-cancel-dialog')).not.toBeNull();
        const dialog = fixture.debugElement.query((d) => d.name === 'app-reason-confirm-dialog').componentInstance as ReasonConfirmDialogComponent;

        expect(dialog.visible()).toBe(true);
        expect(service.cancelLabResult).not.toHaveBeenCalled();

        service.getLabResultById.mockClear();
        dialog.form.controls.reason.setValue('Yanlış hastaya istendi');
        dialog.onSubmit();

        expect(service.cancelLabResult).toHaveBeenCalledTimes(1);

        expect(service.cancelLabResult).toHaveBeenCalledWith('l1', 'Yanlış hastaya istendi', 'V1');
        expect(service.getLabResultById, 'yalnız yenileme; sürüm zaten ekrandan gelir').toHaveBeenCalledTimes(1);
    });
});

describe('LabResultDetailPageComponent — dosyalar', () => {
    const render = (status: LabResultStatus, canUpdate: boolean) => {
        const list = vi
            .fn()
            .mockName('list')
            .mockReturnValue(of([{ id: 'f1', fileName: 'sonuc.pdf', contentType: 'application/pdf', kind: 'Pdf', sizeBytes: 10, uploadedAtUtc: '' }]));

        TestBed.configureTestingModule({
            imports: [LabResultDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: RecordHistoryService, useValue: { getHistory: () => of([]) } },
                { provide: OwnerResultShareService, useValue: { get: () => of(UNSHARED) } },
                { provide: PetsService, useValue: { getPetById: () => of({ petAlerts: { flags: [], note: null } }) } },
                { provide: StoredFilesService, useValue: { list } },
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'l1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: LabResultsService, useValue: { getLabResultById: () => of(vm(status)) } },
                { provide: AuthService, useValue: { hasOperationClaim: () => canUpdate } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } },
                { provide: DeviceCodesService, useValue: { assignLabRequestCode: () => of({ code: '100016', petId: 'p1', labResultId: 'l1', createdAtUtc: '2026-12-04T08:00:00Z' }) } }
            ]
        });
        const fixture = TestBed.createComponent(LabResultDetailPageComponent);

        fixture.detectChanges();

        return { el: fixture.nativeElement as HTMLElement, list };
    };

    it('dosyalar ayrı uçtan listelenir; güncelleme yetkisiyle yükleme alanı görünür', () => {
        const { el, list } = render('Resulted', true);

        expect(list).toHaveBeenCalledWith('/api/v1/lab-results/l1');
        expect(el.querySelector('[data-testid="file-pdf"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="file-dropzone"]')).not.toBeNull();
    });

    it('yetki yoksa veya kayıt iptalse yükleme alanı yok', () => {
        expect(render('Resulted', false).el.querySelector('[data-testid="file-dropzone"]')).toBeNull();
        TestBed.resetTestingModule();
        expect(render('Cancelled', true).el.querySelector('[data-testid="file-dropzone"]')).toBeNull();
    });
});

describe('LabResultDetailPageComponent — kayıt sonrası onay', () => {
    const toastFor = async (saved: string | null): Promise<string | null> => {
        TestBed.configureTestingModule({
            imports: [LabResultDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: RecordHistoryService, useValue: { getHistory: () => of([]) } },
                { provide: OwnerResultShareService, useValue: { get: () => of(UNSHARED) } },
                { provide: PetsService, useValue: { getPetById: () => of({ petAlerts: { flags: [], note: null } }) } },
                { provide: StoredFilesService, useValue: { list: () => of([]) } },
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'l1' })), snapshot: { queryParamMap: convertToParamMap(saved ? { saved } : {}) } } },
                { provide: LabResultsService, useValue: { getLabResultById: () => of(vm('Requested')) } },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } },
                { provide: DeviceCodesService, useValue: { assignLabRequestCode: () => of({ code: '100016', petId: 'p1', labResultId: 'l1', createdAtUtc: '2026-12-04T08:00:00Z' }) } }
            ]
        });
        const fixture = TestBed.createComponent(LabResultDetailPageComponent);
        const toastAdd = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add').mockReturnValue(undefined);

        fixture.detectChanges();
        await Promise.resolve();

        return (toastAdd.mock.lastCall?.[0]?.detail as string | undefined) ?? null;
    };

    it('oluşturma sonrası "Kayıt oluşturuldu.", düzenleme sonrası "Kayıt güncellendi." toast ı', async () => {
        expect(await toastFor('created')).toBe('Kayıt oluşturuldu.');
        TestBed.resetTestingModule();
        expect(await toastFor('1')).toBe('Kayıt güncellendi.');
        TestBed.resetTestingModule();
        expect(await toastFor(null)).toBeNull();
    });
});

describe('LabResultDetailPageComponent — rota kimliği değişimi', () => {
    it('aynı bileşende başka kayda geçince yeni kaydı ve dosyalarını yükler; onay toast ı yalnız kayıttan dönülen kayıtta gösterilir', async () => {
        const paramMap = new BehaviorSubject(convertToParamMap({ id: 'l1' }));
        const route = { paramMap, snapshot: { queryParamMap: convertToParamMap({ saved: '1' }) } };
        const getLabResultById = vi.fn((id: string) => of({ ...vm('Requested'), id, testName: id === 'l1' ? 'Kan sayımı' : 'Biyokimya' }));
        const list = vi.fn((owner: string) => of(owner.endsWith('/l1') ? [{ id: 'f1', fileName: 'eski.pdf', contentType: 'application/pdf', kind: 'Pdf', sizeBytes: 10, uploadedAtUtc: '' }] : []));

        TestBed.configureTestingModule({
            imports: [LabResultDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: RecordHistoryService, useValue: { getHistory: () => of([]) } },
                { provide: OwnerResultShareService, useValue: { get: () => of(UNSHARED) } },
                { provide: PetsService, useValue: { getPetById: () => of({ petAlerts: { flags: [], note: null } }) } },
                { provide: StoredFilesService, useValue: { list } },
                { provide: ActivatedRoute, useValue: route },
                { provide: LabResultsService, useValue: { getLabResultById } },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } },
                { provide: DeviceCodesService, useValue: { assignLabRequestCode: () => of({ code: '100016', petId: 'p1', labResultId: 'l1', createdAtUtc: '2026-12-04T08:00:00Z' }) } }
            ]
        });
        const fixture = TestBed.createComponent(LabResultDetailPageComponent);
        const toastAdd = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add').mockReturnValue(undefined);

        fixture.detectChanges();
        await Promise.resolve();
        expect(toastAdd).toHaveBeenCalledTimes(1);
        expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', detail: 'Kayıt güncellendi.' }));
        expect(fixture.componentInstance.files().length).toBe(1);

        route.snapshot = { queryParamMap: convertToParamMap({}) };
        paramMap.next(convertToParamMap({ id: 'l2' }));
        fixture.detectChanges();
        await Promise.resolve();

        expect(getLabResultById).toHaveBeenLastCalledWith('l2');
        expect(fixture.componentInstance.row()?.testName).toBe('Biyokimya');
        expect(list).toHaveBeenLastCalledWith('/api/v1/lab-results/l2');
        expect(fixture.componentInstance.files()).toEqual([]);
        expect(toastAdd).toHaveBeenCalledTimes(1);
    });
});
