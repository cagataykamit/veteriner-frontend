import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import {
    AppointmentRequestChannel,
    AppointmentRequestSource,
    AppointmentRequestStatus,
    type AppointmentRequestChannelSummaryVm,
    type AppointmentRequestListItemVm,
    type OnlineBookingSettingsVm
} from '@/app/entities/online-booking/models/online-booking.model';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import { AppointmentReasonsService, AppointmentRequestsService, OnlineBookingService } from '@/app/entities/online-booking/services/online-booking.service';
import { MenuBadgeFeed } from '@/app/core/routing/menu-badge-feed';
import { AppointmentRequestChannelSummaryComponent } from '@/app/features/appointment-requests/components/appointment-request-channel-summary.component';
import { ReportPreferencesService } from '@/app/entities/report-preference/services/report-preferences.service';
import { AppointmentRequestsPageComponent } from './appointment-requests-page.component';

const row = (id: string, over: Partial<AppointmentRequestListItemVm> = {}): AppointmentRequestListItemVm => ({
    id,
    clinicId: 'c1',
    status: AppointmentRequestStatus.Pending,
    source: AppointmentRequestSource.Link,
    channel: AppointmentRequestChannel.ClinicSite,
    reasonId: 'r1',
    reasonName: 'Aşı',
    // İstanbul 2 Kasım 2026 10:00 = 07:00 UTC
    requestedStartUtc: '2026-11-02T07:00:00Z',
    durationMinutes: 30,
    contactName: 'Ayşe Yılmaz',
    contactEmail: 'ayse@example.com',
    contactPhone: '905551234567',
    clientId: null,
    clientName: null,
    petId: null,
    petName: 'Pamuk',
    createdAtUtc: '2026-10-30T09:00:00Z',
    appointmentId: null,
    ...over
});

const SUMMARY: AppointmentRequestChannelSummaryVm = {
    from: '2026-10-10',
    to: '2026-11-08',
    rows: [
        { channel: AppointmentRequestChannel.ClinicSite, total: 5, approved: 3 },
        { channel: AppointmentRequestChannel.OwnerPortal, total: 2, approved: 1 },
        { channel: null, total: 4, approved: 2 }
    ],
    total: 11,
    approved: 6
};

