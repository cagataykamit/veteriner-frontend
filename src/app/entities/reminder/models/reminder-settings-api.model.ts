export interface ReminderSettingsDto {
    appointmentRemindersEnabled: boolean;
    appointmentReminderHoursBefore: number;
    vaccinationRemindersEnabled: boolean;
    vaccinationReminderDaysBefore: number;
    emailChannelEnabled: boolean;
    updatedAtUtc: string | null;
    /** Etkin değer (sunucu kuralı): anahtar ve e-posta kanalı açık; hatırlatma gerçekten gider. */
    sendsAppointmentReminders: boolean;
    sendsVaccinationReminders: boolean;
}

export interface ReminderSettingsUpdateRequestDto {
    appointmentRemindersEnabled: boolean;
    appointmentReminderHoursBefore: number;
    vaccinationRemindersEnabled: boolean;
    vaccinationReminderDaysBefore: number;
    emailChannelEnabled: boolean;
}
