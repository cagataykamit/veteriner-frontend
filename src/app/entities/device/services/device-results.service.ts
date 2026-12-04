import { HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import type { DeviceResultDetailDto, DeviceResultListItemDto, DeviceResultPagedDto, DeviceResultsQuery } from '@/app/entities/device/models/device.model';

/**
 * Cihaz sonuçları (`DEVICE_INTEGRATION_API_CONTRACT.md` §5): Eşleşmeyen sonuçlar kutusu ve hasta kartındaki liste.
 * Önizleme ve ham içerik kimlikli istekle blob olarak alınır; adres `<img src>`'ye yazılmaz.
 */
@Injectable({ providedIn: 'root' })
export class DeviceResultsService {
    private readonly api = inject(ApiClient);
    private readonly auth = inject(AuthService);

    list(query: DeviceResultsQuery): Observable<DeviceResultPagedDto> {
        let params = new HttpParams().set('page', String(query.page)).set('pageSize', String(query.pageSize));
        const clinicId = this.auth.getClinicId();

        if (clinicId) {
            params = params.set('clinicId', clinicId);
        }

        if (query.status) {
            params = params.set('status', String(query.status));
        }

        if (query.petId) {
            params = params.set('petId', query.petId);
        }

        return this.api.get<DeviceResultPagedDto>(ApiEndpoints.deviceResults.list(), params).pipe(map((r) => ({ ...r, items: r.items ?? [] })));
    }

    getById(id: string): Observable<DeviceResultDetailDto> {
        return this.api.get<DeviceResultDetailDto>(ApiEndpoints.deviceResults.byId(id));
    }

    preview(id: string): Observable<Blob> {
        return this.api.getBlob(ApiEndpoints.deviceResults.preview(id)).pipe(map((r) => r.body ?? new Blob()));
    }

    raw(id: string): Observable<HttpResponse<Blob>> {
        return this.api.getBlob(ApiEndpoints.deviceResults.raw(id));
    }

    /** Lab → yeni lab sonucu; görüntü → çalışmanın görüntüleme kaydı (yoksa yenisi). `rowVersion` başka biri önce davrandıysa 409 verdirir. */
    link(id: string, petId: string, rowVersion?: string): Observable<DeviceResultListItemDto> {
        return this.api.post<DeviceResultListItemDto>(ApiEndpoints.deviceResults.link(id), { petId, rowVersion: rowVersion ?? null });
    }

    dismiss(id: string, note: string | null, rowVersion?: string): Observable<DeviceResultListItemDto> {
        return this.api.post<DeviceResultListItemDto>(ApiEndpoints.deviceResults.dismiss(id), { note: note?.trim() || null, rowVersion: rowVersion ?? null });
    }
}
