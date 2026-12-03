import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import { AppointmentReasonsManagerComponent } from '@/app/entities/online-booking/components/appointment-reasons-manager.component';
import type { AppointmentReasonVm } from '@/app/entities/online-booking/models/online-booking.model';
import { AppointmentReasonsService } from '@/app/entities/online-booking/services/online-booking.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { AppointmentReasonsPageComponent } from './appointment-reasons-page.component';

const reason = (id: string, over: Partial<AppointmentReasonVm> = {}): AppointmentReasonVm => ({
    id,
    clinicId: 'k1',
    name: 'Aşı',
    defaultDurationMinutes: 15,
    isOnlineBookable: true,
    sortOrder: 1,
    isActive: true,
    veterinarianUserIds: [],
    ...over
});

describe('AppointmentReasonsPageComponent (Tanımlar, ortak neden parçası)', () => {
    let fixture: ComponentFixture<AppointmentReasonsPageComponent>;
    let service: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; setActive: ReturnType<typeof vi.fn> };
    let claims: Set<string>;

    const el = () => fixture.nativeElement as HTMLElement;
    const manager = () => fixture.debugElement.query(By.directive(AppointmentReasonsManagerComponent)).componentInstance as AppointmentReasonsManagerComponent;

    async function create(): Promise<void> {
        await TestBed.configureTestingModule({
            imports: [AppointmentReasonsPageComponent],
            providers: [
                provideRouter([]),
                { provide: AppointmentReasonsService, useValue: service },
                { provide: VisitsService, useValue: { getVeterinarians: () => of([{ userId: 'v1', name: 'Dr. Can' }, { userId: 'v2', name: 'Dr. Ece' }]) } },
                { provide: ClinicsService, useValue: { listClinics: () => of([{ id: 'k1', name: 'Pati', isActive: true }]) } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c), getClinicId: () => 'k1', getClinicName: () => 'Pati' } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(AppointmentReasonsPageComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    beforeEach(() => {
        claims = new Set(['Clinics.Update']);
        service = {
            list: vi.fn().mockReturnValue(of([reason('r1', { veterinarianUserIds: ['v2'] }), reason('r2', { name: 'Cerrahi', isActive: false, isOnlineBookable: false })])),
            create: vi.fn().mockReturnValue(of(reason('r3'))),
            update: vi.fn().mockReturnValue(of(reason('r1'))),
            setActive: vi.fn().mockReturnValue(of(reason('r2')))
        };
    });

    it('nedenleri süre, online görünürlük ve uygun hekim adlarıyla listeler; sonda sistemin "Diğer" satırı var', async () => {
        await create();
        const rows = Array.from(el().querySelectorAll('[data-testid="reason-row"]')).map((r) => (r.textContent ?? '').replace(/\s+/g, ' '));

        expect(rows[0]).toContain('Aşı');
        expect(rows[0]).toContain('15 dk');
        expect(rows[0]).toContain('Dr. Ece');
        expect(rows[1]).toContain('Gizli');
        expect(rows[1]).toContain('Pasif');
        expect(el().querySelector('[data-testid="reason-other-row"]')?.textContent).toContain('Diğer / emin değilim');
        expect(el().querySelector('[data-testid="reasons-online-link"] a')?.getAttribute('href')).toBe('/panel/settings/online-booking');
    });

    it('yeni neden seçilen hekimlerle kaydedilir', async () => {
        await create();
        const cmp = manager();

        cmp.openCreate();
        cmp.form.patchValue({ name: 'Kontrol', defaultDurationMinutes: 20 });
        cmp.toggleVet('v1', true);
        cmp.submit();

        expect(service.create).toHaveBeenCalledWith('k1', expect.objectContaining({ name: 'Kontrol', defaultDurationMinutes: 20, veterinarianUserIds: ['v1'], sortOrder: 2 }));
        expect(cmp.dialogVisible()).toBe(false);
    });

    it('online görünür "Acil" nedeni uyarı simgesiyle işaretlenir (ADR-042 eki)', async () => {
        service.list.mockReturnValue(of([reason('r1'), reason('r2', { name: 'ACİL muayene' }), reason('r3', { name: 'Acil', isOnlineBookable: false })]));
        await create();
        const rows = Array.from(el().querySelectorAll('[data-testid="reason-row"]'));

        expect(rows.map((r) => !!r.querySelector('[data-testid="reason-urgent-online"]'))).toEqual([false, true, false]);
    });

    it('yeni neden penceresi alanın ne olduğunu söyler: başlık, müşterinin göreceği ad, örnekler ve açıklamalar', async () => {
        service.list.mockReturnValue(of([]));
        await create();
        manager().openCreate();
        fixture.detectChanges();
        await fixture.whenStable();

        const dialog = document.querySelector('.p-dialog') as HTMLElement;
        const name = dialog.querySelector<HTMLInputElement>('#reasonName')!;

        expect(dialog.querySelector('.p-dialog-title')?.textContent).toContain('Yeni randevu nedeni');
        expect(dialog.querySelector('label[for="reasonName"]')?.textContent).toContain('Müşterinin göreceği ad');
        expect(name.placeholder).toBe('Örn. Aşı, Genel muayene, Kontrol, Kısırlaştırma');
        expect(document.getElementById(name.getAttribute('aria-describedby')!)?.textContent).toContain('süre ve uygun hekimler buna göre belirlenir');
        expect(dialog.textContent).toContain('Bu nedenle alınan randevunun süresi.');
        expect(dialog.textContent).toContain('Listede kaçıncı görünsün.');
    });

    it('liste boşken hazır nedenler tek tıkla sırayla eklenir; listede aynı adla duran neden ikinci kez eklenmez', async () => {
        service.list.mockReturnValueOnce(of([])).mockReturnValue(of([reason('r1')]));
        await create();

        const button = el().querySelector<HTMLButtonElement>('[data-testid="reason-starters"]')!;

        expect(el().textContent).toContain('Müşteri online randevu alırken bu listeden neden geldiğini seçer');
        expect(button.textContent).toContain('Hazır nedenleri ekle');

        button.click();

        expect(service.create.mock.calls.map(([, value]) => [value.name, value.defaultDurationMinutes, value.sortOrder])).toEqual([
            ['Aşı', 15, 1],
            ['Genel muayene', 30, 2],
            ['Kontrol', 15, 3],
            ['İç-dış parazit', 15, 4],
            ['Kısırlaştırma görüşmesi', 20, 5],
            ['Tırnak/tüy bakımı', 20, 6]
        ]);
        expect(service.create.mock.calls.every(([, value]) => value.isOnlineBookable && value.veterinarianUserIds.length === 0)).toBe(true);

        // Liste başka sekmeden dolmuşsa aynı ad atlanır.
        service.create.mockClear();
        manager().reasons.set([reason('r9', { name: ' aşı ' })]);
        manager().addStarters();
        expect(service.create.mock.calls.map(([, value]) => value.name)).not.toContain('Aşı');
        expect(service.create).toHaveBeenCalledTimes(5);
    });

    it('hekim yoksa uyarı korkutmaz: neden tüm hekimler için geçerli olur', async () => {
        TestBed.overrideProvider(VisitsService, { useValue: { getVeterinarians: () => of([]) } });
        await create();
        manager().openCreate();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(document.querySelector('.p-dialog')?.textContent).toContain('Henüz hekim eklenmemiş; bu neden tüm hekimler için geçerli olur.');
    });

    it('yetkisiz kullanıcı düzenleme penceresi açamaz', async () => {
        claims = new Set(['Appointments.Create']);
        await create();
        const cmp = manager();

        cmp.openCreate();
        expect(cmp.dialogVisible()).toBe(false);
        expect(el().querySelector('[data-testid="reason-new"]')).toBeNull();
    });
});
