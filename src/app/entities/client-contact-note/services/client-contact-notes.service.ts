import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type {
    ClientContactFollowUpDoneDto,
    ClientContactFollowUpDoneInput,
    ClientContactFollowUpDoneVm,
    ClientContactNoteDto,
    ClientContactNoteInput,
    ClientContactNoteVm,
    DueFollowUpsDto,
    DueFollowUpsVm
} from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { CLIENT_CONTACT_NOTE_PROBLEM_MESSAGES, mapClientContactNoteDtoToVm, mapDueFollowUpDtoToVm } from '@/app/entities/client-contact-note/utils/client-contact-note.utils';
import { messageFromHttpError } from '@/app/shared/utils/api-error.utils';

/** Müşteri kartı görüşme notları (`docs/CLIENT_CONTACT_NOTES_API_CONTRACT.md`). Hatalar Türkçe `Error` olarak döner. */
@Injectable({ providedIn: 'root' })
export class ClientContactNotesService {
    private readonly api = inject(ApiClient);

    list(clientId: string): Observable<ClientContactNoteVm[]> {
        return this.api.get<ClientContactNoteDto[]>(ApiEndpoints.clientContactNotes.list(clientId)).pipe(
            map((rows) => (rows ?? []).map(mapClientContactNoteDtoToVm)),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(noteErrorMessage(err, 'Görüşme notları yüklenemedi.'))))
        );
    }

    create(clientId: string, input: ClientContactNoteInput): Observable<ClientContactNoteVm> {
        return this.api.post<ClientContactNoteDto>(ApiEndpoints.clientContactNotes.create(clientId), input).pipe(
            map(mapClientContactNoteDtoToVm),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(noteErrorMessage(err, 'Görüşme notu kaydedilemedi.'))))
        );
    }

    update(clientId: string, noteId: string, input: ClientContactNoteInput): Observable<ClientContactNoteVm> {
        return this.api.put<ClientContactNoteDto>(ApiEndpoints.clientContactNotes.update(clientId, noteId), input).pipe(
            map(mapClientContactNoteDtoToVm),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(noteErrorMessage(err, 'Görüşme notu kaydedilemedi.'))))
        );
    }

    /** "Arandı": hatırlatmayı kapatır; sonuç notu yazıldıysa yeni kayıt da döner. */
    completeFollowUp(clientId: string, noteId: string, input: ClientContactFollowUpDoneInput = {}): Observable<ClientContactFollowUpDoneVm> {
        return this.api.post<ClientContactFollowUpDoneDto>(ApiEndpoints.clientContactNotes.followUpDone(clientId, noteId), input).pipe(
            map((r) => ({ note: mapClientContactNoteDtoToVm(r.note), resultNote: r.resultNote ? mapClientContactNoteDtoToVm(r.resultNote) : null })),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(noteErrorMessage(err, 'Arandı olarak işaretlenemedi.'))))
        );
    }

    /** Bugün "Tekrar ara" listesi: klinikte günü gelmiş, kapatılmamış hatırlatmalar ("tekrar ara" günü artan). */
    listDueFollowUps(page = 1, pageSize = 50): Observable<DueFollowUpsVm> {
        return this.api.get<DueFollowUpsDto>(ApiEndpoints.visits.openItemFollowUps(), new HttpParams({ fromObject: { page, pageSize } })).pipe(
            map((r) => ({ totalCount: r.totalCount, page: r.page, items: (r.items ?? []).map(mapDueFollowUpDtoToVm) })),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(noteErrorMessage(err, 'Tekrar aranacaklar yüklenemedi.'))))
        );
    }

    delete(clientId: string, noteId: string): Observable<void> {
        return this.api.delete<void>(ApiEndpoints.clientContactNotes.delete(clientId, noteId)).pipe(catchError((err: HttpErrorResponse) => throwError(() => new Error(noteErrorMessage(err, 'Görüşme notu silinemedi.')))));
    }
}

function noteErrorMessage(err: HttpErrorResponse, fallback: string): string {
    return messageFromHttpError(err, fallback, CLIENT_CONTACT_NOTE_PROBLEM_MESSAGES);
}
