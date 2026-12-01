/**
 * Tedavi — UI view modelleri.
 */

export interface TreatmentListItemVm {
    id: string;
    clinicId: string | null;
    petId: string | null;
    petName: string;
    clientId: string | null;
    clientName: string;
    treatmentDateUtc: string | null;
    title: string;
    examinationId: string | null;
    followUpDateUtc: string | null;
    /** Yalnız "İptal edilenleri göster" açıkken `true` olabilir. */
    isCancelled?: boolean;
}

export interface TreatmentDetailVm {
    id: string;
    clinicId: string | null;
    petId: string | null;
    petName: string;
    clientId: string | null;
    clientName: string;
    examinationId: string | null;
    treatmentDateUtc: string | null;
    title: string;
    description: string;
    notes: string;
    followUpDateUtc: string | null;
    createdAtUtc: string | null;
    updatedAtUtc: string | null;
    /** Yazma çağrılarına aynen geri gönderilir. */
    rowVersion: string;
    /** Gerekçeli iptal (ADR-043 AK-2): iptal edilen tedavi değiştirilemez. */
    cancelledAtUtc: string | null;
    cancelReason: string | null;
    /** Kesinleşmiş muayeneye sonradan eklendi; gerekçesi `lateEntryReason` (ADR-043 AK-6). */
    addedAfterFinalization: boolean;
    lateEntryReason: string | null;
}

export interface TreatmentEditVm {
    id: string;
    clinicId: string;
    clientId: string;
    petId: string;
    clientName: string | null;
    petName: string | null;
    examinationId: string;
    treatmentDateUtc: string | null;
    title: string;
    description: string;
    notes: string;
    followUpDateInput: string;
    rowVersion: string;
    isCancelled: boolean;
}
