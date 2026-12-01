import { parseLabResultStatus } from '@/app/entities/lab-result/utils/lab-result-status.utils';
import { HttpParams } from '@angular/common/http';
import { parseAppointmentStatusRawToEnum } from '@/app/entities/appointment/utils/appointment-status.utils';
import { parseAppointmentTypeEnumValue } from '@/app/entities/appointment/utils/appointment-type.utils';
import type {
    PetCreateRequestDto,
    PetDetailDto,
    PetHistoryHospitalizationItemDto,
    PetHistorySummaryDto,
    PetListItemDto,
    PetListItemDtoPagedResult,
    PetStatusUpdateRequestDto,
    PetStatusUpdateResultDto
} from '@/app/entities/pet/models/pet-api.model';
import type { PetUpsertFormValue } from '@/app/entities/pet/forms/pet-upsert-form.model';
import type { CreatePetRequest } from '@/app/entities/pet/models/pet-create.model';
import { parseDecimalFormInput } from '@/app/shared/utils/decimal-form.utils';
import { formatVitalNumber } from '@/app/entities/vital-measurement/utils/vital-measurement-rules';
import type { PetsListQuery } from '@/app/entities/pet/models/pet-query.model';
import type {
    PetDetailVm,
    PetEditVm,
    PetHistorySummaryVm,
    PetListItemVm,
    PetStatusUpdateRequest,
    PetStatusUpdateResult
} from '@/app/entities/pet/models/pet-vm.model';
import { PET_HISTORY_BLOCK_KEYS } from '@/app/entities/pet/models/pet-vm.model';
import { mapPetAlertsDtoToVm, petAlertsFormToWrite } from '@/app/shared/pet-alerts/pet-alerts.utils';
import { formatPetNeutered, normalizePetGender, parsePetLifeStatus, resolvePetGenderFormValue } from '@/app/entities/pet/utils/pet-status.utils';

const EM = '—';

function str(v: string | null | undefined): string {
    return v?.trim() ? v : EM;
}

function speciesName(v: string | null | undefined): string {
    return v?.trim() ? v : '-';
}

/** Kilo gösterimi: bilinmeyen ya da 0 kilo "—" (listede "0" ve telefonda "0 kg" yazılmaz, G-05). */
function weightDisplay(v: number | null | undefined): string {
    const n = Number(v);

    return v != null && Number.isFinite(n) && n > 0 ? formatVitalNumber('weightKg', n) : EM;
}

/** Form/raw değer → güvenli trim (`type="date"` / `number` kenar durumları). */
function trimFormText(value: unknown): string {
    if (value == null) {
        return '';
    }

    if (typeof value === 'string') {
        return value.trim();
    }

    return String(value).trim();
}

function firstTrimmed(...vals: Array<string | null | undefined>): string | null {
    for (const v of vals) {
        if (typeof v === 'string' && v.trim()) {
            return v.trim();
        }
    }

    return null;
}

function readDtoString(dto: PetListItemDto | PetDetailDto, keys: string[]): string | null {
    const o = dto as unknown as Record<string, unknown>;

    for (const k of keys) {
        const v = o[k];

        if (typeof v === 'string' && v.trim()) {
            return v.trim();
        }
    }

    return null;
}

function readDtoBoolean(dto: PetDetailDto, keys: string[]): boolean | null {
    const o = dto as unknown as Record<string, unknown>;

    for (const k of keys) {
        const v = o[k];

        if (typeof v === 'boolean') {
            return v;
        }
    }

    return null;
}

function canonicalPetIdentityString(dto: PetDetailDto, camelKey: keyof PetDetailDto, pascalKey: string): string {
    const direct = dto[camelKey];

    if (typeof direct === 'string' && direct.trim()) {
        return direct.trim();
    }

    return readDtoString(dto, [pascalKey]) ?? '';
}

function canonicalPetIsNeutered(dto: PetDetailDto): boolean | null {
    if (dto.isNeutered === true || dto.isNeutered === false) {
        return dto.isNeutered;
    }

    return readDtoBoolean(dto, ['IsNeutered']);
}

function canonicalBreedId(dto: PetListItemDto | PetDetailDto): string {
    return firstTrimmed(dto.breedId, readDtoString(dto, ['BreedId'])) ?? '';
}

function canonicalBreedDisplay(dto: PetListItemDto | PetDetailDto): string {
    return str(firstTrimmed(dto.breedName, dto.breed, readDtoString(dto, ['BreedName', 'Breed'])));
}

