import type { StoredFileDto, StoredFileVm } from '@/app/shared/files/stored-file.model';

/** Belgenin bağlı olduğu kart (`docs/CARD_DOCUMENTS_API_CONTRACT.md` §1). */
export type CardDocumentSubject = 'Pet' | 'Client';

/** Belge türü; sunucu adıyla aynı (sözleşme §1 "Türler"). */
export type CardDocumentCategory = 'LabResult' | 'Photo' | 'Consent' | 'PreviousRecord' | 'Report' | 'Other';

export interface CardDocumentDto {
    id: string;
    subject: CardDocumentSubject | string;
    subjectId: string;
    category: CardDocumentCategory | string;
    description?: string | null;
    clinicId: string;
    createdByUserId?: string | null;
    createdByName?: string | null;
    createdAtUtc: string;
    file: StoredFileDto;
}

export interface CardDocumentVm {
    id: string;
    category: CardDocumentCategory;
    description: string | null;
    createdByName: string | null;
    createdAtUtc: string;
    file: StoredFileVm;
}

/** Yükleme isteği: tek dosya, tür ve isteğe bağlı açıklama. */
export interface CardDocumentUploadRequest {
    file: File;
    category: CardDocumentCategory;
    description: string | null;
}

export type CardDocumentUploadEvent = { type: 'progress'; percent: number } | { type: 'done'; document: CardDocumentVm };
