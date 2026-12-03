import {
    AI_SETTINGS_ROUTE,
    CLINIC_PORTAL_SETTINGS_ROUTE,
    CLINIC_SITE_ROUTE,
    E_DOCUMENT_SETTINGS_ROUTE,
    ONLINE_BOOKING_SETTINGS_ROUTE,
    REMINDERS_SETTINGS_ROUTE,
    VET_FINDER_SETTINGS_ROUTE,
    WHATSAPP_SETTINGS_ROUTE
} from '@/app/core/routing/panel-navigation';
import type { ClinicFeatureStatus } from '@/app/entities/clinic/models/clinic-feature-status.model';
import { environment } from '@/environments/environment';
import { SITE_BOOKING_OFF_NOTE, SITE_BOOKING_ON_NOTE, settingsCardStatuses } from './settings-card-statuses';

function status(patch: Partial<ClinicFeatureStatus> = {}): ClinicFeatureStatus {
    return {
        clinicId: 'c1',
        onlineBooking: { isEnabled: false },
        clinicSite: { state: 'None' },
        vetFinder: { isListed: false },
        eDocument: { status: 'NotConnected' },
        reminders: { appointmentRemindersEnabled: false, vaccinationRemindersEnabled: false },
        whatsApp: { status: 'NotConnected', sendingEnabled: false, canSendReminders: false },
        ai: { isEnabled: false, isAvailable: false },
        ownerPortal: { isEnabled: true },
        ...patch
    };
}

describe('settingsCardStatuses', () => {
    it('yeni klinik: kapalı etiketler, bağ satırı yok', () => {
        const map = settingsCardStatuses(status());

        expect(map.get(ONLINE_BOOKING_SETTINGS_ROUTE)).toEqual({ label: 'Kapalı', severity: 'secondary' });
        expect(map.get(CLINIC_SITE_ROUTE)).toEqual({ label: 'Yayında değil', severity: 'secondary', note: undefined });
        expect(map.get(VET_FINDER_SETTINGS_ROUTE)?.label).toBe('Listelenmiyor');
        expect(map.get(E_DOCUMENT_SETTINGS_ROUTE)?.label).toBe('Bağlı değil');
        expect(map.get(REMINDERS_SETTINGS_ROUTE)?.label).toBe('Kapalı');
        expect(map.get(WHATSAPP_SETTINGS_ROUTE)?.label).toBe('Bağlı değil');
        expect(map.get(AI_SETTINGS_ROUTE)?.label).toBe('Kapalı');
        expect(map.get(CLINIC_PORTAL_SETTINGS_ROUTE)).toEqual({ label: 'Açık', severity: 'success' });
    });

    it('site yayında, randevu kapalı: bağ satırı Web sayfam kartında', () => {
        const map = settingsCardStatuses(status({ clinicSite: { state: 'Published' } }));

        expect(map.get(CLINIC_SITE_ROUTE)).toEqual({ label: 'Yayında', severity: 'success', note: SITE_BOOKING_OFF_NOTE });
        expect(map.get(ONLINE_BOOKING_SETTINGS_ROUTE)?.note).toBeUndefined();
    });

    it('site yayında, randevu açık: bağ satırı Online randevu kartında', () => {
        const map = settingsCardStatuses(status({ clinicSite: { state: 'Published' }, onlineBooking: { isEnabled: true } }));

        expect(map.get(ONLINE_BOOKING_SETTINGS_ROUTE)).toEqual({ label: 'Açık', severity: 'success', note: SITE_BOOKING_ON_NOTE });
        expect(map.get(CLINIC_SITE_ROUTE)?.note).toBeUndefined();
    });

    it('site yayındaysa Web sayfam kartında "Siteyi aç" yayın adresine gider; yayında değilse ya da adres gelmezse bağlantı yok', () => {
        expect(settingsCardStatuses(status({ clinicSite: { state: 'Published', slug: 'cagri-vet' } })).get(CLINIC_SITE_ROUTE)?.link).toEqual({
            href: `${environment.siteBaseUrl}/k/cagri-vet`,
            label: 'Siteyi aç'
        });

        for (const state of ['Draft', 'TemporarilyClosed', 'ClosedBySubscription'] as const) {
            expect(settingsCardStatuses(status({ clinicSite: { state, slug: 'cagri-vet' } })).get(CLINIC_SITE_ROUTE)?.link).toBeUndefined();
        }

        expect(settingsCardStatuses(status({ clinicSite: { state: 'Published' } })).get(CLINIC_SITE_ROUTE)?.link).toBeUndefined();
    });

    it('site yayında değilse randevu açık olsa da bağ satırı yok', () => {
        expect(settingsCardStatuses(status({ onlineBooking: { isEnabled: true } })).get(ONLINE_BOOKING_SETTINGS_ROUTE)?.note).toBeUndefined();
    });

    it('site, e-Belge, WhatsApp ve yapay zekâ uyarı durumları', () => {
        const map = settingsCardStatuses(
            status({
                clinicSite: { state: 'TemporarilyClosed' },
                eDocument: { status: 'ReauthorizationRequired' },
                whatsApp: { status: 'Connected', sendingEnabled: true, canSendReminders: false },
                ai: { isEnabled: true, isAvailable: false }
            })
        );

        expect(map.get(CLINIC_SITE_ROUTE)).toMatchObject({ label: 'Geçici kapalı', severity: 'warn' });
        expect(map.get(E_DOCUMENT_SETTINGS_ROUTE)).toMatchObject({ label: 'Yeniden bağlanmalı', severity: 'warn' });
        expect(map.get(WHATSAPP_SETTINGS_ROUTE)).toMatchObject({ label: 'Gönderim durdu', severity: 'warn' });
        expect(map.get(AI_SETTINGS_ROUTE)).toMatchObject({ label: 'Kullanılamıyor', severity: 'warn' });
    });

    it('hatırlatma: yalnız aşı ya da yalnız randevu; izin yoksa etiket yok', () => {
        expect(settingsCardStatuses(status({ reminders: { appointmentRemindersEnabled: false, vaccinationRemindersEnabled: true } })).get(REMINDERS_SETTINGS_ROUTE)?.label).toBe('Yalnız aşı');
        expect(settingsCardStatuses(status({ reminders: { appointmentRemindersEnabled: true, vaccinationRemindersEnabled: false } })).get(REMINDERS_SETTINGS_ROUTE)?.label).toBe('Yalnız randevu');
        expect(settingsCardStatuses(status({ reminders: null })).has(REMINDERS_SETTINGS_ROUTE)).toBe(false);
    });
});
