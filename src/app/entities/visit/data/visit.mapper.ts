import { mapPetAlertsDtoToVm } from '@/app/shared/pet-alerts/pet-alerts.utils';
import { HttpParams } from '@angular/common/http';
import type {
    CorrectVisitRequestDto,
    CreateVisitRequestDto,
    OpenItemVisitsDto,
    RestoreVisitRequestDto,
    UpdateVisitPreparationRequestDto,
    UpdateVisitUrgencyRequestDto,
    TodayDto,
    TodayHospitalizationDto,
    TodayItemDto,
    TodayOpenItemsDto,
    VeterinarianDto,
    VisitCreateResultDto,
    VisitDto
} from '@/app/entities/visit/models/visit-api.model';
import type {
    CorrectVisitRequest,
    CreateVisitRequest,
    OpenItemVisitsVm,
    TodayHospitalizationVm,
    TodayItemVm,
    TodayOpenItemsVm,
    TodayQuery,
    TodayVm,
    VeterinarianVm,
    VisitCreateResultVm,
    VisitPreparationRequest,
    VisitVm
} from '@/app/entities/visit/models/visit-vm.model';

const EM = '—';

function trimmedOrNull(v: string | null | undefined): string | null {
    const t = v?.trim();

    return t ? t : null;
}

export function mapVisitDtoToVm(dto: VisitDto): VisitVm {
    return {
        id: dto.id,
        clinicId: dto.clinicId,
        petId: dto.petId,
        appointmentId: trimmedOrNull(dto.appointmentId),
        responsibleVeterinarianUserId: trimmedOrNull(dto.responsibleVeterinarianUserId),
        responsibleVeterinarianName: trimmedOrNull(dto.responsibleVeterinarianName),
        arrivedAtUtc: dto.arrivedAtUtc,
        careStatus: dto.careStatus,
        isVoided: dto.isVoided,
        isUrgent: dto.isUrgent === true,
        arrivalReason: trimmedOrNull(dto.arrivalReason),
        preparedExaminationTemplateId: trimmedOrNull(dto.preparedExaminationTemplateId)
    };
}

export function mapVisitCreateResultDtoToVm(dto: VisitCreateResultDto): VisitCreateResultVm {
    return { created: dto.created, visit: mapVisitDtoToVm(dto.visit) };
}

export function mapTodayItemDtoToVm(dto: TodayItemDto): TodayItemVm {
    const visitId = trimmedOrNull(dto.visitId);
    const appointmentId = trimmedOrNull(dto.appointmentId);

    return {
        key: visitId ?? appointmentId ?? dto.petId,
        visitId,
        appointmentId,
        petId: dto.petId,
        petName: trimmedOrNull(dto.petName) ?? EM,
        speciesName: trimmedOrNull(dto.speciesName) ?? EM,
        clientId: dto.clientId,
        clientName: trimmedOrNull(dto.clientName) ?? EM,
        clientPhone: trimmedOrNull(dto.clientPhone),
        scheduledAtUtc: trimmedOrNull(dto.scheduledAtUtc),
        arrivedAtUtc: trimmedOrNull(dto.arrivedAtUtc),
        careStatus: dto.careStatus ?? null,
        appointmentStatus: dto.appointmentStatus ?? null,
        responsibleVeterinarianUserId: trimmedOrNull(dto.responsibleVeterinarianUserId),
        responsibleVeterinarianName: trimmedOrNull(dto.responsibleVeterinarianName),
        isCarriedOver: dto.isCarriedOver,
        chargedAmount: dto.chargedAmount ?? null,
        allocatedAmount: dto.allocatedAmount ?? null,
        outstandingAmount: dto.outstandingAmount ?? null,
        clientOutstandingAmount: dto.clientOutstandingAmount ?? null,
        chargeIndicator: dto.chargeIndicator ?? null,
        chargeableWorkCount: dto.chargeableWorkCount ?? null,
        awaitingLabCount: dto.awaitingLabCount ?? null,
        pendingChargeCount: dto.pendingChargeCount ?? null,
        hasActiveHospitalization: dto.hasActiveHospitalization === true,
        isVoided: dto.isVoided === true,
        voidReason: trimmedOrNull(dto.voidReason),
        petAlerts: mapPetAlertsDtoToVm(dto.petAlerts),
        isUrgent: dto.isUrgent === true,
        appointmentReasonName: trimmedOrNull(dto.appointmentReasonName),
        appointmentNotes: trimmedOrNull(dto.appointmentNotes),
        arrivalReason: trimmedOrNull(dto.arrivalReason),
        preparedExaminationTemplateId: trimmedOrNull(dto.preparedExaminationTemplateId),
        preparedExaminationTemplateName: trimmedOrNull(dto.preparedExaminationTemplateName),
        ownerConfirmedAtUtc: dto.ownerConfirmedAtUtc ?? null,
        latestExaminationId: trimmedOrNull(dto.latestExaminationId)
    };
}

export function mapTodayHospitalizationDtoToVm(dto: TodayHospitalizationDto): TodayHospitalizationVm {
    return {
        hospitalizationId: dto.hospitalizationId,
        petId: dto.petId,
        petName: trimmedOrNull(dto.petName) ?? EM,
        clientName: trimmedOrNull(dto.clientName) ?? EM,
        admittedAtUtc: dto.admittedAtUtc,
        plannedDischargeAtUtc: trimmedOrNull(dto.plannedDischargeAtUtc)
    };
}

