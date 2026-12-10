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
    /** "Arandı" ile kapatıldıysa zaman; açıksa boş. */
    followUpDoneAtUtc?: string | null;
    followUpDoneByName?: string | null;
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
    followUpDoneAtUtc: string | null;
    followUpDoneByName: string | null;
    createdByName: string | null;
    edited: boolean;
    canEdit: boolean;
}

/** "Arandı" gövdesi (sözleşme, `follow-up-done`): sonuç notu yeni görüşme kaydı olur; yeni gün yalnız sonuç notuyla. */
export interface ClientContactFollowUpDoneInput {
    channel?: ClientContactChannel | null;
    resultText?: string | null;
    nextFollowUpOn?: string | null;
}

export interface ClientContactFollowUpDoneDto {
    note: ClientContactNoteDto;
    resultNote?: ClientContactNoteDto | null;
}

export interface ClientContactFollowUpDoneVm {
    note: ClientContactNoteVm;
    resultNote: ClientContactNoteVm | null;
}

/** Bugün "Tekrar ara" listesinin satırı (`OPEN_ITEMS_API_CONTRACT.md` madde 11). */
export interface DueFollowUpDto {
    noteId: string;
    clientId: string;
    clientName: string;
    clientPhone?: string | null;
    petId?: string | null;
    petName?: string | null;
    channel: ClientContactChannel | string;
    text: string;
    contactedAtUtc: string;
    followUpOn: string;
    createdByName?: string | null;
}

export interface DueFollowUpsDto {
    totalCount: number;
    items: DueFollowUpDto[];
    page: number;
    pageSize: number;
}

export interface DueFollowUpVm {
    noteId: string;
    clientId: string;
    clientName: string;
    clientPhone: string | null;
    petName: string | null;
    channel: ClientContactChannel;
    text: string;
    followUpOn: string;
    createdByName: string | null;
}

export interface DueFollowUpsVm {
    totalCount: number;
    items: DueFollowUpVm[];
    page: number;
}

/** Ekleme ve düzenleme gövdesi (sözleşme §3). `contactedAtUtc` boşsa sunucu şimdiyi (eklemede) ya da mevcut zamanı (düzenlemede) kullanır. */
export interface ClientContactNoteInput {
    channel: ClientContactChannel;
    text: string;
    contactedAtUtc: string | null;
    petId: string | null;
    followUpOn: string | null;
}
