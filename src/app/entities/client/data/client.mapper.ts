import { mapClientWhatsAppConsentDtoToVm } from '@/app/entities/client/models/client-whatsapp-consent.model';
import { HttpParams } from '@angular/common/http';
import {
    formatAppointmentDurationLabel,
    normalizeAppointmentDurationMinutesFromApi,
    resolveAppointmentScheduledEndUtc
} from '@/app/entities/appointment/data/appointment.mapper';
import { parseAppointmentStatusRawToEnum } from '@/app/entities/appointment/utils/appointment-status.utils';
import type { AppointmentListItemVm } from '@/app/entities/appointment/models/appointment-vm.model';
import type {
    ClientUpsertRequestDto,
    ClientDetailDto,
    ClientKvkkConsentDto,
    ClientKvkkConsentUpdateRequestDto,
    ClientListItemDto,
    ClientListItemDtoPagedResult,
    ClientPaymentSummaryDto,
    ClientRecentAppointmentSummaryItemDto,
    ClientRecentExaminationSummaryItemDto,
    ClientRecentSummaryDto,
    QuickRegisterResultDto
} from '@/app/entities/client/models/client-api.model';
import type { ClientUpsertFormValue } from '@/app/entities/client/forms/client-upsert-form.model';
import type { PetUpsertFormValue } from '@/app/entities/pet/forms/pet-upsert-form.model';
import { petGenderFormToApiEnum } from '@/app/entities/pet/data/pet.mapper';
import type { CreateClientRequest, QuickRegisterRequest, QuickRegisterResult } from '@/app/entities/client/models/client-create.model';
import type {
    ClientDetailVm,
    ClientKvkkConsentUpdateRequest,
    ClientKvkkConsentUpdateResult,
    ClientListItemVm,
    ClientPaymentSummaryVm,
    ClientRecentSummaryVm
} from '@/app/entities/client/models/client-vm.model';
import type { ExaminationListItemVm } from '@/app/entities/examination/models/examination-vm.model';
import type { ClientsListQuery } from '@/app/entities/client/models/client-query.model';
import { parseClientContactChannel } from '@/app/entities/client/utils/client-contact-preference.utils';
import { mapClientInvoicingSummaryDtoToVm } from '@/app/entities/client/utils/client-invoicing.utils';
import { parseKvkkConsentStatus } from '@/app/entities/client/utils/client-kvkk-consent.utils';
import { parseKvkkTextVersion } from '@/app/entities/kvkk/utils/kvkk-form.utils';

const EM = '—';

function str(v: string | null | undefined): string {
    return v?.trim() ? v : EM;
}

export function mapClientListItemDtoToVm(dto: ClientListItemDto): ClientListItemVm {
    return {
        id: dto.id,
        fullName: str(dto.fullName),
        phone: str(dto.phone),
        email: dto.email?.trim() ? dto.email : EM,
        createdAtUtc: dto.createdAtUtc ?? null
    };
}

/**
 * POST /clients yanıtından oluşturulan müşteri kimliğini çıkarır.
 * Doğrudan `ClientDetailDto`, sarmalayıcı `data`/`value` veya PascalCase alan adları için küçük uyum katmanı.
 */
export function extractCreatedClientIdFromPostResponse(body: unknown): string | null {
    if (body == null) {
        return null;
    }

    if (typeof body === 'string') {
        const t = body.trim();

        return t ? t : null;
    }

    if (typeof body !== 'object') {
        return null;
    }

    const o = body as Record<string, unknown>;
    const idKeys = ['id', 'Id', 'clientId', 'ClientId'];

    for (const k of idKeys) {
        const s = pickIdString(o[k]);

        if (s) {
            return s;
        }
    }

    const wrappers = ['data', 'Data', 'value', 'Value', 'result', 'Result', 'client', 'Client'];

    for (const w of wrappers) {
        const inner = o[w];

        if (inner && typeof inner === 'object') {
            const n = inner as Record<string, unknown>;

            for (const k of idKeys) {
                const s = pickIdString(n[k]);

                if (s) {
                    return s;
                }
            }
        }
    }

    return null;
}

function pickIdString(v: unknown): string | null {
    if (typeof v === 'string' && v.trim()) {
        return v.trim();
    }

    if (typeof v === 'number' && !Number.isNaN(v)) {
        return String(v);
    }

    return null;
}

