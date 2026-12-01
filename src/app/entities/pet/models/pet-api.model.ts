import type { PetAlertsDto } from '@/app/shared/pet-alerts/pet-alerts.utils';
/** Ham API DTO’ları — Swagger ile uyumlu; eksik alanlar ileride genişletilebilir. */

export interface PetListItemDto {
    id: string;
    tenantId?: string;
    clientId?: string | null;
    /** Sahibin adı — aynı adlı hastaları listede ayırt etmek için. */
    clientName?: string | null;
    name?: string | null;
    speciesId?: string | null;
    speciesName?: string | null;
    breedId?: string | null;
    breedName?: string | null;
    breed?: string | null;
    colorId?: string | null;
    colorName?: string | null;
    /** Eski yanıtlar: düz metin renk (gösterim yedeği). */
    color?: string | null;
    weight?: number | null;
    /** `Active` | `Deceased` (sayı `1`/`2` de olabilir); eski yanıtta yok → aktif. */
    status?: string | number | null;
}

export interface PetListItemDtoPagedResult {
    items?: PetListItemDto[] | null;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** GET /pets/{id} — ırk/cinsiyet `breedId` / `gender` ile hizalanır; metin yedekleri `breedName` / `breed`. */
export interface PetDetailDto {
    id: string;
    tenantId?: string;
    clientId?: string | null;
    name?: string | null;
    speciesId?: string | null;
    speciesName?: string | null;
    /** Referans ırk kimliği (edit form `breedId` seçici). */
    breedId?: string | null;
    breedName?: string | null;
    breed?: string | null;
    /** Backend `PetGender` (1=Male, 2=Female) veya metin; form `male`/`female` mapper’da çözülür. */
    gender?: string | number | null;
    birthDate?: string | null;
    birthDateUtc?: string | null;
    /** Doğum tarihi yaklaşık yaştan hesaplandı (süreç denetimi bulgu 2). */
    birthDateIsApproximate?: boolean | null;
    colorId?: string | null;
    colorName?: string | null;
    /** Eski okuma yedeği. */
    color?: string | null;
    /** Kürk deseni (renk kataloğunun `kind = Pattern` satırı). */
    patternId?: string | null;
    patternName?: string | null;
    weight?: number | null;
    microchipNumber?: string | null;
    passportOrTagNumber?: string | null;
    specialProtocolNumber?: string | null;
    /** HBS hayvan kimlik no (ADR-036); eski yanıtta yok. */
    hbsAnimalId?: string | null;
    isNeutered?: boolean | null;
    notes?: string | null;
    ownerId?: string | null;
    /** Yeni contract: sahip metin alanları (öncelikli okuma). */
    clientName?: string | null;
    clientPhone?: string | null;
    clientEmail?: string | null;
    /** Eski / alternatif sahip alanları (mapper yedeği). */
    ownerName?: string | null;
    ownerPhone?: string | null;
    vaccinationsSummary?: PetVaccinationsSummaryDto | null;
    examinationsSummary?: PetExaminationsSummaryDto | null;
    appointmentsSummary?: PetAppointmentsSummaryDto | null;
    /** Hayvan uyarıları (sözleşme: hiçbir zaman null; eski yanıtta alan olmayabilir). */
    petAlerts?: PetAlertsDto | null;
    /** `Active` | `Deceased`; eski yanıtta yok → aktif. */
    status?: string | number | null;
    /** Vefat tarihi `yyyy-MM-dd` (İstanbul günü); yalnız `Deceased` iken dolu olabilir. */
    deceasedOn?: string | null;
    /** Base64 eşzamanlılık belirteci; `PUT /pets/{id}/status` için zorunlu. */
    rowVersion?: string | null;
    /** Doluysa hasta silinmiş (ADR-054); yazma 409 `Pets.Deleted`. */
    deletedAtUtc?: string | null;
    /** Silen kullanıcının görünen adı ("Silinenler" listesiyle aynı çözüm); aktif kayıtta ya da bulunamazsa `null`. */
    deletedByUserName?: string | null;
    /** Müşterisiyle birlikte silindi; müşteri geri yüklenince hasta da gelir. */
    deletedWithClient?: boolean | null;
}

/** `PUT /pets/{id}/status` gövdesi ve yanıtı (`PET_STATUS_CLIENT_CONTACT_API_CONTRACT.md` §1). */
export interface PetStatusUpdateRequestDto {
    status: 'Active' | 'Deceased';
    deceasedOn?: string;
    rowVersion: string;
}

export interface PetStatusUpdateResultDto {
    id: string;
    status?: string | number | null;
    deceasedOn?: string | null;
    rowVersion?: string | null;
}

export interface PetVaccinationsSummaryDto {
    totalCount?: number;
    items?: { id: string; name?: string | null }[] | null;
}

export interface PetExaminationsSummaryDto {
    totalCount?: number;
    lastExaminedAtUtc?: string | null;
}

export interface PetAppointmentsSummaryDto {
    totalCount?: number;
    upcomingCount?: number | null;
}

/** GET /pets/{id}/history-summary — hasta geçmişi özeti (blok başına en fazla 10 kayıt). */
export interface PetHistorySummaryDto {
    petId: string;
    petName?: string | null;
    clientId?: string | null;
    clientName?: string | null;
    recentAppointments?: PetHistoryAppointmentItemDto[] | null;
    recentExaminations?: PetHistoryExaminationItemDto[] | null;
    recentTreatments?: PetHistoryTreatmentItemDto[] | null;
    recentPrescriptions?: PetHistoryPrescriptionItemDto[] | null;
    recentLabResults?: PetHistoryLabResultItemDto[] | null;
    recentHospitalizations?: PetHistoryHospitalizationItemDto[] | null;
    recentPayments?: PetHistoryPaymentItemDto[] | null;
    /** Yetki yok nedeniyle boş bırakılan bloklar (`Appointments`, `Examinations`, …); boş blok + listede yok = kayıt yok. */
    omittedBlocks?: string[] | null;
}

export interface PetHistoryAppointmentItemDto {
    id: string;
    scheduledAtUtc?: string | null;
    status?: number | string | null;
    appointmentType?: number | string | null;
    appointmentTypeName?: string | null;
    notes?: string | null;
    clinicName?: string | null;
}

export interface PetHistoryExaminationItemDto {
    id: string;
    examinedAtUtc?: string | null;
    visitReason?: string | null;
    clinicName?: string | null;
}

export interface PetHistoryTreatmentItemDto {
    id: string;
    treatmentDateUtc?: string | null;
    title?: string | null;
    clinicName?: string | null;
}

export interface PetHistoryPrescriptionItemDto {
    id: string;
    prescribedAtUtc?: string | null;
    title?: string | null;
    clinicName?: string | null;
}

export interface PetHistoryLabResultItemDto {
    id: string;
    resultDateUtc?: string | null;
    testName?: string | null;
    status?: string | null;
    requestedAtUtc?: string | null;
    awaitingInterpretation?: boolean | null;
    clinicName?: string | null;
}

export interface PetHistoryHospitalizationItemDto {
    id: string;
    admittedAtUtc?: string | null;
    reason?: string | null;
    dischargedAtUtc?: string | null;
    isActive?: boolean | null;
    clinicName?: string | null;
}

export interface PetHistoryPaymentItemDto {
    id: string;
    paidAtUtc?: string | null;
    amount?: number | null;
    currency?: string | null;
    method?: number | string | null;
    clinicName?: string | null;
}

/**
 * POST /pets gövdesi — camelCase (Swagger ile doğrulanmalı).
 * Opsiyonel alanlar backend’de yoksa mapper’da çıkarılabilir.
 */
export interface PetCreateRequestDto {
    /** Opsiyonel: yok = dokunma; [] = temizle; dolu = küme bu liste olur. */
    alertFlags?: string[];
    /** Opsiyonel: yok = dokunma; "" = notu temizle (en çok 200). */
    alertNote?: string;
    clientId: string;
    name: string;
    speciesId: string;
    /** Yeni contract: referans kimliği */
    breedId?: string | null;
    /** Geçici geri uyumluluk: eski backend text `breed` bekleyebilir. */
    breed?: string | null;
    /** Backend `PetGender` enum: Male = 1, Female = 2. Boşsa alan gönderilmez. */
    gender?: number | null;
    /** DateOnly (yyyy-MM-dd) */
    birthDate?: string | null;
    /** Doğum tarihi yerine yaklaşık yaş (ay); sunucu tarihi hesaplar (süreç denetimi bulgu 2). */
    approximateAgeMonths?: number | null;
    colorId?: string | null;
    patternId?: string | null;
    weight?: number | null;
    microchipNumber?: string | null;
    passportOrTagNumber?: string | null;
    specialProtocolNumber?: string | null;
    /** PUT'ta alan yok = dokunma, `''` = temizle (`INVOICING_IDENTITY_API_CONTRACT.md` §4). */
    hbsAnimalId?: string | null;
    isNeutered?: boolean | null;
    notes?: string | null;
}
