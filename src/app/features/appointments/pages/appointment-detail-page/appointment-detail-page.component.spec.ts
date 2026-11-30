import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { AppointmentDetailVm } from '@/app/entities/appointment/models/appointment-vm.model';
import { AppointmentsService } from '@/app/entities/appointment/services/appointments.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { WaitlistService } from '@/app/entities/waitlist/services/waitlist.service';
import { DetailRelatedSummariesService } from '@/app/entities/patient/services/detail-related-summaries.service';
import { AppointmentDetailPageComponent } from './appointment-detail-page.component';

const APPT: AppointmentDetailVm = {
    id: 'a1',
    scheduledAtUtc: '2026-10-14T09:00:00Z',
    scheduledEndUtc: '2026-10-14T09:30:00Z',
    durationMinutes: 30,
    durationLabel: '30 dk',
    clientId: 'cl1',
    clientName: 'Ali Veli',
    petId: 'p1',
    petName: 'Pamuk',
    speciesName: 'Kedi',
    appointmentType: 0,
    appointmentTypeName: null,
    status: 0,
    lifecycleStatus: 0,
    notes: '—',
    createdAtUtc: null,
    updatedAtUtc: null,
    reasonId: null,
    veterinarianUserId: null,
    veterinarianName: null,
    ownerConfirmedAtUtc: null,
    roomResourceId: null,
    equipmentResourceId: null
};

