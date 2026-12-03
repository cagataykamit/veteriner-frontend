/** `GET /clinics/{id}/feature-status` (backend `CLINIC_FEATURE_STATUS_API_CONTRACT.md`). Yalnız okunur; değerler ayar uçlarıyla aynı. */
export type ClinicSiteFeatureState = 'None' | 'Draft' | 'TemporarilyClosed' | 'ClosedBySubscription' | 'Published';

export type EDocumentConnectionState = 'NotConnected' | 'Connected' | 'AccountSelectionRequired' | 'ReauthorizationRequired';

export type WhatsAppConnectionState = 'NotConnected' | 'Connected' | 'ReauthorizationRequired';

export interface ClinicFeatureStatus {
    readonly clinicId: string;
    readonly onlineBooking: { readonly isEnabled: boolean };
    /** `slug`: sitenin adresi; site kaydı yoksa `null` (eski backend alanı göndermezse de yok sayılır). */
    readonly clinicSite: { readonly state: ClinicSiteFeatureState; readonly slug?: string | null };
    readonly vetFinder: { readonly isListed: boolean };
    readonly eDocument: { readonly status: EDocumentConnectionState };
    /** `Reminders.Read` yoksa `null`. Değerler etkindir: anahtar ve e-posta kanalı açık. */
    readonly reminders: { readonly appointmentRemindersEnabled: boolean; readonly vaccinationRemindersEnabled: boolean } | null;
    readonly whatsApp: { readonly status: WhatsAppConnectionState; readonly sendingEnabled: boolean; readonly canSendReminders: boolean };
    readonly ai: { readonly isEnabled: boolean; readonly isAvailable: boolean };
    readonly ownerPortal: { readonly isEnabled: boolean };
}
