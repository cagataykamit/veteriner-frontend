import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { DeviceMatchCodeDto } from '@/app/entities/device/models/device.model';

/** Cihaz numarası (`DEVICE_INTEGRATION_API_CONTRACT.md` §6): hastanın kalıcı numarası ve lab isteminin numarası. Numara alma tekrar çağrıda aynısını döner. */
@Injectable({ providedIn: 'root' })
export class DeviceCodesService {
    private readonly api = inject(ApiClient);

    /** Numara yoksa `null`. */
    petCode(petId: string): Observable<DeviceMatchCodeDto | null> {
        return this.api.get<DeviceMatchCodeDto | null>(ApiEndpoints.pets.deviceCode(petId));
    }

    assignPetCode(petId: string): Observable<DeviceMatchCodeDto> {
        return this.api.post<DeviceMatchCodeDto>(ApiEndpoints.pets.deviceCode(petId), null);
    }

    /** Yalnız "İstendi" durumundaki istem; değilse 409 `DeviceMatchCodes.NotRequested`. */
    assignLabRequestCode(labResultId: string): Observable<DeviceMatchCodeDto> {
        return this.api.post<DeviceMatchCodeDto>(ApiEndpoints.labResults.deviceCode(labResultId), null);
    }
}