describe('AppointmentDetailPageComponent - Muayene oluştur (ADR-017 K7)', () => {
    let claims: Set<string>;
    let createVisit: Mock;
    let appt: AppointmentDetailVm;

    const create = (query: Record<string, string> = {}) => {
        TestBed.configureTestingModule({
            imports: [AppointmentDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'a1' })), snapshot: { queryParamMap: convertToParamMap(query) } } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null, planFeatureReady: () => true } },
                // Bekleme listesi bilgisi (TIER-018): iptal edilen randevuda okunur; bu testlerde uyan kimse yok.
                { provide: WaitlistService, useValue: { slot: () => NEVER } },
                { provide: AppointmentsService, useValue: { getAppointmentById: () => of(appt) } },
                { provide: DetailRelatedSummariesService, useValue: { loadExaminationsLinkedToAppointment: () => of([]) } },
                { provide: VisitsService, useValue: { getCurrentVeterinarianUserId: () => of('vet1'), createVisit } }
            ]
        });
        const fixture = TestBed.createComponent(AppointmentDetailPageComponent);

        fixture.detectChanges();

        return fixture;
    };

    const examButton = (el: HTMLElement) => Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Muayeneye al'));

    beforeEach(() => {
        appt = APPT;
        claims = new Set(['Examinations.Create', 'Visits.Create']);
        createVisit = vi
            .fn()
            .mockName('createVisit')
            .mockReturnValue(of({ created: true, visit: { id: 'v1' } }));
    });

    it('Visits.Create varsa önce geliş açılır ve muayene visitId taşıyarak açılır', () => {
        const fixture = create();
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

        examButton(fixture.nativeElement)!.click();
        expect(createVisit).toHaveBeenCalledWith({ appointmentId: 'a1', responsibleVeterinarianUserId: 'vet1' });
        expect(navigate).toHaveBeenCalledWith(['/panel/examinations/new'], { queryParams: { visitId: 'v1', clientId: 'cl1', petId: 'p1' } });
    });

    it('mevcut açık geliş döndüğünde de (created: false) o gelişle muayene açılır', () => {
        createVisit.mockReturnValue(of({ created: false, visit: { id: 'v-existing' } }));
        const fixture = create();
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

        examButton(fixture.nativeElement)!.click();
        expect(vi.mocked(navigate).mock.lastCall![1]).toEqual({ queryParams: { visitId: 'v-existing', clientId: 'cl1', petId: 'p1' } });
    });

    it('geliş açılamazsa hata gösterilir ve muayene açılmaz', () => {
        createVisit.mockReturnValue(throwError(() => new Error('Sunucu hatası')));
        const fixture = create();
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

        examButton(fixture.nativeElement)!.click();
        fixture.detectChanges();
        expect(navigate).not.toHaveBeenCalled();
        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    });


    /** R-04: bugünkü planlı randevuda birincil eylem "Geldi"; muayene oluştur ikincil olur. Geçmiş ya da kapalı randevuda yoktur. */
    it('bugünkü planlı randevuda Geldi birincil, Muayene oluştur ikincil; başka günde Geldi yok', () => {
        const start = new Date(Date.now() + 60 * 60 * 1000);

        appt = { ...APPT, scheduledAtUtc: start.toISOString(), scheduledEndUtc: new Date(start.getTime() + 30 * 60 * 1000).toISOString() };
        const el = create().nativeElement as HTMLElement;
        const arrive = el.querySelector('[data-testid="appointment-arrive"]');

        expect(arrive?.classList.contains('p-button-primary')).toBe(true);
        expect(examButton(el)!.classList.contains('p-button-outlined')).toBe(true);

        TestBed.resetTestingModule();
        appt = APPT;
        expect(create().nativeElement.querySelector('[data-testid="appointment-arrive"]')).toBeNull();
    });

    it('zaman tek satırda: başlangıç, bitiş saati ve süre', () => {
        const line = create().nativeElement.querySelector('[data-testid="appointment-time-line"]')?.textContent ?? '';

        expect(line).toContain('14.10.2026 12:00');
        expect(line).toContain('–12:30 · 30 dk');
    });
    it('Visits.Create yoksa randevu bağlamlı eski bağlantı kalır', () => {
        claims.delete('Visits.Create');
        const fixture = create();
        const link = fixture.nativeElement.querySelector('a[href^="/panel/examinations/new"]') as HTMLAnchorElement;

        expect(link.getAttribute('href')).toContain('appointmentId=a1');
        expect(createVisit).not.toHaveBeenCalled();
    });

    it('iptal edilmiş randevuda muayene engeli uyarısı görünür ve düğme kapalıdır', () => {
        appt = { ...APPT, status: 2 };
        const fixture = create();
        const warning = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement | null;

        expect(warning?.textContent?.trim()).toBeTruthy();
        expect(examButton(fixture.nativeElement)!.disabled).toBe(true);
    });

    it('kategori bağlantısı varsayılan olarak randevu listesine gider', () => {
        const back = create().nativeElement.querySelector('[data-testid="page-header-category-link"]') as HTMLAnchorElement;

        expect(back.getAttribute('href')).toBe('/panel/appointments');
        expect(back.getAttribute('aria-label') ?? back.textContent).toContain('Randevu listesine dön');
    });

    it('takvimden gelindiyse kategori bağlantısı dönüş adresine gider ve dönüş etiketini taşır', () => {
        const fixture = create({ returnUrl: '/panel/appointments/calendar?view=week', returnLabel: 'Takvime dön' });
        const back = fixture.nativeElement.querySelector('[data-testid="page-header-category-link"]') as HTMLAnchorElement;

        expect(back.getAttribute('href')).toBe('/panel/appointments/calendar?view=week');
        expect(back.getAttribute('aria-label') ?? back.textContent).toContain('Takvime dön');
    });
});

