import type { LabResultStatus } from '@/app/entities/lab-result/models/lab-result-vm.model';
import type { PetAlertsVm } from '@/app/shared/pet-alerts/pet-alerts.utils';
import type { PetLifeStatus } from '@/app/entities/pet/utils/pet-status.utils';
export interface PetListItemVm {
    id: string;
    /** Liste DTO’sunda varsa; client’a göre filtre için (API ClientId yok sayarsa yedek). */
    clientId: string | null;
    /** Sahibin adı; eski yanıtta yoksa boş. */
    clientName: string;
    /** Tür kimliği — aşı tanımı dropdown filtrelemesi vb. */
    speciesId: string | null;
    name: string;
    speciesName: string;
    breed: string;
    colorName: string;
    weight: string;
    status: PetLifeStatus;
}

export interface PetDetailVm {
    petAlerts: PetAlertsVm;
    id: string;
    name: string;
    /** Tür kimliği — referans veri ve aşı tanımı filtreleri. */
    speciesId: string | null;
    speciesName: string;
    breed: string;
    gender: string;
    birthDate: string | null;
    /** Doğum tarihi yaklaşık yaştan hesaplandı. */
    birthDateIsApproximate?: boolean;
    colorName: string;
    /** Kürk deseni adı; yoksa `—`. */
    patternName: string;
    weight: string;
    microchipNumber: string;
    passportOrTagNumber: string;
    specialProtocolNumber: string;
    /** HBS hayvan kimlik no (ADR-036). */
    hbsAnimalId: string;
    isNeutered: string;
    notes: string;
    /** Müteri detay rotası — `ownerId` veya `clientId`. */
    ownerId: string | null;
    /** Sahip: API `clientName` → yedek `ownerName`. */
    clientName: string;
    clientPhone: string;
    clientEmail: string;
    status: PetLifeStatus;
    /** `yyyy-MM-dd`; yalnız vefat edende ve girildiyse. */
    deceasedOn: string | null;
    /** Durum değişikliği için eşzamanlılık belirteci; yanıtta yoksa `null` (durum değiştirilemez). */
    rowVersion: string | null;
    /** Silinme anı (UTC, ADR-054); `null` = aktif. Silinen kart salt okunur açılır. */
    deletedAtUtc: string | null;
    /** Silen kullanıcının adı; bilinmiyorsa `null` (bant yalnız tarihi yazar). */
    deletedByUserName: string | null;
    /** Müşterisiyle birlikte silindi: geri yükleme müşteri kartından yapılır. */
    deletedWithClient: boolean;
    /**
     * Aşağıdaki üç özet, GET `/pets/{id}` gövdesindeki alanlarla map edilir.
     * Detay sayfası şu an bu blokları göstermez; hasta geçmişi için `PetHistorySummaryVm` / `history-summary` kullanılır (bilinçli ürün kararı; ayrı kart UI eklemeden önce backend anlamlılığını doğrulayın).
     */
    vaccinationsSummary: {
        totalCount: number;
        items: { id: string; name: string }[];
    };
    examinationsSummary: {
        totalCount: number;
        lastExaminedAtUtc: string | null;
    };
    appointmentsSummary: {
        totalCount: number;
        upcomingCount: number | null;
    };
}

/** GET /pets/{id}/history-summary — pet detay hasta geçmişi. */
export interface PetHistoryAppointmentItemVm {
    id: string;
    scheduledAtUtc: string | null;
    status: number | null;
    appointmentType: number | null;
    appointmentTypeName: string | null;
    notes: string | null;
    clinicName: string | null;
}

export interface PetHistoryExaminationItemVm {
    id: string;
    examinedAtUtc: string | null;
    visitReason: string;
    clinicName: string | null;
}

export interface PetHistoryTreatmentItemVm {
    id: string;
    treatmentDateUtc: string | null;
    title: string;
    clinicName: string | null;
}

export interface PetHistoryPrescriptionItemVm {
    id: string;
    prescribedAtUtc: string | null;
    title: string;
    clinicName: string | null;
}

export interface PetHistoryLabResultItemVm {
    id: string;
    resultDateUtc: string | null;
    testName: string;
    status: LabResultStatus | null;
    requestedAtUtc: string | null;
    awaitingInterpretation: boolean;
    clinicName: string | null;
}

export interface PetHistoryHospitalizationItemVm {
    id: string;
    admittedAtUtc: string | null;
    reason: string;
    dischargedAtUtc: string | null;
    isActive: boolean;
    clinicName: string | null;
}

export interface PetHistoryPaymentItemVm {
    id: string;
    paidAtUtc: string | null;
    amount: number | null;
    currency: string | null;
    method: unknown;
    clinicName: string | null;
}

/** `history-summary` `omittedBlocks` değerleri (yetki yok). */
export type PetHistoryBlockKey = 'Appointments' | 'Examinations' | 'Treatments' | 'Prescriptions' | 'LabResults' | 'Hospitalizations' | 'Payments';

export const PET_HISTORY_BLOCK_KEYS: readonly PetHistoryBlockKey[] = ['Appointments', 'Examinations', 'Treatments', 'Prescriptions', 'LabResults', 'Hospitalizations', 'Payments'];

export interface PetHistorySummaryVm {
    petId: string;
    petName: string;
    clientId: string | null;
    clientName: string;
    recentAppointments: PetHistoryAppointmentItemVm[];
    recentExaminations: PetHistoryExaminationItemVm[];
    recentTreatments: PetHistoryTreatmentItemVm[];
    recentPrescriptions: PetHistoryPrescriptionItemVm[];
    recentLabResults: PetHistoryLabResultItemVm[];
    recentHospitalizations: PetHistoryHospitalizationItemVm[];
    recentPayments: PetHistoryPaymentItemVm[];
    omittedBlocks: PetHistoryBlockKey[];
}

/** `PUT /pets/{id}/status`: vefat tarihi yalnız `Deceased` ile ve girildiyse gönderilir. */
export interface PetStatusUpdateRequest {
    status: PetLifeStatus;
    deceasedOn: string | null;
    rowVersion: string;
}

export interface PetStatusUpdateResult {
    status: PetLifeStatus;
    deceasedOn: string | null;
    rowVersion: string | null;
}

/** Edit form için ham değerlere yakın, canonical alanlar. */
export interface PetEditVm {
    /** Yanıtta petAlerts yoksa null: düzenleme uyarıya dokunmaz (kazara silme yok). */
    petAlerts: PetAlertsVm | null;
    id: string;
    clientId: string;
    name: string;
    speciesId: string;
    breedId: string;
    /** Irk listesinde yoksa seçici etiketi (sentetik seçenek). */
    breedName: string | null;
    gender: string;
    birthDateInput: string;
    colorId: string;
    /** Katalogda yoksa seçici etiketi (sentetik seçenek). */
    colorName: string | null;
    patternId: string;
    /** Katalogda yoksa (pasif desen) seçici etiketi. */
    patternName: string | null;
    weightStr: string;
    microchipNumber: string;
    passportOrTagNumber: string;
    specialProtocolNumber: string;
    /** HBS hayvan kimlik no (ADR-036). */
    hbsAnimalId: string;
    /** `null` = bilinmiyor (süreç denetimi bulgu 2). */
    isNeutered: boolean | null;
    notes: string;
}
