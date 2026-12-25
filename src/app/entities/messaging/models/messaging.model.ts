/**
 * Klinik–hasta sahibi mesajlaşması (`docs/MESSAGING_API_CONTRACT.md`, ADR-060). Yanıt alanları görünümde olduğu gibi kullanılır; ayrı
 * görünüm modeli yok.
 */
export type ConversationStatus = 'Open' | 'Closed';
/** Açık konuşmada söz sırası: `Clinic` "Sıra bizde". */
export type ConversationTurn = 'Clinic' | 'Owner';
export type ConversationFilter = 'All' | 'Mine' | 'Veterinarian' | 'WithoutPet';
export type ConversationWriteBlock = 'Disabled' | 'ClientNotOnPortal' | 'Closed';
export type ConversationEntryKind = 'OwnerMessage' | 'ClinicMessage' | 'Assigned' | 'Closed' | 'Reopened' | 'PetLinked' | 'AppointmentCreated' | 'FollowUpCreated' | 'AfterHoursNotice';

/** Menü sayısı, Bugün çipi ve sayfa başlığının ortak kaynağı. Mesajlaşma kapalıysa sayılar 0. */
export interface MessagingSummary {
    isEnabled: boolean;
    awaitingClinicCount: number;
    awaitingOwnerCount: number;
    mineCount: number;
    veterinarianCount: number;
    withoutPetCount: number;
    closedTodayCount: number;
    oldestAwaitingSinceUtc: string | null;
}

export interface ConversationListItem {
    id: string;
    status: ConversationStatus;
    turn: ConversationTurn;
    clientId: string;
    clientName: string;
    petId: string | null;
    petName: string | null;
    speciesName: string | null;
    assignedUserId: string | null;
    assignedName: string | null;
    assignedIsVeterinarian: boolean;
    awaitingSinceUtc: string | null;
    lastMessageAtUtc: string;
    lastMessageText: string | null;
    lastMessageFromOwner: boolean;
    lastMessageAttachmentCount: number;
    messageCount: number;
    closedAtUtc: string | null;
}

export interface ConversationFile {
    id: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
}

export interface ConversationEntry {
    id: string;
    sequence: number;
    kind: ConversationEntryKind;
    createdAtUtc: string;
    text: string | null;
    authorName: string | null;
    authorTitle: string | null;
    /** Devredilen kişi ya da bağlanan hasta. */
    targetName: string | null;
    /** Oluşan randevu ya da hasta kimliği. */
    relatedId: string | null;
    /** Randevu, tekrar arama ya da kliniğin açılış zamanı. */
    eventAtUtc: string | null;
    files: ConversationFile[];
}

export interface ConversationDetail {
    conversation: ConversationListItem;
    clientPhone: string | null;
    petBreed: string | null;
    petBirthDate: string | null;
    /** Hasta sahibinin okuduğu son kayıt. */
    ownerLastReadSequence: number;
    lastSequence: number;
    canWrite: boolean;
    writeBlockedReason: ConversationWriteBlock | null;
    ownerLastSeenAtUtc: string | null;
    entries: ConversationEntry[];
    hasEarlier: boolean;
}

export interface ConversationEntriesPage {
    entries: ConversationEntry[];
    hasEarlier: boolean;
}

/** Müşterinin görüşme defterindeki "Portal" satırı. */
export interface ClientConversation {
    conversation: ConversationListItem;
    replierNames: string[];
    recentMessages: ConversationEntry[];
}

export interface MessagingAssignee {
    userId: string;
    name: string;
    title: string | null;
    isVeterinarian: boolean;
}

export interface MessagingSettings {
    clinicId: string;
    isEnabled: boolean;
    afterHoursNoticeEnabled: boolean;
    /** Hasta sahibi portalı klinikte kapalıysa mesajlaşma da çalışmaz. */
    isPortalOpen: boolean;
    updatedAtUtc: string | null;
}

export interface MessagingPage<T> {
    items: T[];
    /** Bütün sayfalardaki satır. */
    total: number;
}

export interface ConversationListQuery {
    status: ConversationStatus;
    filter: ConversationFilter;
    search: string;
    page: number;
    pageSize: number;
}

/** Yazılan mesaj; `requestId` yeniden denemede aynı kalır, sunucu ikinci kez kaydetmez. */
export interface MessageDraft {
    requestId: string;
    text: string;
    files: readonly File[];
}
