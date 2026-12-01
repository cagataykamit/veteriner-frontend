import { HttpParams } from '@angular/common/http';
import type {
    PaymentAllocationItemDto,
    PaymentCreateRequestDto,
    PaymentCreateWithAllocationsRequestDto,
    PaymentDetailDto,
    PaymentListItemDto,
    PaymentListItemDtoPagedResult
} from '@/app/entities/payment/models/payment-api.model';
import type { CreatePaymentRequest, UpdatePaymentRequest } from '@/app/entities/payment/models/payment-create.model';
import type { PaymentsListQuery } from '@/app/entities/payment/models/payment-query.model';
import type { PaymentAllocationVm, PaymentDetailVm, PaymentEditVm, PaymentListItemVm } from '@/app/entities/payment/models/payment-vm.model';
import {
    paymentMethodCanonicalToApiEnum,
    resolvePaymentMethodFormValue
} from '@/app/entities/payment/utils/payment-method.utils';
import { dateOnlyInputToIstanbulEndUtcIso, dateOnlyInputToIstanbulStartUtcIso } from '@/app/shared/utils/date.utils';

const EM = '—';

function str(v: string | null | undefined): string {
    return v?.trim() ? v : EM;
}

function firstTrimmed(...vals: Array<string | null | undefined>): string | null {
    for (const v of vals) {
        if (typeof v === 'string' && v.trim()) {
            return v.trim();
        }
    }

    return null;
}

function isRecord(x: unknown): x is Record<string, unknown> {
    return x !== null && typeof x === 'object';
}

function readDtoString(dto: unknown, keys: string[]): string | null {
    if (!isRecord(dto)) {
        return null;
    }

    for (const k of keys) {
        if (!(k in dto)) {
            continue;
        }

        const v = dto[k];

        if (typeof v === 'string' && v.trim()) {
            return v.trim();
        }
    }

    return null;
}

function num(v: number | string | null | undefined): number | null {
    if (v == null || Number.isNaN(Number(v))) {
        return null;
    }

    return Number(v);
}

/** method / paymentMethod sayı veya string olabilir (backend enum 0/1/2). */
function readRawMethodFromUnknown(dto: unknown): unknown {
    if (!isRecord(dto)) {
        return null;
    }

    const keys = ['method', 'paymentMethod', 'methodType', 'Method', 'PaymentMethod', 'MethodType'];

    for (const k of keys) {
        if (!(k in dto)) {
            continue;
        }

        const v = dto[k];

        if (v === null || v === undefined) {
            continue;
        }

        if (typeof v === 'string' && !v.trim()) {
            continue;
        }

        return v;
    }

    return null;
}

function canonicalMethodFromListDto(dto: PaymentListItemDto): string | null {
    return resolvePaymentMethodFormValue(readRawMethodFromUnknown(dto));
}

function detailClientId(dto: PaymentDetailDto): string | null {
    return firstTrimmed(dto.clientId, readDtoString(dto, ['ClientId']));
}

function detailClientName(dto: PaymentDetailDto): string {
    return str(firstTrimmed(dto.clientName, readDtoString(dto, ['ClientName'])));
}

function detailPetId(dto: PaymentDetailDto): string | null {
    return firstTrimmed(dto.petId, readDtoString(dto, ['PetId']));
}

/** Sunucu `petName` için null veya boş string dönebilir; `str()` ile birleştirilmez (EM yok). */
function detailPetName(dto: PaymentDetailDto): string {
    return firstTrimmed(dto.petName, readDtoString(dto, ['PetName'])) ?? '';
}

function detailAmount(dto: PaymentDetailDto): number | null {
    return num(dto.amount);
}

function detailCurrency(dto: PaymentDetailDto): string {
    return firstTrimmed(dto.currency, readDtoString(dto, ['Currency'])) ?? 'TRY';
}

function detailPaidAt(dto: PaymentDetailDto): string | null {
    return firstTrimmed(dto.paidAtUtc, readDtoString(dto, ['PaidAtUtc']));
}

function detailNotes(dto: PaymentDetailDto): string {
    return str(firstTrimmed(dto.notes, readDtoString(dto, ['Notes'])));
}

function detailAppointmentId(dto: PaymentDetailDto): string | null {
    return firstTrimmed(dto.appointmentId, readDtoString(dto, ['AppointmentId']));
}

function detailExaminationId(dto: PaymentDetailDto): string | null {
    return firstTrimmed(dto.examinationId, readDtoString(dto, ['ExaminationId']));
}