/** Ortak upsert form → servis isteği. */
export function mapClientUpsertFormValueToCreateRequest(value: ClientUpsertFormValue): CreateClientRequest {
    return {
        fullName: value.fullName.trim(),
        phone: value.phone.trim() || undefined,
        email: value.email.trim() || undefined,
        address: value.address.trim() || undefined,
        preferredContactChannel: value.preferredContactChannel,
        remindersOptedOut: value.remindersOptedOut,
        whatsAppRemindersAllowed: value.whatsAppRemindersAllowed,
        notes: value.notes.trim()
    };
}

/**
 * Create/update form → API body; backend’in istemediği alanlar burada çıkarılır (Swagger ile hizalanır).
 * İletişim tercihi verilmezse gövdeye girmez: PUT'ta sunucu mevcut değeri korur (sözleşme §2).
 */
export function mapCreateClientToApiBody(req: CreateClientRequest): ClientUpsertRequestDto {
    const email = req.email?.trim() ? req.email.trim() : null;
    const address = req.address?.trim() ? req.address.trim() : null;
    const phone = req.phone?.trim() ? req.phone.trim() : null;

    return {
        fullName: req.fullName.trim(),
        phone,
        email,
        address,
        ...(req.preferredContactChannel !== undefined ? { preferredContactChannel: req.preferredContactChannel } : {}),
        ...(req.remindersOptedOut !== undefined ? { remindersOptedOut: req.remindersOptedOut } : {}),
        ...(req.invoicingIdentity !== undefined ? { invoicingIdentity: req.invoicingIdentity } : {}),
        ...(req.notes !== undefined ? { notes: req.notes.trim() } : {}),
        ...(req.whatsAppRemindersAllowed !== undefined ? { whatsAppRemindersAllowed: req.whatsAppRemindersAllowed } : {})
    };
}

function mapClientRecentAppointmentItemToVm(dto: ClientRecentAppointmentSummaryItemDto): AppointmentListItemVm {
    const notesRaw = dto.notes?.trim() ? dto.notes.trim() : null;
    const status = parseAppointmentStatusRawToEnum(dto.status);
    const raw = dto as unknown as Record<string, unknown>;
    const scheduledAtUtc = dto.scheduledAtUtc ?? null;
    const durationMinutes = normalizeAppointmentDurationMinutesFromApi(raw['durationMinutes'] ?? raw['DurationMinutes']);
    const scheduledEndUtc = resolveAppointmentScheduledEndUtc(
        scheduledAtUtc,
        typeof raw['scheduledEndUtc'] === 'string' && raw['scheduledEndUtc'].trim()
            ? raw['scheduledEndUtc'].trim()
            : typeof raw['ScheduledEndUtc'] === 'string' && (raw['ScheduledEndUtc'] as string).trim()
              ? (raw['ScheduledEndUtc'] as string).trim()
              : null,
        durationMinutes
    );

    return {
        id: dto.id,
        scheduledAtUtc,
        scheduledEndUtc,
        durationMinutes,
        durationLabel: formatAppointmentDurationLabel(durationMinutes),
        clientId: null,
        clientName: EM,
        petId: dto.petId?.trim() ? dto.petId.trim() : null,
        petName: str(dto.petName),
        speciesName: null,
        appointmentType: null,
        appointmentTypeName: null,
        status,
        lifecycleStatus: null,
        notes: notesRaw
    };
}

function mapClientRecentExaminationItemToVm(dto: ClientRecentExaminationSummaryItemDto): ExaminationListItemVm {
    return {
        id: dto.id,
        clinicId: null,
        clinicName: EM,
        examinedAtUtc: dto.examinedAtUtc ?? null,
        clientId: null,
        clientName: EM,
        petId: dto.petId?.trim() ? dto.petId.trim() : null,
        petName: str(dto.petName),
        appointmentId: null,
        visitReason: str(dto.visitReason)
    };
}

export function mapClientRecentSummaryDtoToVm(dto: ClientRecentSummaryDto): ClientRecentSummaryVm {
    return {
        clientId: dto.clientId?.trim() ?? '',
        appointments: (dto.recentAppointments ?? []).map(mapClientRecentAppointmentItemToVm),
        examinations: (dto.recentExaminations ?? []).map(mapClientRecentExaminationItemToVm)
    };
}

function safeNum(v: unknown): number | null {
    if (v == null) {
        return null;
    }

    if (typeof v === 'number' && !Number.isNaN(v)) {
        return v;
    }

    return null;
}

