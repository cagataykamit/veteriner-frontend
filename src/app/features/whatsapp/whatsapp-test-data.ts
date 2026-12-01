import type { WhatsAppConnectionDto, WhatsAppMessageDto, WhatsAppTemplateStatusDto } from '@/app/entities/whatsapp/models/whatsapp.model';

/** WhatsApp ekran testlerinin ortak örnekleri (kurgusal). */
export const notConnectedWhatsApp: WhatsAppConnectionDto = {
    clinicId: 'k1',
    status: 'NotConnected',
    method: 'ClinicOwnedToken',
    phoneNumberId: null,
    businessAccountId: null,
    displayPhoneNumber: null,
    verifiedName: null,
    qualityRating: null,
    dailyRecipientLimit: null,
    accessTokenMasked: null,
    hasAppSecret: false,
    sendingEnabled: false,
    canSendReminders: false,
    optInDeclarationText: 'Hasta sahiplerimizden, kliniğimizin adıyla WhatsApp’tan randevu ve aşı hatırlatması alma onayı alıyoruz.',
    optInDeclarationVersion: '2026-12-01',
    optInDeclarationCurrent: false,
    optInDeclaredAtUtc: null,
    sendingBlockedReason: null,
    sendingBlockedAtUtc: null,
    appointmentTemplateName: 'vetinity_randevu_hatirlatma',
    vaccinationTemplateName: 'vetinity_asi_hatirlatma',
    templateLanguage: 'tr',
    webhookUrl: null,
    webhookVerifyToken: null,
    webhookVerifiedAtUtc: null,
    lastWebhookAtUtc: null,
    connectedAtUtc: null,
    lastVerifiedAtUtc: null,
    lastVerificationOk: null,
    lastVerificationMessage: null,
    clinicPhoneMissing: false
};

export const connectedWhatsApp: WhatsAppConnectionDto = {
    ...notConnectedWhatsApp,
    status: 'Connected',
    phoneNumberId: '100200300400',
    businessAccountId: '500600700800',
    displayPhoneNumber: '+90 212 000 00 00',
    verifiedName: 'Örnek Klinik',
    qualityRating: 'GREEN',
    dailyRecipientLimit: 250,
    accessTokenMasked: '••••1234',
    hasAppSecret: true,
    webhookUrl: 'https://api.ornek.test/api/whatsapp/webhooks/abc123',
    webhookVerifyToken: 'dogrulama-belirteci',
    connectedAtUtc: '2026-12-01T08:00:00Z',
    lastVerifiedAtUtc: '2026-12-01T08:00:00Z',
    lastVerificationOk: true,
    lastVerificationMessage: 'Bağlantı çalışıyor.'
};

export const whatsAppTemplates: WhatsAppTemplateStatusDto[] = [
    {
        kind: 'AppointmentReminder',
        name: 'vetinity_randevu_hatirlatma',
        language: 'tr',
        status: 'APPROVED',
        rejectedReason: null,
        category: 'UTILITY',
        bodyText: 'Merhaba, {{1}} için {{2}} tarihindeki randevunuzu hatırlatırız.',
        exampleParameters: ['Pamuk', '02.12.2026 10:30', 'Örnek Klinik', '0212 000 00 00']
    },
    {
        kind: 'VaccinationReminder',
        name: 'vetinity_asi_hatirlatma',
        language: 'tr',
        status: 'NOT_FOUND',
        rejectedReason: null,
        category: 'UTILITY',
        bodyText: 'Merhaba, {{1}} için aşı tarihi yaklaşıyor: {{2}}.',
        exampleParameters: ['Pamuk', '02.12.2026', 'Örnek Klinik', '0212 000 00 00']
    }
];

export const whatsAppMessage: WhatsAppMessageDto = {
    id: 'm1',
    kind: 'AppointmentReminder',
    status: 'Delivered',
    recipientPhone: '905321112233',
    clientId: 'c1',
    sourceEntityId: 'a1',
    petName: 'Pamuk',
    scheduleText: '02.12.2026 10:30',
    templateName: 'vetinity_randevu_hatirlatma',
    attempts: 1,
    nextAttemptAtUtc: null,
    errorCode: null,
    errorMessage: null,
    createdAtUtc: '2026-12-01T08:00:00Z',
    acceptedAtUtc: '2026-12-01T08:00:01Z',
    deliveredAtUtc: '2026-12-01T08:00:05Z',
    readAtUtc: null,
    failedAtUtc: null
};
