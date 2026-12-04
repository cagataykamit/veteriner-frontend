import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import { toDeviceBridgeVm } from '@/app/entities/device/data/device-bridge.mapper';
import type { DeviceBridgeKeyDto, DeviceBridgeListDto, DeviceBridgeVm } from '@/app/entities/device/models/device.model';

export interface DeviceBridgeListVm extends Omit<DeviceBridgeListDto, 'items'> {
    readonly items: readonly DeviceBridgeVm[];
}

export interface DeviceBridgeKeyVm {
    readonly bridge: DeviceBridgeVm;
    readonly plainTextKey: string;
}

/** Klinik köprüleri (ADR-059, `DEVICE_INTEGRATION_API_CONTRACT.md` §3); klinik panelin seçili kliniğidir. */
@Injectable({ providedIn: 'root' })
export class DeviceBridgesService {
    private readonly api = inject(ApiClient);
    private readonly auth = inject(AuthService);

    list(): Observable<DeviceBridgeListVm> {
        const clinicId = this.auth.getClinicId();
        const params = clinicId ? new HttpParams().set('clinicId', clinicId) : undefined;

        return this.api.get<DeviceBridgeListDto>(ApiEndpoints.deviceBridges.list(), params).pipe(map((d) => ({ ...d, items: (d.items ?? []).map(toDeviceBridgeVm) })));
    }

    /** Dönen `plainTextKey` saklanmaz; çağıran yalnız ekranda bir kez gösterir. */
    create(name: string): Observable<DeviceBridgeKeyVm> {
        return this.api.post<DeviceBridgeKeyDto>(ApiEndpoints.deviceBridges.list(), { clinicId: this.auth.getClinicId(), name }).pipe(map(toKeyVm));
    }

    /** Eski anahtar hemen geçersiz olur; köprü yeni anahtar girilene kadar kuyrukta biriktirir. */
    rotateKey(id: string): Observable<DeviceBridgeKeyVm> {
        return this.api.post<DeviceBridgeKeyDto>(ApiEndpoints.deviceBridges.rotateKey(id), null).pipe(map(toKeyVm));
    }

    revoke(id: string): Observable<void> {
        return this.api.post<void>(ApiEndpoints.deviceBridges.revoke(id), null);
    }
}

function toKeyVm(dto: DeviceBridgeKeyDto): DeviceBridgeKeyVm {
    return { bridge: toDeviceBridgeVm(dto.bridge), plainTextKey: dto.plainTextKey };
}
