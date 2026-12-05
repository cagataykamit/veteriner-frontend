/**
 * Reçete — UI view modelleri.
 */

import type { HbsEntryStatus, HbsEntryVm } from '@/app/entities/hbs/models/hbs.model';
import type { DocumentSignatoryVm } from '@/app/entities/printout/models/printout.model';

export interface PrescriptionListItemVm {
    id: string;
    clinicId: string | null;
    petId: string | null;
    petName: string;
    clientId: string | null;
    clientName: string;
    prescribedAtUtc: string | null;
    title: string;
    examinationId: string | null;
    treatmentId: string | null;
    followUpDateUtc: string | null;
    hbsStatus: HbsEntryStatus | null;
    /** RECORD-008. */
    isCancelled: boolean;
    addedAfterFinalization: boolean;
}

export interface PrescriptionDetailVm {
    id: string;
    clinicId: string | null;
    petId: string | null;
    petName: string;
    clientId: string | null;
    clientName: string;
    examinationId: string | null;
    treatmentId: string | null;
    prescribedAtUtc: string | null;
    title: string;
    content: string;
    notes: string;
    followUpDateUtc: string | null;
    createdAtUtc: string | null;
    updatedAtUtc: string | null;
    items: PrescriptionItemVm[];
    hbs: HbsEntryVm | null;
    /** İptal (RECORD-008): silinmez, değiştirilemez. */
    isCancelled: boolean;
    cancelledAtUtc: string | null;
    cancelledByName: string | null;
    cancelReason: string | null;
    /** Kesinleşmiş muayeneye sonradan eklendi; gerekçesi `lateEntryReason`. */
    addedAfterFinalization: boolean;
    lateEntryReason: string | null;
    rowVersion: string;
    /** Çıktıdaki okunur belge no; eski sunucuda `null`. */
    documentNumber: string | null;
    /** Reçete çıktısının imzası; bilinmiyorsa `null` (imza adsız). */
    prescribedBy: DocumentSignatoryVm | null;
}

export interface PrescriptionEditVm {
    id: string;
    clinicId: string;
    clientId: string;
    petId: string;
    clientName: string | null;
    petName: string | null;
    examinationId: string;
    treatmentId: string;
    prescribedAtUtc: string | null;
    title: string;
    content: string;
    notes: string;
    followUpDateInput: string;
    items: PrescriptionItemVm[];
    /** İptal edilmiş reçete düzenlenemez (RECORD-008). */
    isCancelled: boolean;
    /** Yazma çağrılarına aynen geri gönderilir. */
    rowVersion: string;
}

export interface PrescriptionItemVm {
    id: string;
    name: string;
    /** Katalog ürün bağı varsa kimlik; serbest satırda `null`. */
    productId: string | null;
    instructions: string;
    quantity: number | null;
    /** Uygulama başına doz (ör. "1 tablet"). */
    dose: string;
    /** Miktar birimi (ör. "kutu"). */
    unit: string;
    /** Parti/seri no. */
    lotNumber: string;
}
