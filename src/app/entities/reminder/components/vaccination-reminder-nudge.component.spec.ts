import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { AuthService } from '@/app/core/auth/auth.service';
import { REMINDERS_MANAGE_CLAIM, REMINDERS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { ReminderSettingsDto } from '@/app/entities/reminder/models/reminder-settings-api.model';
import { isVaccinationReminderNudgeHidden } from '@/app/entities/reminder/utils/vaccination-reminder-nudge-preference';
import { VaccinationReminderNudgeComponent } from './vaccination-reminder-nudge.component';

const SETTINGS_URL = 'http://api.test/api/v1/reminders/settings';
const FUTURE = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
const PAST = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

const off: ReminderSettingsDto = {
    appointmentRemindersEnabled: true,
    appointmentReminderHoursBefore: 24,
    vaccinationRemindersEnabled: false,
    vaccinationReminderDaysBefore: 3,
    emailChannelEnabled: true,
    updatedAtUtc: null,
    sendsAppointmentReminders: true,
    sendsVaccinationReminders: false
};

describe('VaccinationReminderNudgeComponent', () => {
    let fixture: ComponentFixture<VaccinationReminderNudgeComponent>;
    let http: HttpTestingController;
    let blocked: boolean;

    const create = (due: string | null, claims: string[] = [REMINDERS_READ_CLAIM, REMINDERS_MANAGE_CLAIM]) => {
        TestBed.configureTestingModule({
            imports: [VaccinationReminderNudgeComponent],
            providers: [
                provideRouter([]),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: API_BASE_URL, useValue: 'http://api.test' },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c), getUserId: () => 'u1' } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => blocked } }
            ]
        });
        fixture = TestBed.createComponent(VaccinationReminderNudgeComponent);
        http = TestBed.inject(HttpTestingController);
        fixture.componentRef.setInput('nextDueAtUtc', due);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    const respond = (settings: ReminderSettingsDto) => {
        http.expectOne(SETTINGS_URL).flush(settings);
        fixture.detectChanges();
    };

    beforeEach(() => {
        blocked = false;
        localStorage.clear();
    });

    afterEach(() => http.verify());

    it('aşı hatırlatması gitmiyorsa uyarır; yetkili kullanıcı yerinde açar, diğer ayarlar korunur', () => {
        const el = create(FUTURE);

        respond(off);
        expect(el.querySelector('[data-testid="vaccination-reminder-nudge"]')?.textContent).toContain('Sonraki doz için sahibine haber gitmeyecek.');
        expect(el.textContent).toContain('3 gün önce');

        (el.querySelector('[data-testid="vaccination-reminder-enable"]') as HTMLButtonElement).click();
        const put = http.expectOne(SETTINGS_URL);

        expect(put.request.method).toBe('PUT');
        expect(put.request.body).toEqual({
            appointmentRemindersEnabled: true,
            appointmentReminderHoursBefore: 24,
            vaccinationRemindersEnabled: true,
            vaccinationReminderDaysBefore: 3,
            emailChannelEnabled: true
        });
        put.flush({ ...off, vaccinationRemindersEnabled: true, sendsVaccinationReminders: true });
        fixture.detectChanges();

        expect(el.querySelector('[data-testid="vaccination-reminder-nudge"]')).toBeNull();
        expect(el.querySelector('[data-testid="vaccination-reminder-enabled"]')?.textContent).toContain('Aşı hatırlatması açıldı.');
    });

    it('hatırlatma zaten gidiyorsa hiçbir şey göstermez', () => {
        const el = create(FUTURE);

        respond({ ...off, vaccinationRemindersEnabled: true, sendsVaccinationReminders: true });

        expect(el.querySelector('[data-testid="vaccination-reminder-nudge"]')).toBeNull();
    });

    it('sonraki doz yoksa ya da geçmişteyse ayar okunmaz', () => {
        create(null);
        fixture.componentRef.setInput('nextDueAtUtc', PAST);
        fixture.detectChanges();

        http.expectNone(SETTINGS_URL);
    });

    it('yönetme yetkisi yoksa düğme yok, yöneticinin açacağı söylenir', () => {
        const el = create(FUTURE, [REMINDERS_READ_CLAIM]);

        respond(off);

        expect(el.querySelector('[data-testid="vaccination-reminder-enable"]')).toBeNull();
        expect(el.textContent).toContain('Hatırlatmayı klinik yöneticisi açar.');
    });

    it('e-posta kanalı kapalıysa yerinde açılmaz, ayar bağlantısı verilir', () => {
        const el = create(FUTURE);

        respond({ ...off, emailChannelEnabled: false, sendsAppointmentReminders: false });

        expect(el.textContent).toContain('Hatırlatma e-postaları kapalı.');
        expect(el.querySelector('[data-testid="vaccination-reminder-enable"]')).toBeNull();
        expect(el.querySelector('[data-testid="vaccination-reminder-settings"]')?.getAttribute('href')).toBe('/panel/settings/reminders');
    });

    it('salt okunur kurumda düğme yok, nedeni yazılır', () => {
        blocked = true;
        const el = create(FUTURE);

        respond(off);

        expect(el.querySelector('[data-testid="vaccination-reminder-enable"]')).toBeNull();
        expect(el.textContent).toContain('salt okunur');
    });

    it('"Bir daha gösterme" uyarıyı kapatır ve kullanıcı tercihi olarak saklar; sonra ayar okunmaz', () => {
        const el = create(FUTURE);

        respond(off);
        (el.querySelector('[data-testid="vaccination-reminder-dismiss"]') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(el.querySelector('[data-testid="vaccination-reminder-nudge"]')).toBeNull();
        expect(isVaccinationReminderNudgeHidden('u1')).toBe(true);

        fixture.componentRef.setInput('nextDueAtUtc', new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString());
        fixture.detectChanges();
        http.expectNone(SETTINGS_URL);
    });

    it('açma başarısızsa uyarı kalır ve hata yazılır', () => {
        const el = create(FUTURE);

        respond(off);
        (el.querySelector('[data-testid="vaccination-reminder-enable"]') as HTMLButtonElement).click();
        http.expectOne(SETTINGS_URL).flush({}, { status: 500, statusText: 'Server Error' });
        fixture.detectChanges();

        expect(el.querySelector('[data-testid="vaccination-reminder-nudge"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="vaccination-reminder-error"]')?.textContent).toContain('Hatırlatma açılamadı.');
    });
});
