import { HttpParams } from '@angular/common/http';
import type {
    ChargeCorrectionRequestDto,
    ChargeCreateRequestDto,
    ChargeCreateResultDto,
    ChargeDto,
    ChargePagedResultDto,
    ChargesBatchCreateRequestDto,
    ChargeTaxDto
} from '@/app/entities/charge/models/charge-api.model';
import type {
    ChargeCreateResultVm,
    ChargesListQuery,
    ChargesPagedVm,
    ChargeVm,
    CorrectChargeRequest,
    CreateChargeRequest,
    CreateChargesRequest
} from '@/app/entities/charge/models/charge-vm.model';
import { parseChargeLineKind } from '@/app/entities/charge/utils/charge-tax.utils';

function trimmedOrNull(v: string | null | undefined): string | null {
    const t = v?.trim();

    return t ? t : null;
}

export function mapChargeDtoToVm(dto: ChargeDto): ChargeVm {
    return {
        id: dto.id,
        clientId: dto.clientId,
        clientName: dto.clientName?.trim() || '—',
        petId: trimmedOrNull(dto.petId),
        petName: trimmedOrNull(dto.petName),
        visitId: trimmedOrNull(dto.visitId),
        examinationId: trimmedOrNull(dto.examinationId),
        description: dto.description,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        amount: dto.amount,
        allocatedAmount: dto.allocatedAmount ?? null,
        outstandingAmount: dto.outstandingAmount ?? null,
        currency: dto.currency?.trim() || 'TRY',
        createdAtUtc: dto.createdAtUtc,
        lineKind: parseChargeLineKind(dto.lineKind),
        vatRate: dto.vatRate ?? null,
        isImported: dto.isImported === true,
        eDocumentId: dto.eDocumentId ?? null,
        dueDate: trimmedOrNull(dto.dueDate)
    };
}

export function mapPagedChargesToVm(result: ChargePagedResultDto): ChargesPagedVm {
    return {
        items: (result.items ?? []).map(mapChargeDtoToVm),
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.totalItems,
        totalPages: result.totalPages
    };
}

export function mapChargeCreateResultDtoToVm(dto: ChargeCreateResultDto): ChargeCreateResultVm {
    return { created: dto.created, charge: mapChargeDtoToVm(dto.charge) };
}

/** GET `/api/v1/charges` — `clinicId` zorunlu kapsam olduğundan çağıran sağlar. */
export function chargesQueryToHttpParams(query: ChargesListQuery): HttpParams {
    let p = new HttpParams().set('page', String(query.page ?? 1)).set('pageSize', String(query.pageSize ?? 20));

    for (const key of ['clinicId', 'clientId', 'petId', 'visitId', 'examinationId'] as const) {
        const v = query[key]?.trim();

        if (v) {
            p = p.set(key, v);
        }
    }

    return p;
}

/** Tutar ve para birimi gönderilmez; backend `quantity × unitPrice` ile hesaplar, para birimi TRY'dir. */
export function mapCreateChargeToApiBody(clinicId: string, req: CreateChargeRequest): ChargeCreateRequestDto {
    return {
        clinicId: clinicId.trim(),
        clientId: req.clientId.trim(),
        petId: trimmedOrNull(req.petId),
        visitId: trimmedOrNull(req.visitId),
        examinationId: trimmedOrNull(req.examinationId),
        description: req.description.trim(),
        quantity: req.quantity,
        unitPrice: req.unitPrice,
        requestId: trimmedOrNull(req.requestId),
        ...chargeTaxBody(req),
        ...dueDateBody(req.dueDate)
    };
}

export function mapCreateChargesToApiBody(clinicId: string, req: CreateChargesRequest): ChargesBatchCreateRequestDto {
    return {
        clinicId: clinicId.trim(),
        clientId: req.clientId.trim(),
        petId: trimmedOrNull(req.petId),
        visitId: trimmedOrNull(req.visitId),
        examinationId: trimmedOrNull(req.examinationId),
        requestId: req.requestId,
        lines: req.lines.map((l) => ({ description: l.description.trim(), quantity: l.quantity, unitPrice: l.unitPrice, ...chargeTaxBody(l) })),
        ...dueDateBody(req.dueDate)
    };
}

/** Vade seçildiyse `dueDate`; seçilmediyse alan gönderilmez (vadesiz ücret). */
function dueDateBody(dueDate: string | null | undefined): { dueDate?: string } {
    const v = dueDate?.trim();

    return v ? { dueDate: v } : {};
}

/** Gerekçe sunucuda kırpılarak doğrulanır; istemci de kırpıp gönderir. */
export function mapCorrectChargeToApiBody(req: CorrectChargeRequest): ChargeCorrectionRequestDto {
    return { description: req.description.trim(), quantity: req.quantity, unitPrice: req.unitPrice, reason: req.reason.trim(), ...chargeTaxBody(req) };
}

/** Satır türü seçildiyse `tax` nesnesi (tür + oran birlikte); seçilmediyse alan gönderilmez (sunucu varsayılanı / dokunma). */
function chargeTaxBody(req: Pick<CreateChargeRequest, 'lineKind' | 'vatRate'>): { tax?: ChargeTaxDto } {
    return req.lineKind ? { tax: { lineKind: req.lineKind, vatRate: req.vatRate ?? null } } : {};
}
