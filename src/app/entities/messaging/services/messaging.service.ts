import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, MonoTypeOperatorFunction, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type {
    ClientConversation,
    ConversationDetail,
    ConversationEntriesPage,
    ConversationListItem,
    ConversationListQuery,
    MessageDraft,
    MessagingAssignee,
    MessagingPage,
    MessagingSettings,
    MessagingSummary
} from '@/app/entities/messaging/models/messaging.model';
import { MESSAGING_PROBLEM_MESSAGES } from '@/app/entities/messaging/utils/messaging.utils';
import type { PagedResultDto } from '@/app/entities/online-booking/models/online-booking.model';
import type { StoredFileAccessUrlDto } from '@/app/shared/files/stored-file.model';
import { storedFileProblemMessage } from '@/app/shared/files/stored-file.utils';
import { messageFromHttpError, problemCodeFromHttpError } from '@/app/shared/utils/api-error.utils';
import { fileNameFromContentDisposition } from '@/app/shared/utils/file-download.utils';

/** Türkçe metin ve sunucu kodu; ekran bazı kodlarda konuşmayı yeniden yükler. */
export class MessagingError extends Error {
    constructor(
        message: string,
        readonly code: string | null
    ) {
        super(message);
    }
}

/** Mesajlar sayfası ve müşteri kartı uçları (`docs/MESSAGING_API_CONTRACT.md`). Hatalar `MessagingError` olarak döner. */
@Injectable({ providedIn: 'root' })
export class MessagingService {
    private readonly api = inject(ApiClient);

    summary(): Observable<MessagingSummary> {
        return this.api.get<MessagingSummary>(ApiEndpoints.messaging.summary()).pipe(toMessagingError('Mesaj sayıları yüklenemedi.'));
    }

    conversations(query: ConversationListQuery): Observable<MessagingPage<ConversationListItem>> {
        const { search, ...rest } = query;

        return this.api
            .get<PagedResultDto<ConversationListItem>>(ApiEndpoints.messaging.conversations(), new HttpParams({ fromObject: search.trim() ? { ...rest, search: search.trim() } : rest }))
            .pipe(map(toPage), toMessagingError('Mesajlar yüklenemedi.'));
    }

    conversation(id: string): Observable<ConversationDetail> {
        return this.api.get<ConversationDetail>(ApiEndpoints.messaging.conversation(id)).pipe(toMessagingError('Konuşma yüklenemedi.'));
    }

    /** `before` sıra numarasından önceki kayıtlar. */
    earlierEntries(id: string, before: number): Observable<ConversationEntriesPage> {
        return this.api.get<ConversationEntriesPage>(ApiEndpoints.messaging.action(id, 'entries'), new HttpParams({ fromObject: { before } })).pipe(toMessagingError('Önceki mesajlar yüklenemedi.'));
    }

    /** Müşteriye yeni mesaj; açık konuşma varsa sunucu mesajı ona ekler. */
    start(clientId: string, petId: string | null, draft: MessageDraft): Observable<ConversationDetail> {
        const form = messageForm(draft);

        form.append('clientId', clientId);

        if (petId) {
            form.append('petId', petId);
        }

        return this.api.post<ConversationDetail>(ApiEndpoints.messaging.conversations(), form).pipe(toMessagingError('Mesaj gönderilemedi.'));
    }

    reply(id: string, draft: MessageDraft): Observable<ConversationDetail> {
        return this.api.post<ConversationDetail>(ApiEndpoints.messaging.action(id, 'messages'), messageForm(draft)).pipe(toMessagingError('Mesaj gönderilemedi.'));
    }

    assign(id: string, userId: string): Observable<ConversationDetail> {
        return this.act(id, 'assign', { userId }, 'Konuşma devredilemedi.');
    }

    /** `lastSequence`: ekranda görülen son kayıt; bu sırada yeni mesaj geldiyse sunucu kapatmaz. */
    close(id: string, lastSequence: number): Observable<ConversationDetail> {
        return this.act(id, 'close', { lastSequence }, 'Konuşma kapatılamadı.');
    }

    reopen(id: string): Observable<ConversationDetail> {
        return this.act(id, 'reopen', {}, 'Konuşma geri açılamadı.');
    }

    linkPet(id: string, petId: string): Observable<ConversationDetail> {
        return this.act(id, 'pet', { petId }, 'Hasta bağlanamadı.');
    }

    recordAppointment(id: string, appointmentId: string): Observable<ConversationDetail> {
        return this.act(id, 'appointments', { appointmentId }, 'Randevu konuşmaya eklenemedi.');
    }

