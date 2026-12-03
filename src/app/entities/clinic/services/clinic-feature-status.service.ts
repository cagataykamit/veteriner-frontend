import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { ClinicFeatureStatus } from '@/app/entities/clinic/models/clinic-feature-status.model';

/** Kliniğin özellik durumları tek çağrıda (Ayarlar kartları, aşı kaydı sonrası uyarı). */
@Injectable({ providedIn: 'root' })
export class ClinicFeatureStatusService {
    private readonly api = inject(ApiClient);

    get(clinicId: string): Observable<ClinicFeatureStatus> {
        return this.api.get<ClinicFeatureStatus>(ApiEndpoints.clinics.featureStatus(clinicId));
    }
}