/** GET DTO: `gender` / `Gender` sayı (1/2) veya metin. */
function readPetGenderRaw(dto: PetListItemDto | PetDetailDto): string | number | null | undefined {
    const o = dto as unknown as Record<string, unknown>;
    const g = o['gender'] ?? o['Gender'];

    if (g === null || g === undefined) {
        return undefined;
    }

    if (typeof g === 'number' && !Number.isNaN(g)) {
        return g;
    }

    if (typeof g === 'string' && g.trim()) {
        return g.trim();
    }

    return undefined;
}

/** Detay/liste VM: `petGenderLabel` için canonical `male`/`female` veya boşta EM. */
function canonicalGenderRaw(dto: PetListItemDto | PetDetailDto): string {
    const resolved = resolvePetGenderFormValue(readPetGenderRaw(dto));

    return resolved ? resolved : EM;
}

/** Detay okuma: canonical `birthDate` (DateOnly); yalnızca eski API için `birthDateUtc` yedeği. */
function canonicalPetBirthDateRead(dto: PetDetailDto): string | null {
    return firstTrimmed(
        dto.birthDate,
        readDtoString(dto, ['BirthDate']),
        dto.birthDateUtc,
        readDtoString(dto, ['BirthDateUtc'])
    );
}

function canonicalColorId(dto: PetListItemDto | PetDetailDto): string | null {
    return firstTrimmed(dto.colorId, readDtoString(dto, ['ColorId']));
}

/** Gösterim: önce `colorName`, yoksa eski düz `color` metni. */
function canonicalColorDisplayName(dto: PetListItemDto | PetDetailDto): string {
    return str(
        firstTrimmed(dto.colorName, readDtoString(dto, ['ColorName']), dto.color, readDtoString(dto, ['Color']))
    );
}

/**
 * POST /pets yanıtından oluşturulan hayvan kimliğini çıkarır.
 * `PetDetailDto`, sarmalayıcı `data`/`value` veya `petId` / PascalCase alan adları için uyum katmanı.
 */
export function extractCreatedPetIdFromPostResponse(body: unknown): string | null {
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
    const idKeys = ['id', 'Id', 'petId', 'PetId'];

    for (const k of idKeys) {
        const s = pickPetIdString(o[k]);

        if (s) {
            return s;
        }
    }

    const wrappers = ['data', 'Data', 'value', 'Value', 'result', 'Result', 'pet', 'Pet'];

    for (const w of wrappers) {
        const inner = o[w];

        if (inner && typeof inner === 'object') {
            const n = inner as Record<string, unknown>;

            for (const k of idKeys) {
                const s = pickPetIdString(n[k]);

                if (s) {
                    return s;
                }
            }
        }
    }

    return null;
}

function pickPetIdString(v: unknown): string | null {
    if (typeof v === 'string' && v.trim()) {
        return v.trim();
    }

    if (typeof v === 'number' && !Number.isNaN(v)) {
        return String(v);
    }

    return null;
}

/** Tür/ırk seçicide `value`/`label` — `SelectOption` ile uyumlu. */
export interface PetBreedOptionLike {
    value: string;
    label: string;
}

/** Seçili `breedId` için legacy `breed` metin alanı (ırk adı). */
export function resolvePetBreedWriteLabel(breedId: string, options: ReadonlyArray<PetBreedOptionLike>): string | undefined {
    const id = breedId?.trim();

    if (!id) {
        return undefined;
    }

    const opt = options.find((x) => x.value === id);
    const label = opt?.label?.trim();

    return label ? label : undefined;
}

/** Typed form değeri → `CreatePetRequest` (`parseDecimalFormInput`, `birthDateInput`, breed legacy metni). */
export function mapPetUpsertFormToCreateRequest(
    v: Readonly<PetUpsertFormValue>,
    breedOptions: ReadonlyArray<PetBreedOptionLike>
): CreatePetRequest {
    const wNum = parseDecimalFormInput(v.weightStr);
    const breedLabel = resolvePetBreedWriteLabel(v.breedId, breedOptions);
    const birthRaw = trimFormText(v.birthDate);
    const notesRaw = trimFormText(v.notes);
    const microchipRaw = trimFormText(v.microchipNumber);
    const passportRaw = trimFormText(v.passportOrTagNumber);
    const protocolRaw = trimFormText(v.specialProtocolNumber);

    return {
        clientId: v.clientId.trim(),
        name: v.name.trim(),
        speciesId: v.speciesId.trim(),
        breedId: v.breedId.trim() || undefined,
        breed: breedLabel,
        gender: v.gender.trim() || undefined,
        birthDateInput: birthRaw || undefined,
        colorId: v.colorId.trim() || undefined,
        patternId: v.patternId.trim() || undefined,
        weight: wNum,
        microchipNumber: microchipRaw || undefined,
        passportOrTagNumber: passportRaw || undefined,
        specialProtocolNumber: protocolRaw || undefined,
        // Form her zaman gönderir: boş değer düzenlemede temizler (sunucuda null = dokunma).
        hbsAnimalId: trimFormText(v.hbsAnimalId),
        isNeutered: v.isNeutered,
        notes: notesRaw || undefined,
        ...petAlertsFormToWrite(v.alertFlags, v.alertNote)
    };
}

