import { HttpParams } from '@angular/common/http';
import type {
    ClientAnonymizationPreviewDto,
    ClientAnonymizationPreviewVm,
    ClientDeletionCheckDto,
    ClientDeletionCheckVm,
    DeletedClientDto,
    DeletedPetDto,
    DeletedRecordRowVm,
    DeletedRecordsPageDto,
    DeletedRecordsPagedVm,
    DeletedRecordsQuery
} from '@/app/entities/record-deletion/models/record-deletion.model';
import { parseDeleteBlockReasons } from '@/app/entities/record-deletion/utils/record-deletion-error.utils';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';

const trimmed = (v: string | null | undefined): string | null => (v?.trim() ? v.trim() : null);

export function deletedRecordsQueryToHttpParams(q: DeletedRecordsQuery): HttpParams {
    const params = new HttpParams().set('page', String(q.page)).set('pageSize', String(q.pageSize));
    const search = q.search?.trim();

    return search ? params.set('search', search) : params;
}

export function mapDeletedClientDtoToRow(dto: DeletedClientDto): DeletedRecordRowVm {
    const phone = trimmed(dto.phone);

    return {
        kind: 'client',
        id: dto.id,
        title: trimmed(dto.fullName) ?? '—',
        detail: phone ? formatClientPhoneForDisplay(phone) : trimmed(dto.email),
        clientId: null,
        clientName: null,
        clientDeleted: false,
        deletedWithClient: false,
        deletedAtUtc: dto.deletedAtUtc,
        deletedByUserName: trimmed(dto.deletedByUserName),
        anonymized: dto.isAnonymized === true
    };
}

export function mapDeletedPetDtoToRow(dto: DeletedPetDto): DeletedRecordRowVm {
    return {
        kind: 'pet',
        id: dto.id,
        title: trimmed(dto.name) ?? '—',
        detail: trimmed(dto.speciesName),
        clientId: trimmed(dto.clientId),
        clientName: trimmed(dto.clientFullName),
        clientDeleted: dto.clientIsDeleted === true,
        deletedWithClient: dto.deletedWithClient === true,
        deletedAtUtc: dto.deletedAtUtc,
        deletedByUserName: trimmed(dto.deletedByUserName)
    };
}

export function mapDeletedRecordsPage<T>(dto: DeletedRecordsPageDto<T>, mapRow: (row: T) => DeletedRecordRowVm): DeletedRecordsPagedVm {
    return {
        items: (dto.items ?? []).map(mapRow),
        page: dto.page,
        pageSize: dto.pageSize,
        totalItems: dto.totalItems,
        totalPages: dto.totalPages
    };
}

function count(v: number | undefined): number {
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

/** Silme ön kontrolü (süreç denetimi bulgu 53): engeller pencerede silmeye basmadan önce gösterilir. */
export function mapClientDeletionCheckDtoToVm(dto: ClientDeletionCheckDto): ClientDeletionCheckVm {
    const reasons = parseDeleteBlockReasons(dto.reasons);

    return {
        canDelete: dto.canDelete,
        blocked: reasons.length
            ? {
                  reasons,
                  activeHospitalizationCount: count(dto.activeHospitalizationCount),
                  openVisitCount: count(dto.openVisitCount),
                  futureAppointmentCount: count(dto.futureAppointmentCount),
                  outstandingAmount: count(dto.outstandingAmount),
                  nextAppointmentAtUtc: dto.nextAppointmentAtUtc ?? null
              }
            : null,
        openErasureRequestId: trimmed(dto.openErasureRequestId)
    };
}

export function mapClientAnonymizationPreviewDtoToVm(dto: ClientAnonymizationPreviewDto): ClientAnonymizationPreviewVm {
    const reasons = parseDeleteBlockReasons(dto.blockReasons);

    return {
        clientId: dto.clientId,
        fullName: dto.fullName,
        isAnonymized: dto.isAnonymized,
        canAnonymize: dto.canAnonymize,
        blocked: reasons.length
            ? {
                  reasons,
                  activeHospitalizationCount: count(dto.activeHospitalizationCount),
                  openVisitCount: count(dto.openVisitCount),
                  futureAppointmentCount: count(dto.futureAppointmentCount)
              }
            : null,
        petCount: dto.petCount,
        clinicalRecordCount: dto.clinicalRecordCount,
        financialRecordCount: dto.financialRecordCount,
        eDocumentCount: dto.eDocumentCount,
        activePortalLinkCount: dto.activePortalLinkCount,
        openDataRequests: (dto.openDataRequests ?? []).map((r) => ({ id: r.id, type: r.type, dueAtUtc: r.dueAtUtc })),
        rowVersion: dto.rowVersion
    };
}