function canonicalPaidAtList(dto: PaymentListItemDto): string | null {
    return dto.paidAtUtc?.trim() ? dto.paidAtUtc.trim() : null;
}

/** Birden fazla hayvana yayılan ödemede tek hayvan adı yerine gösterilir (petCount > 1). */
export const MULTIPLE_PETS_LABEL = 'Birden fazla hasta';

function hasMultiplePets(petCount: number | null | undefined): boolean {
    return petCount != null && petCount > 1;
}

function listPetNameFromDto(petName: string | null | undefined): string {
    return petName == null ? '' : String(petName).trim();
}

function canonicalPaymentListItemId(dto: PaymentListItemDto): string {
    return (
        firstTrimmed(
            dto.paymentId,
            dto.id,
            readDtoString(dto, ['paymentId', 'PaymentId', 'id', 'Id'])
        ) ?? ''
    );
}

export function mapPaymentListItemDtoToVm(dto: PaymentListItemDto): PaymentListItemVm {
    const clientId = dto.clientId?.trim() ? dto.clientId.trim() : null;
    const petId = dto.petId?.trim() ? dto.petId.trim() : null;

    return {
        id: canonicalPaymentListItemId(dto),
        clientId,
        clientName: str(dto.clientName?.trim() ?? null),
        petId,
        petName: hasMultiplePets(dto.petCount) ? MULTIPLE_PETS_LABEL : listPetNameFromDto(dto.petName),
        amount: num(dto.amount),
        currency: dto.currency?.trim() ? dto.currency.trim() : 'TRY',
        method: canonicalMethodFromListDto(dto),
        paidAtUtc: canonicalPaidAtList(dto),
        cashRegisterName: dto.cashRegisterName?.trim() || null
    };
}

export function mapPaymentDetailDtoToVm(dto: PaymentDetailDto): PaymentDetailVm {
    return {
        id: dto.id,
        clientId: detailClientId(dto),
        clientName: detailClientName(dto),
        petId: detailPetId(dto),
        petName: hasMultiplePets(dto.petCount) ? MULTIPLE_PETS_LABEL : detailPetName(dto),
        hasMultiplePets: hasMultiplePets(dto.petCount),
        amount: detailAmount(dto),
        creditedAmount: num(dto.creditedAmount) ?? 0,
        currency: detailCurrency(dto),
        method: resolvePaymentMethodFormValue(readRawMethodFromUnknown(dto)),
        cashRegisterName: dto.cashRegisterName?.trim() || null,
        note: detailNotes(dto),
        paidAtUtc: detailPaidAt(dto),
        appointmentId: detailAppointmentId(dto),
        examinationId: detailExaminationId(dto)
    };
}

/** Tahsis satırı: ücret açıklaması boşsa "Ücret"; tutar okunamazsa 0. */
export function mapPaymentAllocationDtoToVm(dto: PaymentAllocationItemDto): PaymentAllocationVm {
    return {
        chargeId: dto.chargeId,
        description: dto.chargeDescription?.trim() || 'Ücret',
        amount: num(dto.amount) ?? 0,
        chargeAmount: num(dto.chargeAmount),
        chargeRemainingAmount: num(dto.chargeRemainingAmount)
    };
}

export function mapPaymentDetailDtoToEditVm(dto: PaymentDetailDto): PaymentEditVm {
    const amount = detailAmount(dto);

    return {
        id: dto.id,
        clientId: detailClientId(dto) ?? '',
        petId: detailPetId(dto) ?? '',
        appointmentId: detailAppointmentId(dto),
        examinationId: detailExaminationId(dto),
        amountStr: amount != null ? String(amount) : '',
        currency: detailCurrency(dto),
        method: resolvePaymentMethodFormValue(readRawMethodFromUnknown(dto)) ?? 'cash',
        paidAtUtc: detailPaidAt(dto),
        note: firstTrimmed(dto.notes, readDtoString(dto, ['Notes'])) ?? ''
    };
}

export function mapPagedPaymentsToVm(result: PaymentListItemDtoPagedResult): {
    items: PaymentListItemVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
} {
    const items = (result.items ?? []).map(mapPaymentListItemDtoToVm);

    return {
        items,
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.totalItems,
        totalPages: result.totalPages
    };
}

/**
 * GET `/api/v1/payments` — canonical query: `Page`, `PageSize`, `Search`, `ClientId`, `PetId`, `Method`, `paidFromUtc`, `paidToUtc` (+ `clinicId`).
 * Backend `paidAtUtc >= paidFromUtc` ve `<= paidToUtc` (iki uç dahil); İstanbul günü başı ve günü sonu (23:59:59.999) gönderilir.
 */