/** Form canonical (`male` / `female`) → API `PetGender` sayısı (Male=1, Female=2). Bilinmeyen/boş → gönderilmez. */
export function petGenderFormToApiEnum(gender: string | null | undefined): 1 | 2 | null {
    const t = gender?.trim();

    if (!t) {
        return null;
    }

    const n = normalizePetGender(t);

    if (n === 'male') {
        return 1;
    }

    if (n === 'female') {
        return 2;
    }

    return null;
}

/** `CreatePetRequest` → API gövdesi. `clientId`↔`ownerId` write farkı backend teyidi gerektirir; şimdilik `clientId`. */
export function mapCreatePetToApiBody(req: CreatePetRequest): PetCreateRequestDto {
    const body: PetCreateRequestDto = {
        clientId: req.clientId.trim(),
        name: req.name.trim(),
        speciesId: req.speciesId.trim()
    };
    const breedId = req.breedId?.trim();

    if (breedId) {
        body.breedId = breedId;
    }

    // Geçici geri uyumluluk: text `breed` bekleyen eski backend sürümleri için.
    const breed = req.breed?.trim();

    if (breed) {
        body.breed = breed;
    }

    const genderNum = petGenderFormToApiEnum(req.gender);

    if (genderNum != null) {
        body.gender = genderNum;
    }

    const birthIn = trimFormText(req.birthDateInput);

    if (birthIn) {
        body.birthDate = birthIn;
    } else if (req.approximateAgeMonths != null) {
        body.approximateAgeMonths = req.approximateAgeMonths;
    }

    const colorId = req.colorId?.trim();

    if (colorId) {
        body.colorId = colorId;
    }

    const patternId = req.patternId?.trim();

    if (patternId) {
        body.patternId = patternId;
    }

    if (req.weight != null && !Number.isNaN(Number(req.weight))) {
        body.weight = Number(req.weight);
    }

    const notes = trimFormText(req.notes);

    if (notes) {
        body.notes = notes;
    }

    const microchip = trimFormText(req.microchipNumber);

    if (microchip) {
        body.microchipNumber = microchip;
    }

    const passport = trimFormText(req.passportOrTagNumber);

    if (passport) {
        body.passportOrTagNumber = passport;
    }

    const protocol = trimFormText(req.specialProtocolNumber);

    if (protocol) {
        body.specialProtocolNumber = protocol;
    }

    if (req.hbsAnimalId !== undefined) {
        body.hbsAnimalId = trimFormText(req.hbsAnimalId);
    }

    if (req.alertFlags !== undefined) {
        body.alertFlags = [...req.alertFlags];
    }

    if (req.alertNote !== undefined) {
        body.alertNote = req.alertNote;
    }

    body.isNeutered = req.isNeutered ?? null;

    return body;
}

export function mapPetListItemDtoToVm(dto: PetListItemDto): PetListItemVm {
    const weightStr = weightDisplay(dto.weight);

    return {
        id: dto.id,
        clientId: dto.clientId?.trim() ? dto.clientId : null,
        clientName: dto.clientName?.trim() ?? '',
        speciesId: firstTrimmed(dto.speciesId ?? undefined, readDtoString(dto, ['SpeciesId'])),
        name: str(dto.name),
        speciesName: speciesName(dto.speciesName),
        breed: canonicalBreedDisplay(dto),
        colorName: canonicalColorDisplayName(dto),
        weight: weightStr,
        status: parsePetLifeStatus(dto.status)
    };
}

/** GET detay: sahip adı — önce `clientName`, sonra `ownerName`. */
function canonicalPetDetailOwnerName(dto: PetDetailDto): string {
    return str(
        firstTrimmed(
            dto.clientName,
            readDtoString(dto, ['ClientName']),
            dto.ownerName,
            readDtoString(dto, ['OwnerName'])
        )
    );
}

