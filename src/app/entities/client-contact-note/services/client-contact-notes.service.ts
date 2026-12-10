import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { ClientContactNoteDto, ClientContactNoteInput, ClientContactNoteVm } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { CLIENT_CONTACT_NOTE_PROBLEM_MESSAGES, mapClientContactNoteDtoToVm } from '@/app/entities/client-contact-note/utils/client-contact-note.utils';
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

    delete(clientId: string, noteId: string): Observable<void> {
        return this.api.delete<void>(ApiEndpoints.clientContactNotes.delete(clientId, noteId)).pipe(catchError((err: HttpErrorResponse) => throwError(() => new Error(noteErrorMessage(err, 'Görüşme notu silinemedi.')))));
    }
}

function noteErrorMessage(err: HttpErrorResponse, fallback: string): string {
    return messageFromHttpError(err, fallback, CLIENT_CONTACT_NOTE_PROBLEM_MESSAGES);
}
