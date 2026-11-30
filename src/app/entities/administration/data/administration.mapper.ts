import { HttpParams } from '@angular/common/http';
import type {
    AdministrationCreateRequestDto,
    AdministrationCreateResultDto,
    AdministrationDto,
    AdministrationPagedResultDto
} from '@/app/entities/administration/models/administration-api.model';
import type {
    AdministrationCreateResultVm,
    AdministrationsListQuery,
    AdministrationsPagedVm,
    AdministrationStockOutcome,
    AdministrationVm,
    CreateAdministrationRequest
} from '@/app/entities/administration/models/administration-vm.model';
import { administrationRouteFromApi } from '@/app/entities/administration/utils/administration-route.utils';
import { administrationBillingVm } from '@/app/entities/administration/utils/administration-labels';
import { toYmdOrNull } from '@/app/entities/inventory/utils/stock-batch-expiry.utils';

function trimmedOrNull(v: string | null | undefined): string | null {
    const t = v?.trim();

    return t ? t : null;
}

function mapStockOutcome(v: string | null | undefined): AdministrationStockOutcome | null {
    return v === 'StockReturned' || v === 'WrittenOff' ? v : null;
}

export function mapAdministrationDtoToVm(dto: AdministrationDto): AdministrationVm {
    return {
        id: dto.id,
        petId: dto.petId,
        examinationId: trimmedOrNull(dto.examinationId),
        treatmentId: trimmedOrNull(dto.treatmentId),
        productId: dto.productId,
        productName: dto.productName?.trim() || '—',
        productSku: trimmedOrNull(dto.productSku),
        unit: dto.unit?.trim() ?? '',
        quantity: dto.quantity,
        administeredAtUtc: dto.administeredAtUtc,
        notes: trimmedOrNull(dto.notes),
        isVoided: dto.status === 'Voided',
        voidedAtUtc: trimmedOrNull(dto.voidedAtUtc),
        voidReason: trimmedOrNull(dto.voidReason),
        voidStockOutcome: mapStockOutcome(dto.voidStockOutcome),
        addedAfterFinalization: dto.addedAfterFinalization === true,
        lateEntryReason: trimmedOrNull(dto.lateEntryReason),
        createdAtUtc: dto.createdAtUtc,
        batchId: trimmedOrNull(dto.batchId),
        lotNumber: trimmedOrNull(dto.lotNumber),
        expiryDate: toYmdOrNull(dto.expiryDate),
        vaccinationId: trimmedOrNull(dto.vaccinationId),
        route: administrationRouteFromApi(dto.route),
        site: trimmedOrNull(dto.site),
        productManufacturer: trimmedOrNull(dto.productManufacturer),
        billing: administrationBillingVm(dto.billing),
        includedInPackage: !!trimmedOrNull(dto.packageChargeSuggestionId)
    };
}

export function mapPagedAdministrationsToVm(result: AdministrationPagedResultDto): AdministrationsPagedVm {
    return {
        items: (result.items ?? []).map(mapAdministrationDtoToVm),
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.totalItems,
        totalPages: result.totalPages
    };
}

export function mapAdministrationCreateResultDtoToVm(dto: AdministrationCreateResultDto): AdministrationCreateResultVm {
    return {
        created: dto.created,
        administration: mapAdministrationDtoToVm(dto.administration),
        stock: {
            quantityOnHand: dto.stock.quantityOnHand,
            availableQuantity: dto.stock.availableQuantity ?? dto.stock.quantityOnHand,
            minimumStockLevel: dto.stock.minimumStockLevel,
            isBelowMinimum: dto.stock.isBelowMinimum,
            countRequired: dto.stock.countRequired === true
        }
    };
}

/** GET `/api/v1/administrations` — `clinicId` zorunlu kapsam olduğundan çağıran sağlar; iptaller varsayılan gizli. */
export function administrationsQueryToHttpParams(query: AdministrationsListQuery): HttpParams {
    let p = new HttpParams().set('page', String(query.page ?? 1)).set('pageSize', String(query.pageSize ?? 20));

    for (const key of ['clinicId', 'petId', 'examinationId', 'treatmentId', 'productId'] as const) {
        const v = query[key]?.trim();

        if (v) {
            p = p.set(key, v);
        }
    }

    if (query.includeVoided) {
        p = p.set('includeVoided', 'true');
    }

    return p;
}

export function mapCreateAdministrationToApiBody(clinicId: string, req: CreateAdministrationRequest): AdministrationCreateRequestDto {
    return {
        clinicId: clinicId.trim(),
        petId: req.petId.trim(),
        examinationId: trimmedOrNull(req.examinationId),
        treatmentId: trimmedOrNull(req.treatmentId),
        productId: req.productId.trim(),
        quantity: req.quantity,
        administeredAtUtc: trimmedOrNull(req.administeredAtUtc),
        notes: trimmedOrNull(req.notes),
        lateEntryReason: trimmedOrNull(req.lateEntryReason),
        requestId: trimmedOrNull(req.requestId),
        ...(trimmedOrNull(req.batchId) ? { batchId: req.batchId!.trim() } : {}),
        ...(req.route ? { route: req.route } : {}),
        ...(trimmedOrNull(req.site) ? { site: req.site!.trim() } : {}),
        ...(req.acceptStockShortage ? { acceptStockShortage: true } : {})
    };
}