    /** `followUpOn`: İstanbul günü (`yyyy-MM-dd`); müşterinin görüşme defterine "Tekrar ara" notu düşer. */
    followUp(id: string, followUpOn: string): Observable<ConversationDetail> {
        return this.act(id, 'follow-up', { followUpOn }, 'Tekrar arama günü kaydedilemedi.');
    }

    assignees(): Observable<MessagingAssignee[]> {
        return this.api.get<MessagingAssignee[]>(ApiEndpoints.messaging.assignees()).pipe(toMessagingError('Çalışan listesi yüklenemedi.'));
    }

    clientConversations(clientId: string, page: number, pageSize: number): Observable<MessagingPage<ClientConversation>> {
        return this.api.get<PagedResultDto<ClientConversation>>(ApiEndpoints.messaging.clientConversations(clientId), new HttpParams({ fromObject: { page, pageSize } })).pipe(map(toPage), toMessagingError('Portal yazışmaları yüklenemedi.'));
    }

    /** `<img src>` için mutlak, kısa ömürlü imzalı adres. */
    fileUrl(id: string, fileId: string): Observable<string> {
        return this.api.post<StoredFileAccessUrlDto>(ApiEndpoints.messaging.file(id, fileId, 'access-url'), {}).pipe(
            map((r) => this.api.absoluteUrl(r.url)),
            toMessagingError('Dosya açılamadı.')
        );
    }

    fileContent(id: string, fileId: string): Observable<{ blob: Blob; fileName: string | null }> {
        return this.api.getBlob(ApiEndpoints.messaging.file(id, fileId, 'content')).pipe(
            map((res) => ({ blob: res.body ?? new Blob(), fileName: fileNameFromContentDisposition(res.headers.get('Content-Disposition')) })),
            toMessagingError('Dosya açılamadı.')
        );
    }

    /** Dosyanın kopyası hastanın (hasta yoksa müşterinin) belgelerine eklenir. */
    saveFileToCard(id: string, fileId: string): Observable<unknown> {
        return this.api.post<unknown>(ApiEndpoints.messaging.file(id, fileId, 'save-to-card'), {}).pipe(toMessagingError('Dosya belgelere kaydedilemedi.'));
    }

    settings(clinicId: string): Observable<MessagingSettings> {
        return this.api.get<MessagingSettings>(ApiEndpoints.messaging.settings(clinicId)).pipe(toMessagingError('Mesajlaşma ayarı yüklenemedi.'));
    }

    saveSettings(clinicId: string, settings: Pick<MessagingSettings, 'isEnabled' | 'afterHoursNoticeEnabled'>): Observable<MessagingSettings> {
        return this.api.put<MessagingSettings>(ApiEndpoints.messaging.settings(clinicId), { isEnabled: settings.isEnabled, afterHoursNoticeEnabled: settings.afterHoursNoticeEnabled }).pipe(toMessagingError('Mesajlaşma ayarı kaydedilemedi.'));
    }

    private act(id: string, action: string, body: object, fallback: string): Observable<ConversationDetail> {
        return this.api.post<ConversationDetail>(ApiEndpoints.messaging.action(id, action), body).pipe(toMessagingError(fallback));
    }
}

function toPage<T>(dto: PagedResultDto<T>): MessagingPage<T> {
    return { items: dto.items ?? [], total: dto.totalItems ?? 0 };
}

function messageForm(draft: MessageDraft): FormData {
    const form = new FormData();

    form.append('requestId', draft.requestId);

    if (draft.text.trim()) {
        form.append('text', draft.text.trim());
    }

    for (const file of draft.files) {
        form.append('files', file, file.name);
    }

    return form;
}

function toMessagingError<T>(fallback: string): MonoTypeOperatorFunction<T> {
    return catchError((err: HttpErrorResponse) => {
        const code = problemCodeFromHttpError(err);
        // Gövde sunucuya varmadan kesilirse (ör. ağ geçidi sınırı) yanıtta kod olmaz.
        const fileMessage = storedFileProblemMessage(code) ?? (err.status === 413 && !code ? 'Eklerin toplamı çok büyük; daha az dosyayla deneyin.' : null);

        // `TooManyMessages` ve doğrulama metni sunucudan gelir (429 genel çevirisi "çok fazla istek" derdi).
        return throwError(() => new MessagingError(fileMessage ?? messageFromHttpError(err, fallback, MESSAGING_PROBLEM_MESSAGES), code));
    });
}
