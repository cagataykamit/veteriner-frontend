/** WhatsApp (Meta Cloud API) sözleşme tipleri — backend `docs/WHATSAPP_API_CONTRACT.md` (ADR-057). */

export type WhatsAppConnectionStatus = 'NotConnected' | 'Connected' | 'ReauthorizationRequired';

export interface WhatsAppConnectionDto {
    clinicId: string;
    status: WhatsAppConnectionStatus;
    method: 'ClinicOwnedToken' | 'EmbeddedSignup';
    phoneNumberId: string | null;
    businessAccountId: string | null;
    displayPhoneNumber: string | null;
    verifiedName: string | null;
    qualityRating: string | null;
    dailyRecipientLimit: number | null;
    accessTokenMasked: string | null;
    hasAppSecret: boolean;
    sendingEnabled: boolean;
    canSendReminders: boolean;
    /** Kiracıda WhatsApp hatırlatması alabilecek müşteri sayısı (izin açık, "Hatırlatma istemiyor" değil; ADR-057 K7). */
    consentedClientCount: number;
    sendingBlockedReason: string | null;
    sendingBlockedAtUtc: string | null;
    appointmentTemplateName: string;
    vaccinationTemplateName: string;
    templateLanguage: string;
    webhookUrl: string | null;
    webhookVerifyToken: string | null;
    webhookVerifiedAtUtc: string | null;
    lastWebhookAtUtc: string | null;
    /** Hasta sahibinden gelen ileti sayısı (içerik saklanmaz; K8). */
    inboundMessageCount: number;
    lastInboundAtUtc: string | null;
    connectedAtUtc: string | null;
    lastVerifiedAtUtc: string | null;
    lastVerificationOk: boolean | null;
    lastVerificationMessage: string | null;
    clinicPhoneMissing: boolean;
}

export interface WhatsAppCredentialsRequest {
    phoneNumberId: string;
    businessAccountId: string;
    accessToken: string;
    appSecret: string;
}

export interface WhatsAppSettingsRequest {
    sendingEnabled: boolean;
    appointmentTemplateName?: string;
    vaccinationTemplateName?: string;
    templateLanguage?: string;
}

export type WhatsAppMessageKind = 'AppointmentReminder' | 'VaccinationReminder' | 'Test';

/** Meta durumu ya da Meta'da yoksa `NOT_FOUND`. */
export type WhatsAppTemplateStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'PAUSED' | 'DISABLED' | 'NOT_FOUND' | string;

export interface WhatsAppTemplateStatusDto {
    kind: WhatsAppMessageKind;
    name: string;
    language: string;
    status: WhatsAppTemplateStatus;
    rejectedReason: string | null;
    category: string;
    bodyText: string;
    exampleParameters: string[];
}

export type WhatsAppTestTemplate = 'HelloWorld' | 'AppointmentReminder' | 'VaccinationReminder';

export type WhatsAppMessageStatus = 'Pending' | 'Sending' | 'Accepted' | 'Sent' | 'Delivered' | 'Read' | 'Failed' | 'Skipped';

export interface WhatsAppMessageDto {
    id: string;
    kind: WhatsAppMessageKind;
    status: WhatsAppMessageStatus;
    recipientPhone: string;
    clientId: string | null;
    sourceEntityId: string | null;
    petName: string | null;
    scheduleText: string | null;
    templateName: string;
    attempts: number;
    nextAttemptAtUtc: string | null;
    errorCode: string | null;
    errorMessage: string | null;
    createdAtUtc: string;
    acceptedAtUtc: string | null;
    deliveredAtUtc: string | null;
    readAtUtc: string | null;
    failedAtUtc: string | null;
}

export interface WhatsAppMessagesPageDto {
    items: WhatsAppMessageDto[];
    totalCount: number;
    page: number;
    pageSize: number;
}
