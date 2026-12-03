import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PortalApiClient } from '@portal/app/core/api/portal-api.client';
import { PORTAL_ENDPOINTS } from '@portal/app/core/api/portal-endpoints';

/** Sonuç türü (sözleşme §15.4); rotada küçük harfle (`lab` / `imaging`) geçer. */
export type PortalResultKind = 'Lab' | 'Imaging';
export type PortalResultRouteKind = 'lab' | 'imaging';
export type PortalImagingModality = 'XRay' | 'Ultrasound' | 'CT' | 'MRI' | 'Endoscopy' | 'ClinicalPhoto' | 'Other';
/** Değerin sonuçla gelen referans aralığına göre konumu; sunucuda hesaplanır, tanı değildir. */
export type PortalLabValueFlag = 'Low' | 'Normal' | 'High';

/** `GET …/pets/{petId}/results` öğesi: hekimin paylaştığı sonuç, en yeni önce. */
export interface PortalResultListItem {
    readonly resultId: string;
    readonly kind: PortalResultKind;
    readonly dateUtc: string;
    readonly title: string;
    readonly modality: PortalImagingModality | null;
    readonly outOfRangeCount: number;
    readonly fileCount: number;
    readonly hasOwnerNote: boolean;
    readonly sharedAtUtc: string | null;
}

/** Sonucun dosyası; içerik Bearer ile blob olarak alınır (adres paylaşılmaz). */
export interface PortalResultFile {
    readonly fileId: string;
    readonly fileName: string;
    readonly contentType: string;
    /** `Image` | `Pdf`. */
    readonly kind: string;
    readonly sizeBytes: number;
}

export interface PortalLabValue {
    readonly parameterName: string;
    readonly value: number;
    readonly unit: string | null;
    readonly referenceLow: number | null;
    readonly referenceHigh: number | null;
    readonly flag: PortalLabValueFlag | null;
}

/** `GET …/results/lab/{resultId}`: hekim yorumu ve iç not dönmez. */
export interface PortalLabResult {
    readonly resultId: string;
    readonly testName: string;
    readonly resultDateUtc: string;
    readonly clinicName: string;
    readonly resultText: string | null;
    readonly ownerNote: string | null;
    readonly sharedAtUtc: string | null;
    readonly lines: readonly PortalLabValue[];
    readonly files: readonly PortalResultFile[];
}

/** `GET …/results/imaging/{resultId}`: açıklama ve klinik not dönmez. */
export interface PortalImagingResult {
    readonly resultId: string;
    readonly modality: PortalImagingModality;
    readonly title: string;
    readonly performedAtUtc: string;
    readonly clinicName: string;
    readonly ownerNote: string | null;
    readonly sharedAtUtc: string | null;
    readonly files: readonly PortalResultFile[];
}

export function routeKindOf(kind: PortalResultKind): PortalResultRouteKind {
    return kind === 'Lab' ? 'lab' : 'imaging';
}

/** Hekimin paylaştığı lab sonuçları ve görüntüleme kayıtları (ADR-031 AK-8 eki, PORTAL-012; sözleşme §15.4). */
@Injectable({ providedIn: 'root' })
export class PortalResultsApi {
    private readonly api = inject(PortalApiClient);

    results(linkId: string, petId: string): Observable<PortalResultListItem[]> {
        return this.api.get<PortalResultListItem[]>(PORTAL_ENDPOINTS.petResults(linkId, petId));
    }

    lab(linkId: string, petId: string, resultId: string): Observable<PortalLabResult> {
        return this.api.get<PortalLabResult>(PORTAL_ENDPOINTS.petLabResult(linkId, petId, resultId));
    }

    imaging(linkId: string, petId: string, resultId: string): Observable<PortalImagingResult> {
        return this.api.get<PortalImagingResult>(PORTAL_ENDPOINTS.petImagingResult(linkId, petId, resultId));
    }

    /** Dosya içeriği (Bearer ile blob); görüntüleme ve indirme istemcide aynı içerikten yapılır. */
    file(linkId: string, petId: string, kind: PortalResultRouteKind, resultId: string, fileId: string): Observable<Blob> {
        return this.api.getBlob(PORTAL_ENDPOINTS.petResultFile(linkId, petId, kind, resultId, fileId));
    }
}
