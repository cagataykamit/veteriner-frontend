/**
 * Müşteri ve hasta yumuşak silme (ADR-054; backend `docs/CLIENT_PET_DELETION_API_CONTRACT.md`). Kayıt veritabanında kalır;
 * listelerden ve hatırlatmalardan kalkar, "Silinenler"den geri yüklenir.
 */
export type DeletableRecordKind = 'client' | 'pet';

/** 409 `*.DeleteBlocked` yanıtındaki `reasons` değerleri; `OpenAccount` yalnız müşteride gelir. */
export type DeleteBlockReason = 'OpenAccount' | 'ActiveHospitalization' | 'OpenVisit' | 'FutureAppointments';

/** Engel nedenlerinin tamamı ve sayı ekleri (tek yanıtta). */
export interface DeleteBlockedVm {
    readonly reasons: readonly DeleteBlockReason[];
    readonly activeHospitalizationCount: number;
    readonly openVisitCount: number;
    readonly futureAppointmentCount: number;
}

/** `GET /clients/deleted` ve `GET /pets/deleted` sayfa iskeleti. */
export interface DeletedRecordsPageDto<T> {
    items?: T[] | null;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

export interface DeletedClientDto {
    id: string;
    fullName?: string | null;
    phone?: string | null;
    email?: string | null;
    deletedAtUtc: string;
    deletedByUserId?: string | null;
    deletedByUserName?: string | null;
    /** KVKK talebiyle anonimleştirildi (ADR-055); geri yüklenemez. */
    isAnonymized?: boolean;
}

export interface DeletedPetDto {
    id: string;
    name?: string | null;
    speciesName?: string | null;
    clientId?: string | null;
    clientFullName?: string | null;
    /** `true` ise hasta geri yüklenemez; önce müşteri geri yüklenir. */
    clientIsDeleted?: boolean | null;
    deletedWithClient?: boolean | null;
    deletedAtUtc: string;
    deletedByUserId?: string | null;
    deletedByUserName?: string | null;
}

/** "Silinenler" listesinin satırı; müşteri ve hasta aynı biçimde gösterilir. */
export interface DeletedRecordRowVm {
    readonly kind: DeletableRecordKind;
    readonly id: string;
    readonly title: string;
    /** Müşteride telefon (yoksa e-posta), hastada tür. */
    readonly detail: string | null;
    /** Hastanın müşterisi; müşteri satırında `null`. */
    readonly clientId: string | null;
    readonly clientName: string | null;
    /** Hastanın müşterisi de silinmiş: geri yükleme yerine "Önce müşteriyi geri yükleyin". */
    readonly clientDeleted: boolean;
    readonly deletedWithClient: boolean;
    readonly deletedAtUtc: string;
    readonly deletedByUserName: string | null;
    /** Anonimleştirilmiş müşteri: geri yükleme yok (ADR-055 K1). */
    readonly anonymized?: boolean;
}

export interface DeletedRecordsPagedVm {
    readonly items: DeletedRecordRowVm[];
    readonly page: number;
    readonly pageSize: number;
    readonly totalItems: number;
    readonly totalPages: number;
}

export interface DeletedRecordsQuery {
    readonly page: number;
    readonly pageSize: number;
    readonly search?: string;
}

/** Silme ön kontrolündeki ek bilgiler (süreç denetimi bulgu 53): borç tutarı ve en yakın randevu. */
export interface DeleteBlockedDetailsVm extends DeleteBlockedVm {
    readonly outstandingAmount?: number;
    readonly nextAppointmentAtUtc?: string | null;
}

/** `GET /clients/{id}/deletion-check` (`CLIENT_PET_DELETION_API_CONTRACT.md` §2). */
export interface ClientDeletionCheckDto {
    canDelete: boolean;
    reasons?: string[] | null;
    activeHospitalizationCount?: number;
    openVisitCount?: number;
    futureAppointmentCount?: number;
    outstandingAmount?: number;
    nextAppointmentAtUtc?: string | null;
    openErasureRequestId?: string | null;
}

export interface ClientDeletionCheckVm {
    readonly canDelete: boolean;
    readonly blocked: DeleteBlockedDetailsVm | null;
    readonly openErasureRequestId: string | null;
}

/** `GET /clients/{id}/anonymization-preview` (ADR-055 K4; `CLIENT_ANONYMIZATION_API_CONTRACT.md` §2). */
export interface ClientAnonymizationPreviewDto {
    clientId: string;
    fullName: string;
    isAnonymized: boolean;
    anonymizedAtUtc?: string | null;
    canAnonymize: boolean;
    blockReasons?: string[] | null;
    activeHospitalizationCount?: number;
    openVisitCount?: number;
    futureAppointmentCount?: number;
    petCount: number;
    clinicalRecordCount: number;
    financialRecordCount: number;
    eDocumentCount: number;
    activePortalLinkCount: number;
    openDataRequests?: { id: string; type: string; createdAtUtc: string; dueAtUtc: string }[] | null;
    rowVersion: string;
}

export interface ClientAnonymizationPreviewVm {
    readonly clientId: string;
    readonly fullName: string;
    readonly isAnonymized: boolean;
    readonly canAnonymize: boolean;
    readonly blocked: DeleteBlockedVm | null;
    readonly petCount: number;
    readonly clinicalRecordCount: number;
    readonly financialRecordCount: number;
    readonly eDocumentCount: number;
    readonly activePortalLinkCount: number;
    readonly openDataRequests: readonly { readonly id: string; readonly type: string; readonly dueAtUtc: string }[];
    readonly rowVersion: string;
}

/** `POST /clients/{id}/anonymize` gövdesi; talep verilirse yanıt notu zorunlu (ADR-055 K5). */
export interface AnonymizeClientRequest {
    confirmationName: string;
    rowVersion: string;
    dataRequestId?: string;
    responseNote?: string;
}
