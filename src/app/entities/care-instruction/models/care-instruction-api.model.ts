/**
 * Bakım talimatı (CareInstruction) API DTO'ları — `docs/HOSPITALIZATION_MODEL_API_CONTRACT.md` §6.
 * Yalnızca mapper ve servis kullanır.
 */
import type { AiProvenanceDto } from '@/app/entities/ai/models/ai-api.model';

export interface CareInstructionDto {
    id: string;
    clinicId: string;
    petId: string;
    hospitalizationId?: string | null;
    examinationId?: string | null;
    visitId?: string | null;
    text: string;
    createdAtUtc: string;
    updatedAtUtc?: string | null;
    rowVersion: string;
    /** Kabul edilmiş AI-004 taslağının izi (`AI_DRAFTS_API_CONTRACT.md` §8); eski yanıtta yok. */
    aiProvenance?: AiProvenanceDto[] | null;
    /** Hasta sahibine son e-postayla gönderim (§13); hiç gönderilmediyse yok. */
    lastEmailedAtUtc?: string | null;
}

/** `POST …/{id}/send-email` yanıtı (§13); adres maskelidir. */
export interface CareInstructionSendEmailResultDto {
    sentAtUtc: string;
    maskedEmail: string;
}

export interface CareInstructionPagedResultDto {
    items?: CareInstructionDto[] | null;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** POST gövdesi; bağlar oluşturulduktan sonra değişmez. */
export interface CareInstructionCreateRequestDto {
    clinicId: string;
    petId: string;
    hospitalizationId?: string | null;
    examinationId?: string | null;
    visitId?: string | null;
    text: string;
}

/** PUT gövdesi: yalnız metin değişir. */
export interface CareInstructionUpdateRequestDto {
    text: string;
    rowVersion: string;
    /** Kabul edilmiş AI-004 taslağının izi (`AI_DRAFTS_API_CONTRACT.md` §8); eski yanıtta yok. */
    aiProvenance?: AiProvenanceDto[] | null;
}

/** PUT yanıtı (200). */
export interface CareInstructionWriteResultDto {
    id: string;
    rowVersion: string;
    /** Kabul edilmiş AI-004 taslağının izi (`AI_DRAFTS_API_CONTRACT.md` §8); eski yanıtta yok. */
    aiProvenance?: AiProvenanceDto[] | null;
}