/** GET /clients/{id}/payment-summary → VM. */
export function mapClientPaymentSummaryDtoToVm(dto: ClientPaymentSummaryDto): ClientPaymentSummaryVm {
    const currencyTotals = (dto.currencyTotals ?? [])
        .map((x) => {
            const c = x.currency?.trim();

            if (!c) {
                return null;
            }

            return {
                currency: c,
                totalAmount: safeNum(x.totalAmount)
            };
        })
        .filter((x): x is NonNullable<typeof x> => x != null);

    const recentPayments = (dto.recentPayments ?? [])
        .map((x) => {
            const id = x.id?.trim();

            if (!id) {
                return null;
            }

            return {
                id,
                paidAtUtc: x.paidAtUtc?.trim() ? x.paidAtUtc.trim() : null,
                clinicId: x.clinicId?.trim() ? x.clinicId.trim() : null,
                clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null,
                petId: x.petId?.trim() ? x.petId.trim() : null,
                petName: x.petName?.trim() ? x.petName.trim() : null,
                amount: safeNum(x.amount),
                currency: x.currency?.trim() ? x.currency.trim() : null,
                method: x.method,
                notes: x.notes?.trim() ? x.notes.trim() : null
            };
        })
        .filter((x): x is NonNullable<typeof x> => x != null);

    return {
        clientId: dto.clientId?.trim() ?? '',
        clientName: str(dto.clientName),
        totalPaymentsCount: dto.totalPaymentsCount ?? 0,
        totalPaidAmount: safeNum(dto.totalPaidAmount),
        currencyTotals,
        lastPaymentAtUtc: dto.lastPaymentAtUtc?.trim() ? dto.lastPaymentAtUtc.trim() : null,
        recentPayments
    };
}

export function mapClientDetailDtoToVm(dto: ClientDetailDto): ClientDetailVm {
    return {
        id: dto.id,
        fullName: str(dto.fullName),
        phone: str(dto.phone),
        email: str(dto.email),
        address: dto.address?.trim() ? dto.address : EM,
        createdAtUtc: dto.createdAtUtc ?? null,
        updatedAtUtc: dto.updatedAtUtc ?? null,
        preferredContactChannel: parseClientContactChannel(dto.preferredContactChannel),
        invoicing: mapClientInvoicingSummaryDtoToVm(dto.invoicing),
        notes: trimmedOrNull(dto.notes),
        deletedAtUtc: dto.deletedAtUtc ?? null,
        deletedByUserName: dto.deletedByUserName?.trim() || null,
        anonymizedAtUtc: dto.anonymizedAtUtc ?? null,
        whatsAppConsent: mapClientWhatsAppConsentDtoToVm(dto.whatsAppConsent),
        ...mapClientKvkkConsentDtoToVm(dto)
    };
}

function trimmedOrNull(v: string | null | undefined): string | null {
    return v?.trim() ? v.trim() : null;
}

/**
 * Detay ve `PUT …/kvkk-consent` yanıtı aynı alan adlarını taşır; `None` iken tarih/işaretleyen gösterilmez.
 * `remindersOptedOut` da ikisinde vardır: Ret bayrağı sunucuda açar (ADR-025), kart yanıttaki değeri gösterir.
 */
export function mapClientKvkkConsentDtoToVm(dto: Omit<ClientKvkkConsentDto, 'id'>): ClientKvkkConsentUpdateResult {
    const status = parseKvkkConsentStatus(dto.kvkkConsentStatus);
    const recorded = status !== 'None';

    return {
        kvkkConsent: {
            status,
            recordedOn: recorded ? (trimmedOrNull(dto.kvkkConsentRecordedOn)?.slice(0, 10) ?? null) : null,
            recordedByName: recorded ? trimmedOrNull(dto.kvkkConsentRecordedByName) : null,
            templateVersion: recorded ? parseKvkkTextVersion(dto.kvkkConsentTemplateVersion) : null,
            templateHash: recorded ? trimmedOrNull(dto.kvkkConsentTemplateHash) : null
        },
        remindersOptedOut: dto.remindersOptedOut === true,
        rowVersion: trimmedOrNull(dto.rowVersion)
    };
}

export function mapClientKvkkConsentUpdateToApiBody(req: ClientKvkkConsentUpdateRequest): ClientKvkkConsentUpdateRequestDto {
    const recordedOn = req.status === 'None' ? '' : (req.recordedOn?.trim() ?? '');

    return { status: req.status, ...(recordedOn ? { recordedOn } : {}), rowVersion: req.rowVersion };
}

