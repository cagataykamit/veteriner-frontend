/** Görüşme kanalı; sunucu adıyla aynı (`docs/CLIENT_CONTACT_NOTES_API_CONTRACT.md` §1 "Kanallar"). */
export type ClientContactChannel = 'Phone' | 'WhatsApp' | 'InPerson' | 'Other';

export interface ClientContactNoteDto {
    id: string;
    clientId: string;
    clinicId: string;
    contactedAtUtc: string;
    channel: ClientContactChannel | string;
    text: string;
    petId?: string | null;
    petName?: string | null;
    /** İstanbul günü, `yyyy-MM-dd`. */
    followUpOn?: string | null;
    createdByUserId?: string | null;
    createdByName?: string | null;
    createdAtUtc: string;
    updatedAtUtc?: string | null;
    updatedByName?: string | null;
    /** İsteği yapan kullanıcı bu notu düzenleyip silebilir mi (kural sunucuda). */
    canEdit?: boolean;
}

export interface ClientContactNoteVm {
    id: string;
    contactedAtUtc: string;
    channel: ClientContactChannel;
    text: string;
    petId: string | null;
    petName: string | null;
    followUpOn: string | null;
    createdByName: string | null;
    edited: boolean;
    canEdit: boolean;
}

/** Ekleme ve düzenleme gövdesi (sözleşme §3). `contactedAtUtc` boşsa sunucu şimdiyi (eklemede) ya da mevcut zamanı (düzenlemede) kullanır. */
export interface ClientContactNoteInput {
    channel: ClientContactChannel;
    text: string;
    contactedAtUtc: string | null;
    petId: string | null;
    followUpOn: string | null;
}
