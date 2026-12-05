/**
 * Backend Veteriner API — reçete (prescription) DTO’ları.
 *
 * Write/read `title` / `content` / `notes` / `followUpDateUtc` ve yapılandırılmış satırlar (`items`, `docs/PRESCRIPTION_ITEMS_API_CONTRACT.md`).
 * Satırda doz, birim ve parti/seri no vardır (ADR-036, `HBS_ASSISTANT_API_CONTRACT.md` §2); reçete stok düşmez.
 */

import type { HbsEntryDto, HbsEntryStatus } from '@/app/entities/hbs/models/hbs.model';
import type { DocumentSignatoryDto } from '@/app/entities/printout/models/printout.model';

export interface PrescriptionListItemDto {
    id: string;
    tenantId?: string | null;
    clinicId?: string | null;
    petId?: string | null;
    petName?: string | null;
    clientId?: string | null;
    clientName?: string | null;
    prescribedAtUtc?: string | null;
    title?: string | null;
    examinationId?: string | null;
    treatmentId?: string | null;
    followUpDateUtc?: string | null;
    hbsStatus?: HbsEntryStatus | null;
    /** `Active` | `Cancelled` (RECORD-008). */
    status?: string | null;
    addedAfterFinalization?: boolean | null;
}

export interface PrescriptionListItemDtoPagedResult {
    items?: PrescriptionListItemDto[] | null;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** Detay yanıtındaki satır; eski (serbest metin) reçetelerde `items` boş dizidir. */
export interface PrescriptionItemDto {
    id: string;
    sortOrder: number;
    name: string;
    productId?: string | null;
    instructions?: string | null;
    quantity?: number | null;
    dose?: string | null;
    unit?: string | null;
    lotNumber?: string | null;
}

/** İstek satırı: `sortOrder` sunucuda atanır; `id` yalnız PUT'ta mevcut satırı yerinde günceller (kimlik korunur, RECORD-008); `unit` boşsa ve ürün seçiliyse ürünün stok birimi kopyalanır. */
export interface PrescriptionItemWriteDto {
    id?: string | null;
    name: string;
    productId?: string | null;
    instructions?: string | null;
    quantity?: number | null;
    dose?: string | null;
    unit?: string | null;
    lotNumber?: string | null;
}

export interface PrescriptionDetailDto {
    id: string;
    tenantId?: string | null;
    clinicId?: string | null;
    petId?: string | null;
    petName?: string | null;
    clientId?: string | null;
    clientName?: string | null;
    examinationId?: string | null;
    treatmentId?: string | null;
    prescribedAtUtc?: string | null;
    title?: string | null;
    content?: string | null;
    notes?: string | null;
    followUpDateUtc?: string | null;
    createdAtUtc?: string | null;
    updatedAtUtc?: string | null;
    items?: PrescriptionItemDto[] | null;
    /** e-Reçete geri kaydı (ADR-036 Dilim 2). */
    hbs?: HbsEntryDto | null;
    /** RECORD-008: `Active` | `Cancelled`; iptal alanları yalnız iptalde dolu. */
    status?: string | null;
    cancelledAtUtc?: string | null;
    cancelledByName?: string | null;
    cancelReason?: string | null;
    /** Eşzamanlılık sürümü (ADR-043 K5); PUT ve iptale aynen geri gönderilir. */
    rowVersion?: string | null;
    addedAfterFinalization?: boolean | null;
    lateEntryReason?: string | null;
    /** Çıktıdaki okunur belge no, ör. `R-261206-3F9A2C` (`PRINTOUTS_API_CONTRACT.md`). */
    documentNumber?: string | null;
    /** Reçeteyi yazan hekim; eski kayıtta `null`. */
    prescribedBy?: DocumentSignatoryDto | null;
}

/** POST / PUT body — alan adları API ile uyumlu. */
export interface PrescriptionWriteRequestDto {
    clinicId: string;
    petId: string;
    examinationId?: string | null;
    treatmentId?: string | null;
    prescribedAtUtc: string;
    title: string;
    content: string;
    notes?: string | null;
    followUpDateUtc?: string | null;
    /** Alan yok/`null`: mevcut satırlara dokunulmaz (PUT); `[]`: tüm satırlar silinir; dolu: tümü değiştirilir. */
    items?: PrescriptionItemWriteDto[] | null;
    /** Bağlı muayene kesinleşmişse zorunlu (5–500, sonradan ekleme); yalnız POST. */
    lateEntryReason?: string | null;
    /** Yalnız PUT; GET'ten alınan sürüm (zorunlu, `PRESCRIPTION_ITEMS_API_CONTRACT.md` §9). */
    rowVersion?: string;
}