describe('AppointmentDetailPageComponent - takvim penceresi ve iptal', () => {
    let getAppointmentById: Mock;
    let cancelAppointment: Mock;
    let claims: Set<string>;

    const create = (appointmentId: string | null) => {
        TestBed.configureTestingModule({
            imports: [AppointmentDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'a1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null, planFeatureReady: () => true } },
                { provide: WaitlistService, useValue: { slot: () => NEVER } },
                { provide: AppointmentsService, useValue: { getAppointmentById, cancelAppointment, revertCancellation: () => of(undefined) } },
                { provide: DetailRelatedSummariesService, useValue: { loadExaminationsLinkedToAppointment: () => of([]) } },
                { provide: VisitsService, useValue: { getCurrentVeterinarianUserId: () => of('vet1'), createVisit: vi.fn() } }
            ]
        });
        const fixture = TestBed.createComponent(AppointmentDetailPageComponent);

        if (appointmentId) {
            fixture.componentRef.setInput('appointmentId', appointmentId);
        }

        fixture.detectChanges();

        return fixture;
    };

    beforeEach(() => {
        claims = new Set(['Appointments.Reschedule', 'Appointments.Cancel']);
        getAppointmentById = vi.fn((id: string) => of({ ...APPT, id }));
        cancelAppointment = vi.fn().mockReturnValue(of({ undoWindowSeconds: 10 }));
    });

    it('pencere kipinde kimlik rotadan değil girdiden gelir; geri bağlantısı yok; Düzenle pencerede kalır', () => {
        const fixture = create('a2');
        const el = fixture.nativeElement as HTMLElement;
        const edits: string[] = [];

        fixture.componentInstance.editRequested.subscribe((id) => edits.push(id));

        expect(getAppointmentById).toHaveBeenCalledWith('a2');
        expect(getAppointmentById).not.toHaveBeenCalledWith('a1');
        expect(el.querySelector('[data-testid="page-header-category-link"]')).toBeNull();
        // Ayrıntı ucu kayıt zamanlarını taşımıyor: tireli boş satır yok.
        expect(el.querySelector('[data-testid="appointment-record-times"]')).toBeNull();
        el.querySelector<HTMLButtonElement>('[data-testid="appointment-edit-inline"]')!.click();
        expect(edits).toEqual(['a2']);
    });

    it('planlı randevu ayrıntıdan iptal edilir; Geri al bandı görünür ve çağıran haberdar edilir', () => {
        const fixture = create('a2');
        const el = fixture.nativeElement as HTMLElement;
        let changed = 0;

        fixture.componentInstance.changed.subscribe(() => changed++);
        el.querySelector<HTMLButtonElement>('[data-testid="appointment-cancel"]')!.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.cancelOpen()).toBe(true);

        fixture.componentInstance.onCancelled('a2', { undoWindowSeconds: 10 });
        fixture.detectChanges();

        expect(changed).toBe(1);
        expect(el.querySelector('[data-testid="appointment-cancel-undo"]')).not.toBeNull();
    });

    it('iptal yetkisi yoksa ya da randevu planlı değilse iptal düğmesi yok; rota kipinde geri bağlantısı durur', () => {
        claims.delete('Appointments.Cancel');
        const el = create(null).nativeElement as HTMLElement;

        expect(el.querySelector('[data-testid="appointment-cancel"]')).toBeNull();
        expect(el.querySelector('[data-testid="page-header-category-link"]')).not.toBeNull();
        expect(getAppointmentById).toHaveBeenCalledWith('a1');
    });
});

describe('AppointmentDetailPageComponent - kayıt zamanları', () => {
    it('değer varsa yalnız olan zaman yazılır', () => {
        TestBed.configureTestingModule({
            imports: [AppointmentDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'a1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: AuthService, useValue: { hasOperationClaim: () => false } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null, planFeatureReady: () => true } },
                { provide: WaitlistService, useValue: { slot: () => NEVER } },
                { provide: AppointmentsService, useValue: { getAppointmentById: () => of({ ...APPT, createdAtUtc: '2026-10-01T09:00:00Z' }) } },
                { provide: DetailRelatedSummariesService, useValue: { loadExaminationsLinkedToAppointment: () => of([]) } },
                { provide: VisitsService, useValue: {} }
            ]
        });
        const fixture = TestBed.createComponent(AppointmentDetailPageComponent);

        fixture.detectChanges();
        const row = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="appointment-record-times"]');

        expect(row?.textContent).toContain('Oluşturulma');
        expect(row?.textContent).not.toContain('Güncellenme');
        expect(row?.textContent).not.toContain('—');
    });
});