export function mapPagedClientsToVm(result: ClientListItemDtoPagedResult): {
    items: ClientListItemVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
} {
    const items = (result.items ?? []).map(mapClientListItemDtoToVm);

    return {
        items,
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.totalItems,
        totalPages: result.totalPages
    };
}

/**
 * GET `/api/v1/clients` — canonical query: `Page`, `PageSize`, `Search`, `Sort`, `Order`
 * (@see docs/BACKEND-INTEGRATION.md — liste sorguları).
 */
export function clientsQueryToHttpParams(query: ClientsListQuery): HttpParams {
    let p = new HttpParams();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    p = p.set('Page', String(page));
    p = p.set('PageSize', String(pageSize));

    if (query.search?.trim()) {
        p = p.set('Search', query.search.trim());
    }

    if (query.sort?.trim()) {
        p = p.set('Sort', query.sort.trim());
    }

    if (query.order?.trim()) {
        p = p.set('Order', query.order.trim());
    }

    return p;
}


/**
 * Müşteri + hayvan form değerleri → hızlı kayıt isteği (mevcut upsert formlarının alanları; adres kullanılmaz). Yaklaşık yaş
 * (yıl + ay) doğum tarihi boşsa aya çevrilir; ikisi birlikte gönderilmez (süreç denetimi bulgu 2, 47).
 */
export function mapQuickRegisterFormsToRequest(
    client: Pick<ClientUpsertFormValue, 'fullName' | 'phone' | 'email'> & Partial<Pick<ClientUpsertFormValue, 'whatsAppRemindersAllowed'>>,
    pet: Pick<PetUpsertFormValue, 'name' | 'speciesId' | 'microchipNumber' | 'breedId' | 'gender' | 'birthDate' | 'isNeutered'>,
    approximateAge?: { years: number | null; months: number | null }
): QuickRegisterRequest {
    const birthDate = pet.birthDate.trim();
    const ageMonths = (approximateAge?.years ?? 0) * 12 + (approximateAge?.months ?? 0);
    const gender = petGenderFormToApiEnum(pet.gender);

    return {
        fullName: client.fullName.trim(),
        phone: client.phone.trim(),
        email: client.email.trim() || undefined,
        petName: pet.name.trim(),
        speciesId: pet.speciesId.trim(),
        microchipNumber: pet.microchipNumber.trim() || undefined,
        breedId: pet.breedId.trim() || undefined,
        gender: gender ?? undefined,
        birthDate: birthDate || undefined,
        approximateAgeMonths: !birthDate && (approximateAge?.years != null || approximateAge?.months != null) ? ageMonths : undefined,
        isNeutered: pet.isNeutered,
        whatsAppRemindersAllowed: client.whatsAppRemindersAllowed === true ? true : undefined
    };
}

/** Boş ya da bilinmeyen alanlar gövdeye girmez (sunucu varsayılanı: bilinmiyor). */
export function mapQuickRegisterToApiBody(req: QuickRegisterRequest): QuickRegisterRequest {
    const body: QuickRegisterRequest = {
        fullName: req.fullName.trim(),
        phone: req.phone.trim(),
        petName: req.petName.trim(),
        speciesId: req.speciesId.trim()
    };
    const optionalText = {
        email: req.email?.trim(),
        microchipNumber: req.microchipNumber?.trim(),
        breedId: req.breedId?.trim(),
        birthDate: req.birthDate?.trim()
    };

    for (const [key, value] of Object.entries(optionalText) as [keyof typeof optionalText, string | undefined][]) {
        if (value) {
            body[key] = value;
        }
    }

    if (req.gender != null) {
        body.gender = req.gender;
    }

    if (req.whatsAppRemindersAllowed) {
        body.whatsAppRemindersAllowed = true;
    }

    if (req.approximateAgeMonths != null) {
        body.approximateAgeMonths = req.approximateAgeMonths;
    }

    if (req.isNeutered != null) {
        body.isNeutered = req.isNeutered;
    }

    return body;
}

/** Her iki kimlik de zorunlu; eksikse `null` (kayıt oluşmuş olabilir, çağıran açık hata verir). */
export function mapQuickRegisterResultDtoToVm(dto: QuickRegisterResultDto | null | undefined): QuickRegisterResult | null {
    const clientId = dto?.clientId?.trim();
    const petId = dto?.petId?.trim();

    return clientId && petId ? { clientId, petId } : null;
}
