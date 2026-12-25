import type { PortalConversation, PortalConversationDetail, PortalConversationEntry, PortalMessagingStatus } from './portal-messages.api';

/** Yalnız spec'ler: `MESSAGING_API_CONTRACT.md` §4 örnek yanıtları. */
export function messagingStatus(overrides: Partial<PortalMessagingStatus> = {}): PortalMessagingStatus {
    return { canWrite: true, clinicName: 'Merkez', clinicPhone: '+903125550000', isClinicOpen: true, opensAtUtc: null, hasConversations: true, unreadConversationCount: 0, ...overrides };
}

export function conversation(id: string, overrides: Partial<PortalConversation> = {}): PortalConversation {
    return {
        id,
        petId: 'pet-1',
        petName: 'Pamuk',
        status: 'Open',
        lastMessageAtUtc: '2026-12-25T08:00:00Z',
        lastMessageText: 'Bekleriz',
        lastMessageFromOwner: false,
        lastMessageAuthorName: 'Elif Kaya',
        lastMessageAttachmentCount: 0,
        hasUnread: false,
        ...overrides
    };
}

export function entry(sequence: number, overrides: Partial<PortalConversationEntry> = {}): PortalConversationEntry {
    return { id: `e${sequence}`, sequence, kind: 'OwnerMessage', createdAtUtc: '2026-12-25T08:00:00Z', text: `Metin ${sequence}`, authorName: null, authorTitle: null, eventAtUtc: null, files: [], ...overrides };
}

export function detail(c: PortalConversation, entries: readonly PortalConversationEntry[], hasEarlier = false): PortalConversationDetail {
    return { conversation: c, entries, hasEarlier, lastSequence: entries.at(-1)?.sequence ?? 0 };
}