/** GET detay: telefon — önce `clientPhone`, sonra `ownerPhone`. */
function canonicalPetDetailOwnerPhone(dto: PetDetailDto): string {
    return str(
        firstTrimmed(
            dto.clientPhone,
            readDtoString(dto, ['ClientPhone']),
            dto.ownerPhone,
            readDtoString(dto, ['OwnerPhone'])
        )
    );
}

/** GET detay: e-posta — `clientEmail` (PascalCase yedeği). */
function canonicalPetDetailClientEmail(dto: PetDetailDto): string {
    return str(firstTrimmed(dto.clientEmail, readDtoString(dto, ['ClientEmail'])));
}

function canonicalPetDetailOwnerNavId(dto: PetDetailDto): string | null {
    const id = firstTrimmed(
        dto.ownerId,
        readDtoString(dto, ['OwnerId']),
        dto.clientId,
        readDtoString(dto, ['ClientId'])
    );

    return id ?? null;
}

/** GET `/pets/{id}` → `PetDetailVm` (özet alanları API ile hizalı; UI önceliği için bkz. `PetDetailVm`). */
export function mapPetDetailDtoToVm(dto: PetDetailDto): PetDetailVm {
    const petAlerts = mapPetAlertsDtoToVm(dto.petAlerts);
    const vac = dto.vaccinationsSummary;
    const ex = dto.examinationsSummary;
    const ap = dto.appointmentsSummary;

    const weightStr = weightDisplay(dto.weight);

    return {
        petAlerts,
        id: dto.id,
        name: str(dto.name),
        speciesId: dto.speciesId?.trim() ? dto.speciesId.trim() : null,
        speciesName: speciesName(dto.speciesName),
        breed: canonicalBreedDisplay(dto),
        gender: canonicalGenderRaw(dto),
        birthDate: canonicalPetBirthDateRead(dto),
        birthDateIsApproximate: dto.birthDateIsApproximate === true,
        colorName: canonicalColorDisplayName(dto),
        patternName: str(firstTrimmed(dto.patternName, readDtoString(dto, ['PatternName']))),
        weight: weightStr,
        microchipNumber: str(canonicalPetIdentityString(dto, 'microchipNumber', 'MicrochipNumber')),
        passportOrTagNumber: str(canonicalPetIdentityString(dto, 'passportOrTagNumber', 'PassportOrTagNumber')),
        specialProtocolNumber: str(canonicalPetIdentityString(dto, 'specialProtocolNumber', 'SpecialProtocolNumber')),
        hbsAnimalId: str(dto.hbsAnimalId),
        isNeutered: formatPetNeutered(canonicalPetIsNeutered(dto)),
        notes: dto.notes != null && dto.notes.trim().length > 0 ? dto.notes : EM,
        ownerId: canonicalPetDetailOwnerNavId(dto),
        clientName: canonicalPetDetailOwnerName(dto),
        clientPhone: canonicalPetDetailOwnerPhone(dto),
        clientEmail: canonicalPetDetailClientEmail(dto),
        ...petStatusFields(dto),
        deletedAtUtc: dto.deletedAtUtc ?? null,
        deletedByUserName: dto.deletedByUserName?.trim() || null,
        deletedWithClient: dto.deletedWithClient === true,
        vaccinationsSummary: {
            totalCount: vac?.totalCount ?? 0,
            items: (vac?.items ?? []).map((x) => ({
                id: x.id,
                name: str(x.name)
            }))
        },
        examinationsSummary: {
            totalCount: ex?.totalCount ?? 0,
            lastExaminedAtUtc: ex?.lastExaminedAtUtc ?? null
        },
        appointmentsSummary: {
            totalCount: ap?.totalCount ?? 0,
            upcomingCount: ap?.upcomingCount ?? null
        }
    };
}

/** Detay ve `PUT /pets/{id}/status` yanıtı ortak: vefat tarihi yalnız `Deceased` iken anlamlıdır. */
function petStatusFields(dto: Pick<PetDetailDto, 'status' | 'deceasedOn' | 'rowVersion'>): PetStatusUpdateResult {
    const status = parsePetLifeStatus(dto.status);

    return {
        status,
        deceasedOn: status === 'Deceased' ? safeTrim(dto.deceasedOn) : null,
        rowVersion: safeTrim(dto.rowVersion)
    };
}