export function mapTodayOpenItemsDtoToVm(dto: TodayOpenItemsDto): TodayOpenItemsVm {
    return {
        unchargedVisitCount: dto.unchargedVisitCount ?? null,
        outstandingVisitCount: dto.outstandingVisitCount ?? null,
        outstandingAmount: dto.outstandingAmount ?? null,
        awaitingLabCount: dto.awaitingLabCount ?? null,
        incompleteVisitCount: dto.incompleteVisitCount,
        hbsNotEnteredPrescriptionCount: dto.hbsNotEnteredPrescriptionCount ?? null,
        hbsNotEnteredVaccinationCount: dto.hbsNotEnteredVaccinationCount ?? null,
        pendingChargeItemCount: dto.pendingChargeItemCount ?? null,
        overdueAppointmentCount: dto.overdueAppointmentCount ?? null,
        dueFollowUpCount: dto.dueFollowUpCount ?? null
    };
}

export function mapOpenItemVisitsDtoToVm(dto: OpenItemVisitsDto): OpenItemVisitsVm {
    return {
        kind: dto.kind,
        totalCount: dto.totalCount,
        page: dto.page ?? 1,
        pageSize: dto.pageSize ?? (dto.items ?? []).length,
        items: (dto.items ?? []).map((i) => ({
            visitId: i.visitId,
            arrivedAtUtc: i.arrivedAtUtc,
            careStatus: i.careStatus,
            petId: i.petId,
            petName: trimmedOrNull(i.petName) ?? EM,
            clientId: i.clientId,
            clientName: trimmedOrNull(i.clientName) ?? EM,
            responsibleVeterinarianName: trimmedOrNull(i.responsibleVeterinarianName),
            latestExaminationId: i.latestExaminationId ?? null,
            chargeableWorkCount: i.chargeableWorkCount ?? null
        }))
    };
}

export function mapTodayDtoToVm(dto: TodayDto): TodayVm {
    return {
        date: dto.date,
        items: (dto.items ?? []).map(mapTodayItemDtoToVm),
        activeHospitalizations: (dto.activeHospitalizations ?? []).map(mapTodayHospitalizationDtoToVm),
        openItems: dto.openItems ? mapTodayOpenItemsDtoToVm(dto.openItems) : null,
        cancelledAppointmentCount: dto.cancelledAppointmentCount ?? null
    };
}

export function mapVeterinarianDtoToVm(dto: VeterinarianDto): VeterinarianVm {
    return { userId: dto.userId, name: trimmedOrNull(dto.name) ?? EM };
}

/** Klinik bağlamı (JWT) yoksa `clinicId` zorunludur; varsa da açıkça gönderilir. */
export function todayQueryToHttpParams(clinicId: string | null, query: TodayQuery = {}): HttpParams {
    let params = new HttpParams();

    if (clinicId) {
        params = params.set('clinicId', clinicId);
    }

    if (query.voided) {
        params = params.set('voided', true);
    }

    return query.responsibleVeterinarianUserId ? params.set('responsibleVeterinarianUserId', query.responsibleVeterinarianUserId) : params;
}

/** Boş alanlar gövdeye girmez; hekim seçilmediyse `responsibleVeterinarianUserId` hiç gönderilmez. */
export function mapCreateVisitToApiBody(req: CreateVisitRequest): CreateVisitRequestDto {
    const body: CreateVisitRequestDto = {};
    const appointmentId = trimmedOrNull(req.appointmentId);
    const petId = trimmedOrNull(req.petId);
    const clinicId = trimmedOrNull(req.clinicId);
    const vet = trimmedOrNull(req.responsibleVeterinarianUserId);

    if (appointmentId) {
        body.appointmentId = appointmentId;
    }

    if (petId) {
        body.petId = petId;
    }

    if (clinicId) {
        body.clinicId = clinicId;
    }

    if (vet) {
        body.responsibleVeterinarianUserId = vet;
    }

    if (req.isUrgent) {
        body.isUrgent = true;
    }

    const arrivalReason = trimmedOrNull(req.arrivalReason);
    const templateId = trimmedOrNull(req.preparedExaminationTemplateId);

    if (arrivalReason) {
        body.arrivalReason = arrivalReason;
    }

    if (templateId) {
        body.preparedExaminationTemplateId = templateId;
    }

    return body;
}

/** Tam yazım: iki alan da her zaman gider; boş metin/seçim `null` (sunucuda temizler). */
export function mapPreparationToApiBody(req: VisitPreparationRequest): UpdateVisitPreparationRequestDto {
    return {
        arrivalReason: trimmedOrNull(req.arrivalReason),
        preparedExaminationTemplateId: trimmedOrNull(req.preparedExaminationTemplateId)
    };
}

/** Sözleşme: `targetCareStatus` ve `markAsMistaken` tam olarak biri verilir. */
export function mapCorrectVisitToApiBody(req: CorrectVisitRequest): CorrectVisitRequestDto {
    return {
        reason: req.reason.trim(),
        targetCareStatus: req.action === 'Mistaken' ? null : req.action,
        markAsMistaken: req.action === 'Mistaken'
    };
}

export function mapRestoreVisitToApiBody(reason: string): RestoreVisitRequestDto {
    return { reason: reason.trim() };
}

export function mapUrgencyToApiBody(isUrgent: boolean): UpdateVisitUrgencyRequestDto {
    return { isUrgent };
}

/** Giriş yapan kullanıcı hekim listesindeyse listedeki kimliği, değilse `null` (hekim tespitinin tek kuralı; kimlik büyük/küçük harf duyarsız). */
export function findVeterinarianUserId(vets: readonly VeterinarianVm[], userId: string | null | undefined): string | null {
    const wanted = userId?.trim().toLowerCase();

    return wanted ? (vets.find((v) => v.userId.toLowerCase() === wanted)?.userId ?? null) : null;
}
