import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PortalApiClient } from '@portal/app/core/api/portal-api.client';
import { PORTAL_ENDPOINTS } from '@portal/app/core/api/portal-endpoints';
import { PortalPage, portalPageParams } from '@portal/app/core/api/portal-page';

/** Bağın mesajlaşma durumu (`MESSAGING_API_CONTRACT.md` §4). */
export interface PortalMessagingStatus {
    /** Klinik mesajlaşmayı açtı; kapalıyken eski yazışma yine okunur. */
    readonly canWrite: boolean;
    readonly clinicName: string;
    readonly clinicPhone: string | null;
    /** Çalışma saati girilmemişse `null`: açık/kapalı bilgisi yazılmaz. */
    readonly isClinicOpen: boolean | null;
    readonly opensAtUtc: string | null;
    readonly hasConversations: boolean;
    readonly unreadConversationCount: number;
}

export interface PortalConversation {
    readonly id: string;
    readonly petId: string | null;
    readonly petName: string | null;
    readonly status: 'Open' | 'Closed';
    readonly lastMessageAtUtc: string;
    readonly lastMessageText: string | null;
    readonly lastMessageFromOwner: boolean;
    readonly lastMessageAuthorName: string | null;
    readonly lastMessageAttachmentCount: number;
    readonly hasUnread: boolean;
}

export interface PortalMessageFile {
    readonly id: string;
    readonly fileName: string;
    readonly contentType: string;
    readonly sizeBytes: number;
}

export type PortalConversationEntryKind = 'OwnerMessage' | 'ClinicMessage' | 'AppointmentCreated' | 'AfterHoursNotice';

export interface PortalConversationEntry {
    readonly id: string;
    readonly sequence: number;
    readonly kind: PortalConversationEntryKind;
    readonly createdAtUtc: string;
    readonly text: string | null;
    readonly authorName: string | null;
    readonly authorTitle: string | null;
    /** Randevunun ya da kliniğin açılış zamanı. */
    readonly eventAtUtc: string | null;
    readonly files: readonly PortalMessageFile[];
}

export interface PortalConversationDetail {
    readonly conversation: PortalConversation;
    readonly entries: readonly PortalConversationEntry[];
    readonly hasEarlier: boolean;
    readonly lastSequence: number;
}

/** Yeni konuşma (`petId` boşsa genel konu) ya da var olan konuşma. */
export type PortalMessageTarget = { readonly conversationId: string } | { readonly petId: string | null };

@Injectable({ providedIn: 'root' })
export class PortalMessagesApi {
    private readonly api = inject(PortalApiClient);

    status(linkId: string): Observable<PortalMessagingStatus> {
        return this.api.get<PortalMessagingStatus>(PORTAL_ENDPOINTS.messaging(linkId));
    }

    conversations(linkId: string, page: number): Observable<PortalPage<PortalConversation>> {
        return this.api.get<PortalPage<PortalConversation>>(PORTAL_ENDPOINTS.conversations(linkId), portalPageParams(page));
    }

    /** `before`: bu sıra numarasından önceki kayıtlar; verilmezse son sayfa. */
    conversation(linkId: string, id: string, before?: number): Observable<PortalConversationDetail> {
        return this.api.get<PortalConversationDetail>(PORTAL_ENDPOINTS.conversation(linkId, id), before ? new HttpParams().set('before', before) : undefined);
    }

    markRead(linkId: string, id: string, sequence: number): Observable<void> {
        return this.api.post<void>(PORTAL_ENDPOINTS.conversationRead(linkId, id), { sequence });
    }

    /** `requestId` yeniden denemede aynı kalır; sunucu mesajı ikinci kez kaydetmez. */
    send(linkId: string, target: PortalMessageTarget, requestId: string, text: string, files: readonly File[]): Observable<PortalConversationDetail> {
        const form = new FormData();

        form.append('requestId', requestId);

        if ('conversationId' in target) {
            form.append('conversationId', target.conversationId);
        } else if (target.petId) {
            form.append('petId', target.petId);
        }

        if (text.trim()) {
            form.append('text', text.trim());
        }

        files.forEach((file) => form.append('files', file, file.name));

        return this.api.post<PortalConversationDetail>(PORTAL_ENDPOINTS.messages(linkId), form);
    }

    file(linkId: string, conversationId: string, fileId: string): Observable<Blob> {
        return this.api.getBlob(PORTAL_ENDPOINTS.conversationFile(linkId, conversationId, fileId));
    }
}
