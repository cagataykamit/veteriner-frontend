import { HttpErrorResponse } from '@angular/common/http';
import { catchError, type MonoTypeOperatorFunction, throwError } from 'rxjs';
import type { DeleteBlockedVm, DeleteBlockReason } from '@/app/entities/record-deletion/models/record-deletion.model';
import { messageFromHttpError, problemCodeFromHttpError, type ProblemMessages } from '@/app/shared/utils/api-error.utils';

/**
 * Yumuşak silme ve geri yükleme hata kodları (`CLIENT_PET_DELETION_API_CONTRACT.md` §2–§4). Panel genelinde kayıtlıdır
 * (`src/problem-messages.ts`): silinen kayda yazma girişimi (düzenleme, ücret, randevu…) her ekranda aynı metni gösterir.
 * `*.DeleteBlocked` burada değildir: onay penceresi nedenleri `deleteBlockReasonItems` ile madde madde gösterir.
 * Bu dosya açılışta yüklenir; ekran bağlantıları (menü rotaları) `record-deletion-block.utils.ts` içindedir.
 */
export const RECORD_DELETION_PROBLEM_MESSAGES: ProblemMessages = {
    'Clients.Deleted': 'Bu müşteri silinmiş; yeni işlem yapılamaz. Yönetici "Silinenler"den geri yükleyebilir.',
    'Pets.Deleted': 'Bu hasta silinmiş; yeni işlem yapılamaz. Yönetici "Silinenler"den geri yükleyebilir.',
    'Pets.ClientDeleted': 'Hastanın müşterisi silinmiş; önce müşteriyi geri yükleyin.',
    'Clients.RestoreConflict': 'Aynı bilgilerle aktif bir müşteri var; o kaydı kullanın ya da bilgileri düzenleyin.',
    'Pets.DuplicatePet': 'Bu müşteride aynı ad ve türde aktif bir hasta var; geri yüklenemez.',
    // KVKK anonimleştirme (ADR-055).
    'Clients.Anonymized': 'Bu müşteri KVKK talebiyle anonimleştirildi; geri yüklenemez.',
    'Clients.AnonymizeConfirmationMismatch': 'Yazdığınız ad müşterinin adıyla aynı değil; kartta görünen adı yazın.',
    'Clients.AnonymizeBlocked': 'Müşteri şu an anonimleştirilemez; aşağıdaki açık işleri kapatın.'
};

/** Yalnız silme isteğinde geçerli metinler: aynı kod satışta "düzenlenemez" anlamında başka tabloda da var. */
const RECORD_DELETE_OVERRIDES: ProblemMessages = {
    'Clients.WalkInReadOnly': 'Peşin müşteri (doğrudan satış kaydı) silinemez.'
};

export const DELETE_BLOCK_REASONS: readonly DeleteBlockReason[] = ['OpenAccount', 'ActiveHospitalization', 'OpenVisit', 'FutureAppointments'];

/** Silme / geri yükleme hatası: kullanıcı metni ve ekranın bağlantı kurduğu ekler (engel nedenleri, çakışan müşteri). */
export class RecordDeletionError extends Error {
    constructor(
        message: string,
        readonly code: string | null,
        /** 409 `*.DeleteBlocked` ise nedenler; değilse `null`. */
        readonly blocked: DeleteBlockedVm | null = null,
        /** 409 `Clients.RestoreConflict` ise aktif çakışan müşteri. */
        readonly conflictingClientId: string | null = null
    ) {
        super(message);
        this.name = 'RecordDeletionError';
    }
}

/** Silme ve geri yükleme uçlarının hata dönüştürücüsü (müşteri ve hasta servisi ortak). */
export function toRecordDeletionError<T>(fallback: string): MonoTypeOperatorFunction<T> {
    return catchError((err: unknown) => {
        if (!(err instanceof HttpErrorResponse)) {
            return throwError(() => err);
        }

        const code = problemCodeFromHttpError(err);

        return throwError(
            () => new RecordDeletionError(messageFromHttpError(err, fallback, RECORD_DELETE_OVERRIDES), code, deleteBlockedFromHttp(err, code), conflictingClientIdFromHttp(err, code))
        );
    });
}

/** ProblemDetails eki: ASP.NET ekleri gövdenin kökünde yazar; eski biçimde `extensions` altında olabilir. */
function problemExtension(err: HttpErrorResponse, key: string): unknown {
    const body = err.error as Record<string, unknown> | null;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return undefined;
    }

    const ext = body['extensions'] as Record<string, unknown> | undefined;

    return body[key] ?? ext?.[key];
}

function countExtension(err: HttpErrorResponse, key: string): number {
    const v = problemExtension(err, key);

    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

function deleteBlockedFromHttp(err: HttpErrorResponse, code: string | null): DeleteBlockedVm | null {
    if (!code?.endsWith('.DeleteBlocked') && code !== 'Clients.AnonymizeBlocked') {
        return null;
    }

    const raw = problemExtension(err, 'reasons');
    const reasons = Array.isArray(raw) ? DELETE_BLOCK_REASONS.filter((r) => raw.includes(r)) : [];

    return {
        reasons,
        activeHospitalizationCount: countExtension(err, 'activeHospitalizationCount'),
        openVisitCount: countExtension(err, 'openVisitCount'),
        futureAppointmentCount: countExtension(err, 'futureAppointmentCount')
    };
}

function conflictingClientIdFromHttp(err: HttpErrorResponse, code: string | null): string | null {
    if (code !== 'Clients.RestoreConflict') {
        return null;
    }

    const id = problemExtension(err, 'conflictingClientId');

    return typeof id === 'string' && id.trim() ? id.trim() : null;
}

/** Sunucunun `reasons` listesi (silme ön kontrolü ve anonimleştirme önizlemesi) → bilinen nedenler, sunucu sırasıyla. */
export function parseDeleteBlockReasons(raw: readonly string[] | null | undefined): DeleteBlockReason[] {
    return DELETE_BLOCK_REASONS.filter((r) => raw?.includes(r));
}
