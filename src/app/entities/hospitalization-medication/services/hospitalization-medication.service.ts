import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type {
    CreateMedicationOrderBody,
    MedicationChartDto,
    MedicationOrderDto,
    MedicationSlotDto,
    RecordMedicationDoseBody
} from '@/app/entities/hospitalization-medication/models/medication-chart.model';
import { MEDICATION_CHART_PROBLEM_MESSAGES } from '@/app/entities/hospitalization-medication/utils/medication-chart.utils';
import { toUserError } from '@/app/shared/utils/api-error.utils';

/** Yatış günlük uygulama çizelgesi (`HOSPITALIZATION_MODEL_API_CONTRACT.md` §12). Hatalar kullanıcı mesajına çevrilir. */
@Injectable({ providedIn: 'root' })
export class HospitalizationMedicationService {
    private readonly api = inject(ApiClient);

    getChart(hospitalizationId: string, date: string): Observable<MedicationChartDto> {
        return this.api
            .get<MedicationChartDto>(ApiEndpoints.hospitalizations.medicationChart(hospitalizationId), new HttpParams().set('date', date))
            .pipe(toUserError('Uygulama çizelgesi yüklenemedi.', MEDICATION_CHART_PROBLEM_MESSAGES));
    }

    createOrder(hospitalizationId: string, body: CreateMedicationOrderBody): Observable<MedicationOrderDto> {
        return this.api
            .post<MedicationOrderDto>(ApiEndpoints.hospitalizations.medicationOrders(hospitalizationId), body)
            .pipe(toUserError('Talimat kaydedilemedi.', MEDICATION_CHART_PROBLEM_MESSAGES));
    }

    stopOrder(hospitalizationId: string, orderId: string, reason: string): Observable<void> {
        return this.api
            .post<void>(ApiEndpoints.hospitalizations.stopMedicationOrder(hospitalizationId, orderId), { reason })
            .pipe(toUserError('Talimat durdurulamadı.', MEDICATION_CHART_PROBLEM_MESSAGES));
    }

    recordDose(hospitalizationId: string, orderId: string, body: RecordMedicationDoseBody): Observable<MedicationSlotDto> {
        return this.api
            .post<MedicationSlotDto>(ApiEndpoints.hospitalizations.medicationDoses(hospitalizationId, orderId), body)
            .pipe(toUserError('Doz kaydedilemedi.', MEDICATION_CHART_PROBLEM_MESSAGES));
    }

    voidDose(hospitalizationId: string, doseId: string, reason: string): Observable<void> {
        return this.api
            .post<void>(ApiEndpoints.hospitalizations.voidMedicationDose(hospitalizationId, doseId), { reason })
            .pipe(toUserError('Kayıt geri alınamadı.', MEDICATION_CHART_PROBLEM_MESSAGES));
    }
}
