/** WhatsApp hatırlatmasının konusu (Veteriner `docs/WHATSAPP_REMINDERS_API_CONTRACT.md`). */
export type WhatsAppReminderTarget = 'Appointment' | 'Vaccination';

/** Satır neden gönderilemez: geçerli cep telefonu yok ya da müşteri hatırlatma istemiyor. */
export type WhatsAppReminderBlock = 'PhoneMissing' | 'RemindersOptedOut';

/** Gecikmiş aşı kapsamı: son 1 ay ya da tamamı (ADR-028 eki: 1 ay yalnız uyarıdır, veri gizlenmez). */
export type WhatsAppOverdueScope = 'Recent' | 'All';

export interface WhatsAppReminderSentDto {
    readonly sentAtUtc: string;
    readonly sentByName: string;
}

export interface WhatsAppReminderItemDto {
    readonly targetType: WhatsAppReminderTarget;
    readonly targetId: string;
    /** Randevuda başlangıç, aşıda vade (UTC). */
    readonly atUtc: string;
    readonly isOverdue: boolean;
    readonly clientId: string;
    readonly clientName: string;
    readonly petId: string;
    readonly petName: string;
    /** Aşı adı; randevuda `null`. */
    readonly title: string | null;
    /** Randevu türü (enum adı); aşıda `null`. */
    readonly appointmentType: string | null;
    readonly blocked: WhatsAppReminderBlock | null;
    readonly lastSent: WhatsAppReminderSentDto | null;
}

/** Bölüm, kullanıcının o kayıt türünü okuma izni yoksa `null`. */
export interface WhatsAppReminderListDto {
    /** `yyyy-MM-dd` */
    readonly appointmentDate: string;
    readonly vaccinationsFrom: string;
    readonly vaccinationsTo: string;
    readonly appointments: WhatsAppReminderItemDto[] | null;
    readonly vaccinations: WhatsAppReminderItemDto[] | null;
    readonly truncated: boolean;
}

export interface WhatsAppReminderListQuery {
    readonly clinicId?: string | null;
    readonly appointmentDate?: string | null;
    readonly vaccinationsFrom?: string | null;
    readonly vaccinationDays?: number | null;
    readonly overdueScope?: WhatsAppOverdueScope | null;
}

/** Gönderimin hedefi: müşteri ve randevu ya da aşı kaydı. */
export interface WhatsAppReminderSendBody {
    readonly clientId: string;
    readonly targetType: WhatsAppReminderTarget;
    readonly targetId: string;
}

export interface WhatsAppReminderSendResultDto {
    readonly url: string;
    readonly text: string;
    readonly phoneE164: string;
    readonly sent: WhatsAppReminderSentDto;
}
