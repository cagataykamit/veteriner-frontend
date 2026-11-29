import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { toUserError, type ProblemMessages } from '@/app/shared/utils/api-error.utils';

/**
 * Lab test kataloğu (ADR-055 K5, süreç denetimi 22; `LAB_TEST_CATALOG_API_CONTRACT.md`). Sistem şablonları (Hemogram, Biyokimya) hazır
 * gelir ve değişmez; klinik kopyalayıp düzenler, ücret hizmetine bağlar. Şablon hastanın türüne göre referans aralığı verir.
 */
export interface LabTestSpeciesRange {
    speciesId: string;
    low: number | null;
    high: number | null;
}

export interface LabTestParameter {
    code: string;
    name: string;
    unit: string | null;
    referenceLow: number | null;
    referenceHigh: number | null;
    speciesRanges: LabTestSpeciesRange[];
}

export interface LabTestDefinition {
    id: string;
    name: string;
    category: string | null;
    isSystem: boolean;
    isActive: boolean;
    serviceProductId: string | null;
    parameters: LabTestParameter[];
}

export interface LabTestTemplateLine {
    name: string;
    unit: string | null;
    referenceLow: number | null;
    referenceHigh: number | null;
}

export interface LabTestTemplate {
    definitionId: string;
    testName: string;
    lines: LabTestTemplateLine[];
}

export interface LabTestDefinitionWrite {
    name: string;
    category: string | null;
    serviceProductId: string | null;
    parameters: { code: string | null; name: string; unit: string | null; referenceLow: number | null; referenceHigh: number | null; speciesRanges: LabTestSpeciesRange[] }[];
    isActive?: boolean;
}

export const LAB_TEST_PROBLEM_MESSAGES: ProblemMessages = {
    'LabTestDefinitions.SystemLocked': 'Hazır şablon değiştirilemez. Kopyalayıp kliniğinize göre düzenleyin.',
    'LabTestDefinitions.ServiceInvalid': 'Ücret için kliniğin aktif bir hizmetini seçin.',
    'LabTestDefinitions.NotFound': 'Lab testi bulunamadı ya da pasif.'
};

function normalize(dto: LabTestDefinition): LabTestDefinition {
    return {
        ...dto,
        category: dto.category ?? null,
        serviceProductId: dto.serviceProductId ?? null,
        parameters: (dto.parameters ?? []).map((p) => ({ ...p, unit: p.unit ?? null, referenceLow: p.referenceLow ?? null, referenceHigh: p.referenceHigh ?? null, speciesRanges: p.speciesRanges ?? [] }))
    };
}

/** Test seçicisi: aktif tanımlar kategoriye göre gruplu, kliniğin kendi tanımları hazır şablonlardan önce. */
export function labTestOptionGroups(list: LabTestDefinition[]): { label: string; items: { value: string; label: string }[] }[] {
    const groups = new Map<string, { value: string; label: string; system: boolean }[]>();

    for (const d of list.filter((x) => x.isActive)) {
        const key = d.category?.trim() || 'Diğer';
        const items = groups.get(key) ?? [];

        items.push({ value: d.id, label: d.isSystem ? `${d.name} (hazır şablon)` : d.name, system: d.isSystem });
        groups.set(key, items);
    }

    return [...groups.entries()]
        .sort(([a], [b]) => a.localeCompare(b, 'tr-TR'))
        .map(([label, items]) => ({
            label,
            items: items.sort((a, b) => Number(a.system) - Number(b.system) || a.label.localeCompare(b.label, 'tr-TR')).map(({ value, label: l }) => ({ value, label: l }))
        }));
}

@Injectable({ providedIn: 'root' })
export class LabTestCatalogService {
    private readonly api = inject(ApiClient);

    list(includeInactive = false): Observable<LabTestDefinition[]> {
        const params = new HttpParams().set('includeInactive', includeInactive);

        return this.api
            .get<LabTestDefinition[]>(ApiEndpoints.labTestDefinitions.list(), params)
            .pipe(map((list) => (list ?? []).map(normalize)), toUserError('Lab testleri yüklenemedi.', LAB_TEST_PROBLEM_MESSAGES));
    }

    /** Sonuç satırı şablonu; `petId` verilirse hastanın türüne özgü aralık. */
    template(definitionId: string, petId: string | null): Observable<LabTestTemplate> {
        const params = petId ? new HttpParams().set('petId', petId) : undefined;

        return this.api
            .get<LabTestTemplate>(ApiEndpoints.labTestDefinitions.template(definitionId), params)
            .pipe(toUserError('Test şablonu yüklenemedi.', LAB_TEST_PROBLEM_MESSAGES));
    }

    create(value: LabTestDefinitionWrite): Observable<LabTestDefinition> {
        return this.api.post<LabTestDefinition>(ApiEndpoints.labTestDefinitions.list(), value).pipe(map(normalize), toUserError('Lab testi eklenemedi.', LAB_TEST_PROBLEM_MESSAGES));
    }

    update(id: string, value: LabTestDefinitionWrite): Observable<LabTestDefinition> {
        return this.api
            .put<LabTestDefinition>(ApiEndpoints.labTestDefinitions.byId(id), { ...value, isActive: value.isActive ?? true })
            .pipe(map(normalize), toUserError('Lab testi kaydedilemedi.', LAB_TEST_PROBLEM_MESSAGES));
    }

    copy(id: string): Observable<LabTestDefinition> {
        return this.api.post<LabTestDefinition>(ApiEndpoints.labTestDefinitions.copy(id), {}).pipe(map(normalize), toUserError('Şablon kopyalanamadı.', LAB_TEST_PROBLEM_MESSAGES));
    }
}