describe('AppointmentRequestsPageComponent', () => {
    let fixture: ComponentFixture<AppointmentRequestsPageComponent>;
    let list: ReturnType<typeof vi.fn>;
    let channelSummary: ReturnType<typeof vi.fn>;
    let listSavedFilters: ReturnType<typeof vi.fn>;
    let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
    let saveSettings: ReturnType<typeof vi.fn>;

    async function create(options: { empty?: boolean; booking?: Partial<OnlineBookingSettingsVm> | 'error'; canUpdate?: boolean } = {}): Promise<void> {
        list = vi
            .fn()
            .mockReturnValue(
                of(
                    options.empty
                        ? { items: [], totalCount: 0, page: 1, pageSize: 20 }
                        : { items: [row('q1'), row('q2', { source: AppointmentRequestSource.Portal, channel: null, clientName: 'Portal Sahip' })], totalCount: 2, page: 1, pageSize: 20 }
                )
            );
        const settings = { clinicId: 'c1', isEnabled: false, minLeadMinutes: 120, maxAdvanceDays: 30, showNextAvailableSlots: true, bookingCode: null, bookingUrl: null, bookingCodeGeneratedAtUtc: null };
        const getSettings = vi.fn().mockReturnValue(options.booking === 'error' ? throwError(() => new Error('Yetki yok')) : of({ ...settings, ...options.booking }));

        saveSettings = vi.fn((_clinicId: string, value: object) => of({ ...settings, ...value, bookingUrl: 'https://portal.test/randevu/kod' }));

        channelSummary = vi.fn().mockReturnValue(of(SUMMARY));
        listSavedFilters = vi.fn().mockReturnValue(of([]));
        query = new BehaviorSubject(convertToParamMap({}));
        await TestBed.configureTestingModule({
            imports: [AppointmentRequestsPageComponent],
            providers: [
                provideRouter([]),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: API_BASE_URL, useValue: 'http://api.test' },
                { provide: ActivatedRoute, useValue: { queryParamMap: query.asObservable(), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: AppointmentRequestsService, useValue: { list, channelSummary, get: vi.fn().mockReturnValue(of(null)) } },
                { provide: OnlineBookingService, useValue: { getSettings, saveSettings } },
                { provide: AppointmentReasonsService, useValue: { list: () => of([]) } },
                {
                    provide: ClinicsService,
                    useValue: { getWorkingHours: () => of([{ dayOfWeek: 1, isClosed: false, opensAt: '09:00:00', closesAt: '18:00:00' }]), getClinicById: () => of({ phone: '03120000000' }) }
                },
                { provide: AuthService, useValue: { hasOperationClaim: (claim: string) => (options.canUpdate ?? true) || claim !== CLINICS_UPDATE_CLAIM, getClinicId: () => 'c1' } },
                { provide: ReportPreferencesService, useValue: { listSavedFilters } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        }).compileComponents();
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(AppointmentRequestsPageComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    describe('boş durum köprüsü', () => {
        const el = () => fixture.nativeElement as HTMLElement;

        it('kapalıysa nedenini söyler; düğme pencere açmadan açar, sonuç (bağlantı) ve tek eksik aynı yerde görünür', async () => {
            await create({ empty: true });
            const closed = el().querySelector('[data-testid="requests-empty-closed"]')!;

            expect(closed.textContent).toContain('Online randevu kapalı, bu yüzden talep düşmüyor.');
            closed.querySelector<HTMLButtonElement>('[data-testid="requests-enable"]')!.click();
            fixture.detectChanges();

            expect(saveSettings).toHaveBeenCalledWith('c1', { isEnabled: true, minLeadMinutes: 120, maxAdvanceDays: 30, showNextAvailableSlots: true });
            expect(el().querySelector('[data-testid="requests-empty-closed"]')).toBeNull();
            const open = el().querySelector('[data-testid="requests-empty-open"]')!;

            expect(open.textContent).toContain('Online randevu açık.');
            expect(open.querySelector<HTMLInputElement>('input')!.value).toBe('https://portal.test/randevu/kod');
            expect(open.querySelector('[data-testid="requests-gap"]')?.textContent).toContain('Neden ekle');
        });

        it('yetkisi olmayan kullanıcı açamaz, nedenini görür', async () => {
            await create({ empty: true, canUpdate: false });
            const closed = el().querySelector('[data-testid="requests-empty-closed"]')!;

            expect(closed.querySelector<HTMLButtonElement>('[data-testid="requests-enable"]')!.disabled).toBe(true);
            expect(closed.textContent).toContain('yalnız klinik yönetim yetkisi olan kullanıcı açar');
        });

        it('durum okunamazsa genel metin kalır, "kapalı" denmez', async () => {
            await create({ empty: true, booking: 'error' });

            expect(el().querySelector('[data-testid="requests-empty-closed"]')).toBeNull();
            expect(el().textContent).toContain('Online randevu açıksa yeni talepler burada');
        });
    });

    it('varsayılan olarak bekleyenleri listeler; saat İstanbul duvar saatiyle, portal satırında müşteri adı görünür', async () => {
        await create();
        const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="request-row"]')).map((r) => (r.textContent ?? '').replace(/\s+/g, ' '));

        expect(list).toHaveBeenCalledWith({ status: AppointmentRequestStatus.Pending, page: 1, pageSize: 20 });
        expect(rows).toHaveLength(2);
        expect(rows[0]).toContain('02.11.2026 10:00');
        expect(rows[0]).toContain('Kendi sitesi');
        expect(rows[1]).toContain('Bilinmiyor');
        expect(rows[1]).toContain('Portal Sahip');
        expect(rows[0]).toContain('+90 555 123 45 67'); // telefon biçimli (süreç denetimi 58)
        expect(TestBed.inject(MenuBadgeFeed).value('pendingAppointmentRequests')).toBe(2);
    });

    it('durum filtresi değişince ilk sayfadan yeniden yükler; adres talebi açar', async () => {
        await create();
        const cmp = fixture.componentInstance;

        cmp.onStatusChange(null);
        expect(list).toHaveBeenLastCalledWith({ status: null, page: 1, pageSize: 20 });

        query.next(convertToParamMap({ requestId: 'q2' }));
        expect(cmp.openId()).toBe('q2');
    });

    it('kayıtlı filtre (APPT-026): durum adıyla kaydedilir, uygulanınca ilk sayfadan yükler; tanınmayan değer uygulanmaz', async () => {
        await create();
        const cmp = fixture.componentInstance;
        const source = cmp.savedFilterSource;

        expect(listSavedFilters).toHaveBeenCalledWith('screens.appointment-requests');
        expect(source.savedFilterValues()).toEqual({ status: 'Pending' });

        source.applySavedFilterValues({ status: 'Rejected' });
        expect(cmp.status()).toBe(AppointmentRequestStatus.Rejected);
        expect(list).toHaveBeenLastCalledWith({ status: AppointmentRequestStatus.Rejected, page: 1, pageSize: 20 });

        source.applySavedFilterValues({ status: 'All' });
        expect(cmp.status()).toBeNull();
        expect(source.savedFilterValues()).toEqual({ status: 'All' });

        list.mockClear();
        source.applySavedFilterValues({ status: '2' });
        source.applySavedFilterValues({});
        expect(cmp.status()).toBeNull();
        expect(list).not.toHaveBeenCalled();
    });

    it('kaynağa göre özet son 30 günü gösterir; eski talepler "Bilinmiyor", dönem değişince yeniden ister (TIER-016)', async () => {
        await create();
        const el = fixture.nativeElement as HTMLElement;
        const rows = Array.from(el.querySelectorAll('[data-testid="channel-summary-row"]')).map((r) => Array.from(r.querySelectorAll('td')).map((td) => td.textContent?.trim()).join(' '));

        expect(channelSummary).toHaveBeenCalledTimes(1);
        const [from, to] = channelSummary.mock.calls[0] as [string, string];

        expect(Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)).toBe(29);
        expect(rows).toEqual(['Kendi sitesi 5 3', 'Portal 2 1', 'Bilinmiyor 4 2']);
        expect(el.querySelector('[data-testid="channel-summary-total"]')?.textContent?.trim()).toBe('11');

        channelSummary.mockReturnValue(of({ ...SUMMARY, rows: [], total: 0, approved: 0 }));
        const summary = fixture.debugElement.query(By.directive(AppointmentRequestChannelSummaryComponent)).componentInstance as AppointmentRequestChannelSummaryComponent;

        summary.setRange({ from: '2026-01-01', to });
        fixture.detectChanges();

        expect(channelSummary).toHaveBeenLastCalledWith('2026-01-01', to);
        expect(el.querySelector('[data-testid="channel-summary-empty"]')?.textContent).toContain('Bu dönemde talep yok.');

        // Ters aralıkta istek atılmaz.
        summary.setRange({ from: '2026-01-01', to: '2025-12-31' });
        expect(channelSummary).toHaveBeenCalledTimes(2);
    });

    it('talep kararı sonrası özet de yenilenir (onaylanan sayısı değişir)', async () => {
        await create();
        fixture.componentInstance.onDialogClosed(true);

        expect(channelSummary).toHaveBeenCalledTimes(2);
    });

    it('pencere açıkken karar verilince arkadaki liste hemen yenilenir (süreç denetimi 58)', async () => {
        await create();
        fixture.componentInstance.onDecided();

        expect(list).toHaveBeenCalledTimes(2);
        expect(channelSummary).toHaveBeenCalledTimes(2);
    });
});