export function mapPetStatusUpdateResultDtoToVm(dto: PetStatusUpdateResultDto): PetStatusUpdateResult {
    return petStatusFields(dto);
}

export function mapPetStatusUpdateToApiBody(req: PetStatusUpdateRequest): PetStatusUpdateRequestDto {
    const deceasedOn = req.status === 'Deceased' ? req.deceasedOn?.trim() : '';

    return { status: req.status, ...(deceasedOn ? { deceasedOn } : {}), rowVersion: req.rowVersion };
}

export function mapPetDetailDtoToEditVm(dto: PetDetailDto): PetEditVm {
    const birthDateInput = toBirthDateFormInput(canonicalPetBirthDateRead(dto));
    const speciesId = dto.speciesId?.trim() ?? '';
    const breedId = canonicalBreedId(dto);
    const breedNameLabel =
        firstTrimmed(dto.breedName, dto.breed, readDtoString(dto, ['BreedName', 'Breed'])) ?? null;
    const clientId = dto.clientId?.trim() || dto.ownerId?.trim() || '';
    const weightStr =
        dto.weight != null && !Number.isNaN(Number(dto.weight)) ? String(dto.weight) : '';

    return {
        id: dto.id,
        clientId,
        name: dto.name?.trim() ?? '',
        speciesId,
        breedId,
        breedName: breedNameLabel,
        gender: resolvePetGenderFormValue(readPetGenderRaw(dto)),
        birthDateInput,
        colorId: canonicalColorId(dto) ?? '',
        colorName:
            firstTrimmed(dto.colorName, readDtoString(dto, ['ColorName']), dto.color, readDtoString(dto, ['Color'])) ??
            null,
        patternId: firstTrimmed(dto.patternId, readDtoString(dto, ['PatternId'])) ?? '',
        patternName: firstTrimmed(dto.patternName, readDtoString(dto, ['PatternName'])) ?? null,
        weightStr,
        microchipNumber: canonicalPetIdentityString(dto, 'microchipNumber', 'MicrochipNumber'),
        passportOrTagNumber: canonicalPetIdentityString(dto, 'passportOrTagNumber', 'PassportOrTagNumber'),
        specialProtocolNumber: canonicalPetIdentityString(dto, 'specialProtocolNumber', 'SpecialProtocolNumber'),
        hbsAnimalId: dto.hbsAnimalId?.trim() ?? '',
        isNeutered: canonicalPetIsNeutered(dto),
        notes: dto.notes?.trim() ?? '',
        petAlerts: dto.petAlerts ? mapPetAlertsDtoToVm(dto.petAlerts) : null
    };
}

/** `YYYY-MM-dd` veya ISO string → form `type="date"` değeri. */
function toBirthDateFormInput(raw: string | null | undefined): string {
    const t = firstTrimmed(raw);

    if (!t) {
        return '';
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
        return t;
    }

    const d = new Date(t);

    if (Number.isNaN(d.getTime())) {
        return '';
    }

    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');

    return `${y}-${m}-${day}`;
}

export function mapPagedPetsToVm(result: PetListItemDtoPagedResult): {
    items: PetListItemVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
} {
    return {
        items: (result.items ?? []).map(mapPetListItemDtoToVm),
        page: result.page,
        pageSize: result.pageSize,
        totalItems: result.totalItems,
        totalPages: result.totalPages
    };
}

function historyHospitalizationIsActive(dto: PetHistoryHospitalizationItemDto, discharged: string | null): boolean {
    if (dto.isActive === true) {
        return true;
    }

    if (dto.isActive === false) {
        return false;
    }

    return discharged == null;
}

