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
import type { ClinicFeatureStatus, ClinicSiteFeatureState, EDocumentConnectionState } from '@/app/entities/clinic/models/clinic-feature-status.model';
import { clinicSiteUrl, SITE_OPEN_LABEL } from '@/app/features/clinic-site/utils/clinic-site-url';
import type { NavigationCardStatus } from '@/app/shared/ui/navigation-cards/navigation-cards.component';

const ON = (label = 'Açık'): NavigationCardStatus => ({ label, severity: 'success' });
const OFF = (label = 'Kapalı'): NavigationCardStatus => ({ label, severity: 'secondary' });
const WARN = (label: string): NavigationCardStatus => ({ label, severity: 'warn' });

const SITE: Record<ClinicSiteFeatureState, NavigationCardStatus> = {
    None: OFF('Yayında değil'),
    Draft: OFF('Yayında değil'),
    TemporarilyClosed: WARN('Geçici kapalı'),
    ClosedBySubscription: WARN('Kapalı'),
    Published: ON('Yayında')
};

const E_DOCUMENT: Record<EDocumentConnectionState, NavigationCardStatus> = {
    NotConnected: OFF('Bağlı değil'),
    Connected: ON('Bağlı'),
    AccountSelectionRequired: WARN('Hesap seçilmedi'),
    ReauthorizationRequired: WARN('Yeniden bağlanmalı')
};

/** Sitedeki randevu düğmesi online randevuya bağlıdır; bağ satırı yalnız yayındaki sitede ve tek kartta görünür. */
export const SITE_BOOKING_ON_NOTE = 'Sitenizdeki "Randevu al" düğmesi buradan çalışıyor.';
export const SITE_BOOKING_OFF_NOTE = 'Online randevu kapalı; sitenizdeki düğme yalnız telefonu arıyor.';

/** Web sayfam kartı: yayındaysa "Siteyi aç" bağlantısı ve online randevu kapalıysa bağ satırı. */
function clinicSite(s: ClinicFeatureStatus): NavigationCardStatus {
    const { state, slug } = s.clinicSite;

    if (state !== 'Published') {
        return SITE[state];
    }

    return {
        ...SITE.Published,
        note: s.onlineBooking.isEnabled ? undefined : SITE_BOOKING_OFF_NOTE,
        link: slug ? { href: clinicSiteUrl(slug), label: SITE_OPEN_LABEL } : undefined
    };
}

function reminders(r: NonNullable<ClinicFeatureStatus['reminders']>): NavigationCardStatus {
    if (r.appointmentRemindersEnabled && r.vaccinationRemindersEnabled) {
        return ON();
    }

    if (r.appointmentRemindersEnabled) {
        return ON('Yalnız randevu');
    }

    return r.vaccinationRemindersEnabled ? ON('Yalnız aşı') : OFF();
}

function whatsApp(w: ClinicFeatureStatus['whatsApp']): NavigationCardStatus {
    if (w.status === 'NotConnected') {
        return OFF('Bağlı değil');
    }

    if (w.status === 'ReauthorizationRequired') {
        return WARN('Yeniden bağlanmalı');
    }

    if (w.canSendReminders) {
        return ON();
    }

    return w.sendingEnabled ? WARN('Gönderim durdu') : OFF('Gönderim kapalı');
}

/** Ayarlar kartlarının durum etiketleri, kart adresine göre (backend `CLINIC_FEATURE_STATUS_API_CONTRACT.md`). */
export function settingsCardStatuses(s: ClinicFeatureStatus): ReadonlyMap<string, NavigationCardStatus> {
    const siteLive = s.clinicSite.state === 'Published';
    const map = new Map<string, NavigationCardStatus>([
        [ONLINE_BOOKING_SETTINGS_ROUTE, s.onlineBooking.isEnabled ? { ...ON(), note: siteLive ? SITE_BOOKING_ON_NOTE : undefined } : OFF()],
        [CLINIC_SITE_ROUTE, clinicSite(s)],
        [VET_FINDER_SETTINGS_ROUTE, s.vetFinder.isListed ? ON('Listeleniyor') : OFF('Listelenmiyor')],
        [E_DOCUMENT_SETTINGS_ROUTE, E_DOCUMENT[s.eDocument.status]],
        [WHATSAPP_SETTINGS_ROUTE, whatsApp(s.whatsApp)],
        [AI_SETTINGS_ROUTE, !s.ai.isEnabled ? OFF() : s.ai.isAvailable ? ON() : WARN('Kullanılamıyor')],
        [CLINIC_PORTAL_SETTINGS_ROUTE, s.ownerPortal.isEnabled ? ON() : OFF()]
    ]);

    if (s.reminders) {
        map.set(REMINDERS_SETTINGS_ROUTE, reminders(s.reminders));
    }

    return map;
}
