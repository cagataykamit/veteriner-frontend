import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import type { OnlineBookingSettingsVm } from '@/app/entities/online-booking/models/online-booking.model';
import { AppointmentReasonsService, OnlineBookingService } from '@/app/entities/online-booking/services/online-booking.service';
import { OnlineBookingEnableDialogComponent, type OnlineBookingEnabledEvent } from './online-booking-enable-dialog.component';

const settings = (over: Partial<OnlineBookingSettingsVm> = {}): OnlineBookingSettingsVm => ({
    clinicId: 'k1',
    isEnabled: false,
    minLeadMinutes: 240,
    maxAdvanceDays: 45,
    showNextAvailableSlots: false,
    bookingCode: null,
    bookingUrl: null,
    bookingCodeGeneratedAtUtc: null,
    ...over
});

describe('OnlineBookingEnableDialogComponent', () => {
    let fixture: ComponentFixture<OnlineBookingEnableDialogComponent>;
    let cmp: OnlineBookingEnableDialogComponent;
    let service: { getSettings: ReturnType<typeof vi.fn>; saveSettings: ReturnType<typeof vi.fn> };
    let claims: Set<string>;
    let blocked: boolean;
    let emitted: OnlineBookingEnabledEvent[];

    async function create(siteOptions: boolean): Promise<void> {
        await TestBed.configureTestingModule({
            imports: [OnlineBookingEnableDialogComponent],
            providers: [
                provideRouter([]),
                { provide: OnlineBookingService, useValue: service },
                { provide: AppointmentReasonsService, useValue: { list: () => of([]) } },
                {
                    provide: ClinicsService,
                    useValue: {
                        getWorkingHours: () => of([{ dayOfWeek: 1, dayLabel: 'Pazartesi', isClosed: false, opensAt: '09:00', closesAt: '18:00', breakStartsAt: null, breakEndsAt: null }]),
                        getClinicById: () => of({ id: 'k1', phone: '0312 000 00 00' })
                    }
                },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => blocked } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(OnlineBookingEnableDialogComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('clinicId', 'k1');
        fixture.componentRef.setInput('siteOptions', siteOptions);
        emitted = [];
        cmp.enabled.subscribe((e) => emitted.push(e));
        cmp.visible.set(true);
        cmp['load']();
        fixture.detectChanges();
        await fixture.whenStable();
    }

    beforeEach(() => {
        claims = new Set(['Clinics.Update']);
        blocked = false;
        service = {
            getSettings: vi.fn().mockReturnValue(of(settings())),
            saveSettings: vi.fn().mockReturnValue(of(settings({ isEnabled: true, bookingUrl: 'https://portal.test/randevu/kod' })))
        };
    });

    it('kurulum kontrolünü ayar sayfasındaki kuralla gösterir; neden eksikliği açmaya engel değildir', async () => {
        await create(false);

        expect(cmp['readiness']().map((i) => [i.key, i.level])).toEqual([
            ['reasons', 'warn'],
            ['workingHours', 'ok'],
            ['phone', 'ok']
        ]);
        expect(cmp['hasGaps']()).toBe(true);
        expect(cmp['canWrite']()).toBe(true);
    });

    it('Aç yalnız isEnabled değiştirir, diğer ayarlar kayıttaki gibi gider; site dışında Randevu sayfası seçimi yoktur', async () => {
        await create(false);
        cmp['enable']();

        expect(service.saveSettings).toHaveBeenCalledWith('k1', { isEnabled: true, minLeadMinutes: 240, maxAdvanceDays: 45, showNextAvailableSlots: false });
        expect(emitted).toEqual([{ settings: expect.objectContaining({ isEnabled: true }), sitePage: false }]);
        expect(cmp.visible()).toBe(false);
    });

    it('site bağlamında Randevu sayfası işaretli gelir, en yakın saatler seçimi ayara yazılır', async () => {
        await create(true);

        expect(cmp['sitePage']()).toBe(true);
        expect(cmp['nextSlots']()).toBe(false);

        cmp['nextSlots'].set(true);
        cmp['enable']();

        expect(service.saveSettings).toHaveBeenCalledWith('k1', expect.objectContaining({ isEnabled: true, showNextAvailableSlots: true }));
        expect(emitted[0].sitePage).toBe(true);
    });

    it('yetki yoksa ya da abonelik salt okunursa açmaz ve nedenini söyler', async () => {
        claims = new Set();
        await create(false);
        cmp['enable']();

        expect(service.saveSettings).not.toHaveBeenCalled();
        expect(cmp['blockedReason']()).toContain('klinik yönetim yetkisi');

        TestBed.resetTestingModule();
        claims = new Set(['Clinics.Update']);
        blocked = true;
        await create(false);
        cmp['enable']();

        expect(service.saveSettings).not.toHaveBeenCalled();
        expect(cmp['blockedReason']()).toContain('salt okunur');
    });

    it('kayıt hatasında pencere açık kalır ve hata görünür', async () => {
        service.saveSettings.mockReturnValue(throwError(() => new Error('Sunucu hatası')));
        await create(false);
        cmp['enable']();

        expect(cmp.visible()).toBe(true);
        expect(cmp['saveError']()).toBe('Sunucu hatası');
        expect(emitted).toEqual([]);
    });
});