/** GET /pets/{id}/history-summary → VM (bloklar backend’de sıralı; boş dizi güvenli). */
export function mapPetHistorySummaryDtoToVm(dto: PetHistorySummaryDto): PetHistorySummaryVm {
    const petId = dto.petId?.trim() ?? '';

    return {
        petId,
        petName: str(dto.petName),
        clientId: dto.clientId?.trim() ? dto.clientId.trim() : null,
        clientName: str(dto.clientName),
        recentAppointments: (dto.recentAppointments ?? [])
            .map((x) => {
                const id = x.id?.trim();

                if (!id) {
                    return null;
                }

                const status = parseAppointmentStatusRawToEnum(x.status);
                const appointmentType = parseAppointmentTypeEnumValue(x.appointmentType);

                return {
                    id,
                    scheduledAtUtc: safeTrim(x.scheduledAtUtc),
                    status,
                    appointmentType,
                    appointmentTypeName: x.appointmentTypeName?.trim() ? x.appointmentTypeName.trim() : null,
                    notes: x.notes?.trim() ? x.notes.trim() : null,
                    clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null
                };
            })
            .filter((x): x is NonNullable<typeof x> => x != null),
        recentExaminations: (dto.recentExaminations ?? [])
            .map((x) => {
                const id = x.id?.trim();

                if (!id) {
                    return null;
                }

                return {
                    id,
                    examinedAtUtc: safeTrim(x.examinedAtUtc),
                    visitReason: str(x.visitReason),
                    clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null
                };
            })
            .filter((x): x is NonNullable<typeof x> => x != null),
        recentTreatments: (dto.recentTreatments ?? [])
            .map((x) => {
                const id = x.id?.trim();

                if (!id) {
                    return null;
                }

                return {
                    id,
                    treatmentDateUtc: safeTrim(x.treatmentDateUtc),
                    title: str(x.title),
                    clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null
                };
            })
            .filter((x): x is NonNullable<typeof x> => x != null),
        recentPrescriptions: (dto.recentPrescriptions ?? [])
            .map((x) => {
                const id = x.id?.trim();

                if (!id) {
                    return null;
                }

                return {
                    id,
                    prescribedAtUtc: safeTrim(x.prescribedAtUtc),
                    title: str(x.title),
                    clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null
                };
            })
            .filter((x): x is NonNullable<typeof x> => x != null),
        recentLabResults: (dto.recentLabResults ?? [])
            .map((x) => {
                const id = x.id?.trim();

                if (!id) {
                    return null;
                }

                return {
                    id,
                    resultDateUtc: safeTrim(x.resultDateUtc),
                    testName: str(x.testName),
                    status: parseLabResultStatus(x.status),
                    requestedAtUtc: safeTrim(x.requestedAtUtc),
                    awaitingInterpretation: x.awaitingInterpretation === true,
                    clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null
                };
            })
            .filter((x): x is NonNullable<typeof x> => x != null),
        recentHospitalizations: (dto.recentHospitalizations ?? [])
            .map((x) => {
                const id = x.id?.trim();

                if (!id) {
                    return null;
                }

                const dischargedAtUtc = safeTrim(x.dischargedAtUtc);
                const isActive = historyHospitalizationIsActive(x, dischargedAtUtc);

                return {
                    id,
                    admittedAtUtc: safeTrim(x.admittedAtUtc),
                    reason: str(x.reason),
                    dischargedAtUtc,
                    isActive,
                    clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null
                };
            })
            .filter((x): x is NonNullable<typeof x> => x != null),
        recentPayments: (dto.recentPayments ?? [])
            .map((x) => {
                const id = x.id?.trim();

                if (!id) {
                    return null;
                }

                const amount = x.amount;
                const num =
                    amount != null && typeof amount === 'number' && !Number.isNaN(amount) ? amount : null;

                return {
                    id,
                    paidAtUtc: safeTrim(x.paidAtUtc),
                    amount: num,
                    currency: x.currency?.trim() ? x.currency.trim() : null,
                    method: x.method,
                    clinicName: x.clinicName?.trim() ? x.clinicName.trim() : null
                };
            })
            .filter((x): x is NonNullable<typeof x> => x != null),
        omittedBlocks: PET_HISTORY_BLOCK_KEYS.filter((k) => (dto.omittedBlocks ?? []).includes(k))
    };
}

function safeTrim(v: string | null | undefined): string | null {
    const t = v?.trim();

    return t ? t : null;
}

/**
 * GET `/api/v1/pets` — canonical query: `Page`, `PageSize`, `Search`, `Sort`, `Order`, `SpeciesId`, `ClientId`, `Status` (+ opsiyonel legacy `Species`).
 * (@see docs/BACKEND-INTEGRATION.md — liste sorguları.)
 */
export function petsQueryToHttpParams(query: PetsListQuery): HttpParams {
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

    if (query.speciesId?.trim()) {
        p = p.set('SpeciesId', query.speciesId.trim());
    }

    // Geçici geri uyumluluk: bazı eski backend sürümleri text `Species` bekleyebilir.
    if (query.species?.trim()) {
        p = p.set('Species', query.species.trim());
    }

    if (query.clientId?.trim()) {
        p = p.set('ClientId', query.clientId.trim());
    }

    if (query.status) {
        p = p.set('Status', query.status);
    }

    return p;
}

