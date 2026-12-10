import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, filter, map, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { CardDocumentDto, CardDocumentSubject, CardDocumentUploadEvent, CardDocumentUploadRequest, CardDocumentVm } from '@/app/entities/card-document/models/card-document.model';
import { CARD_DOCUMENT_PROBLEM_MESSAGES, mapCardDocumentDtoToVm } from '@/app/entities/card-document/utils/card-document.utils';
import type { StoredFileAccessUrlDto } from '@/app/shared/files/stored-file.model';
import { storedFileProblemMessage } from '@/app/shared/files/stored-file.utils';
import { messageFromHttpError, problemCodeFromHttpError, TrialLimitError, trialLimitProblemCode } from '@/app/shared/utils/api-error.utils';
import { fileNameFromContentDisposition } from '@/app/shared/utils/file-download.utils';

/** `pets/{id}` ya da `clients/{id}`. */
export function cardDocumentsPath(subject: CardDocumentSubject, id: string): string {
    return `${subject === 'Pet' ? 'pets' : 'clients'}/${encodeURIComponent(id)}`;
}

/**
 * Hasta/müşteri kartı belgeleri (`docs/CARD_DOCUMENTS_API_CONTRACT.md`). Dosyalar statik adresle sunulmaz: `<img>` için kısa ömürlü
 * imzalı URL, PDF açma/indirme için Bearer ile blob (görüntüleme dosyalarıyla aynı).
 */
@Injectable({ providedIn: 'root' })
export class CardDocumentsService {
    private readonly api = inject(ApiClient);

    list(cardPath: string): Observable<CardDocumentVm[]> {
        return this.api.get<CardDocumentDto[]>(ApiEndpoints.cardDocuments.list(cardPath)).pipe(
            map((rows) => (rows ?? []).map(mapCardDocumentDtoToVm)),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(documentErrorMessage(err, 'Belgeler yüklenemedi.'))))
        );
    }

    /** Tek belge yükler; ilerleme ve sonuç olayları. Deneme kotası `TrialLimitError`, diğer hatalar Türkçe `Error`. */
    upload(cardPath: string, req: CardDocumentUploadRequest): Observable<CardDocumentUploadEvent> {
        const form = new FormData();

        form.append('file', req.file, req.file.name);
        form.append('category', req.category);

        if (req.description) {
            form.append('description', req.description);
        }

        return this.api.upload<CardDocumentDto>(ApiEndpoints.cardDocuments.upload(cardPath), form).pipe(
            filter((e) => e.type === HttpEventType.UploadProgress || e.type === HttpEventType.Response),
            map((e): CardDocumentUploadEvent => {
                if (e.type === HttpEventType.UploadProgress) {
                    return { type: 'progress', percent: e.total ? Math.min(99, Math.round((e.loaded / e.total) * 100)) : 0 };
                }

                return { type: 'done', document: mapCardDocumentDtoToVm((e as { body: CardDocumentDto }).body) };
            }),
            catchError((err: unknown) => throwError(() => (err instanceof HttpErrorResponse ? uploadError(err) : err instanceof Error ? err : new Error('Belge yüklenemedi.'))))
        );
    }

    /** `<img src>` için mutlak imzalı URL. */
    accessUrl(cardPath: string, documentId: string): Observable<string> {
        return this.api.post<StoredFileAccessUrlDto>(ApiEndpoints.cardDocuments.accessUrl(cardPath, documentId), {}).pipe(
            map((r) => this.api.absoluteUrl(r.url)),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(documentErrorMessage(err, 'Görüntü açılamadı.'))))
        );
    }

    /** Bearer ile içerik (PDF açma / indirme). */
    content(cardPath: string, documentId: string, download: boolean): Observable<{ blob: Blob; fileName: string | null }> {
        const path = ApiEndpoints.cardDocuments.content(cardPath, documentId) + (download ? '?download=true' : '');

        return this.api.getBlob(path).pipe(
            map((res) => ({
                blob: res.body ?? new Blob(),
                fileName: fileNameFromContentDisposition(res.headers.get('Content-Disposition'))
            })),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(documentErrorMessage(err, 'Dosya açılamadı.'))))
        );
    }

    delete(cardPath: string, documentId: string): Observable<void> {
        return this.api.delete<void>(ApiEndpoints.cardDocuments.delete(cardPath, documentId)).pipe(catchError((err: HttpErrorResponse) => throwError(() => new Error(documentErrorMessage(err, 'Belge silinemedi.')))));
    }
}

function documentErrorMessage(err: HttpErrorResponse, fallback: string): string {
    const code = problemCodeFromHttpError(err);

    return storedFileProblemMessage(code) ?? (err.status === 413 && !code ? storedFileProblemMessage('Files.TooLarge')! : messageFromHttpError(err, fallback, CARD_DOCUMENT_PROBLEM_MESSAGES));
}

/** Deneme depolama kotası (`Trial.StorageQuotaExceeded`) `TrialLimitError` olur: ekran "Aboneliğe geç" ekler. */
function uploadError(err: HttpErrorResponse): Error {
    const message = documentErrorMessage(err, 'Belge yüklenemedi.');
    const trialCode = trialLimitProblemCode(err);

    return trialCode ? new TrialLimitError(message, trialCode) : new Error(message);
}