export function paymentsQueryToHttpParams(query: PaymentsListQuery, opts?: { omitPaging?: boolean }): HttpParams {
    let p = new HttpParams();

    if (!opts?.omitPaging) {
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 10;

        p = p.set('Page', String(page));
        p = p.set('PageSize', String(pageSize));
    }

    if (query.search?.trim()) {
        p = p.set('Search', query.search.trim());
    }

    if (query.clinicId?.trim()) {
        p = p.set('clinicId', query.clinicId.trim());
    }

    if (query.clientId?.trim()) {
        p = p.set('ClientId', query.clientId.trim());
    }

    if (query.petId?.trim()) {
        p = p.set('PetId', query.petId.trim());
    }

    if (query.method?.trim()) {
        try {
            const enumVal = paymentMethodCanonicalToApiEnum(query.method.trim());

            p = p.set('Method', String(enumVal));
        } catch {
            /* bilinmeyen yöntem — parametre gönderme */
        }
    }

    const paidFromUtc = query.paidFromDate?.trim() ? dateOnlyInputToIstanbulStartUtcIso(query.paidFromDate.trim()) : '';

    if (paidFromUtc) {
        p = p.set('paidFromUtc', paidFromUtc);
    }

    const paidToUtc = query.paidToDate?.trim() ? dateOnlyInputToIstanbulEndUtcIso(query.paidToDate.trim()) : '';

    if (paidToUtc) {
        p = p.set('paidToUtc', paidToUtc);
    }

    return p;
}

/** PUT gövdesi; POST için `mapCreatePaymentToApiBody` aynı alanlara `requestId` ve tahsisleri ekler. */
export function mapUpdatePaymentToApiBody(req: UpdatePaymentRequest): PaymentCreateRequestDto {
    const clientId = req.clientId.trim();
    const petId = req.petId?.trim() ? req.petId.trim() : null;
    const clinicId = req.clinicId.trim();

    if (!clinicId) {
        throw new Error('PAYMENT_WRITE_CLINIC_ID_REQUIRED');
    }

    const appointmentId = req.appointmentId?.trim() ? req.appointmentId.trim() : null;
    const examinationId = req.examinationId?.trim() ? req.examinationId.trim() : null;
    const notes = req.notes?.trim() ? req.notes.trim() : null;
    const paidAtUtc = req.paidAtUtc?.trim() ?? '';

    if (!paidAtUtc) {
        throw new Error('PAYMENT_WRITE_PAID_AT_REQUIRED');
    }

    const body: PaymentCreateRequestDto = {
        clinicId,
        clientId,
        petId,
        appointmentId,
        examinationId,
        amount: req.amount,
        currency: req.currency.trim(),
        method: paymentMethodCanonicalToApiEnum(req.method),
        paidAtUtc,
        notes
    };

    return body;
}

export function mapCreatePaymentToApiBody(req: CreatePaymentRequest): PaymentCreateWithAllocationsRequestDto {
    return {
        ...mapUpdatePaymentToApiBody(req),
        requestId: req.requestId.trim(),
        allocations: req.allocations.map((a) => ({ chargeId: a.chargeId.trim(), amount: a.amount })),
        ...(req.creditAmount && req.creditAmount > 0 ? { creditAmount: req.creditAmount } : {}),
        ...(req.cashRegisterId ? { cashRegisterId: req.cashRegisterId } : {})
    };
}

export interface PaymentUpsertFormAdapterInput {
    clinicId: string;
    clientId: string;
    /** Boş veya atlanmış — API gövdesinde null. */
    petId?: string | null;
    appointmentId?: string | null;
    examinationId?: string | null;
    amount: number;
    currency: string;
    method: string;
    paidAtUtc: string;
    note?: string | null;
}

export function mapPaymentUpsertFormToWriteRequest(input: PaymentUpsertFormAdapterInput): UpdatePaymentRequest {
    const petRaw = input.petId;
    const petId = typeof petRaw === 'string' && petRaw.trim() ? petRaw.trim() : null;

    return {
        clinicId: input.clinicId.trim(),
        clientId: input.clientId.trim(),
        petId,
        appointmentId: input.appointmentId?.trim() ? input.appointmentId.trim() : null,
        examinationId: input.examinationId?.trim() ? input.examinationId.trim() : null,
        amount: input.amount,
        currency: input.currency.trim(),
        method: input.method.trim(),
        paidAtUtc: input.paidAtUtc.trim(),
        notes: input.note?.trim() ? input.note.trim() : null
    };
}
