import type { PlanFeatureCode } from '@/app/core/tenant/models/tenant-access-state-vm.model';

/** Otomatik hatırlatıcı kuralı — `AUTOMATED_REMINDERS_API_CONTRACT.md` §3. Kural ve sınırlar backend'dedir. */
export type ClinicReminderRuleType = 'FollowUp' | 'Debt' | 'NoReturn';

export interface ClinicReminderRuleDto {
    readonly ruleType: ClinicReminderRuleType;
    readonly isEnabled: boolean;
    readonly days: number;
    readonly defaultDays: number;
    readonly minDays: number;
    readonly maxDays: number;
    /** `false`: ticari ileti kuralı ve kliniğin ticari ileti kapısı kapalı (ADR-046); kural açık olsa da e-posta gitmez. */
    readonly sendingAvailable: boolean;
    /**
     * Kuralı açmak ve çalıştırmak için gereken paket özelliği; `null` ise her pakette (2026-12-06: yalnız ticari `NoReturn` →
     * `AutomatedReminders`). Kiracıda açık olup olmadığı `access-state`'ten okunur; kural adı burada eşlenmez.
     */
    readonly requiredPlanFeature: PlanFeatureCode | null;
    readonly updatedAtUtc: string | null;
}

/** Kliniğin ticari ileti kapısı (ADR-046; sözleşme §2). Beyan metni backend'dedir. */
export interface ClinicMarketingGateDto {
    readonly isEnabled: boolean;
    readonly declarationText: string;
    readonly declarationVersion: string;
    readonly declaredAtUtc: string | null;
    readonly declaredByUserId: string | null;
    readonly updatedAtUtc: string | null;
}

export interface ClinicReminderRulesDto {
    readonly clinicId: string;
    readonly rules: readonly ClinicReminderRuleDto[];
    readonly marketingGate: ClinicMarketingGateDto;
}

export interface ClinicReminderRuleUpdateDto {
    readonly ruleType: ClinicReminderRuleType;
    readonly isEnabled: boolean;
    readonly days: number;
}

/** Ayar ekranı metni: başlık, N'in iki yanı ve ne zaman gittiği. */
export const CLINIC_REMINDER_RULE_TEXT: Readonly<Record<ClinicReminderRuleType, { title: string; before: string; after: string; detail: string }>> = {
    FollowUp: {
        title: 'Kontrol muayenesi',
        before: 'Kontrol tarihinden',
        after: 'gün önce',
        detail: 'Tedavide kontrol tarihi yazılıysa hasta sahibine gider. Hastanın planlı randevusu varsa gitmez.'
    },
    Debt: {
        title: 'Ödenmemiş bakiye',
        before: 'Vadesiz ücretin üzerinden',
        after: 'gün geçince',
        detail: 'Vadesi girilmiş ücrette gün sayısı kullanılmaz; ileti vadeden sonraki gün gider ve vade tarihini yazar. İletide tutar yazılmaz. Aynı borç için bir kez gider; bağlanmamış ödemesi ya da kredisi olan müşteriye gitmez.'
    },
    NoReturn: {
        title: 'Uzun süredir gelmedi',
        before: 'Son gelişin üzerinden',
        after: 'gün geçince',
        detail: 'Ticari iletidir: planlı randevusu olmayan hayvanın, bu klinik için ticari ileti onayı veren sahibine gider. Konu satırında "Tanıtım" yazar, iletide ret bağlantısı bulunur.'
    }
};
