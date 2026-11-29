import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { toUserError, type ProblemMessages } from '@/app/shared/utils/api-error.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

/**
 * Muayene ücreti (ADR-055 K4, süreç denetimi 29; `CHARGE_SUGGESTION_API_CONTRACT.md` "Yeni kaynaklar"). Kural sunucudadır:
 * randevu nedeninin ücreti, yoksa kliniğin varsayılanı; ücret "ücret bekliyor" kalemi olarak doğar, resepsiyon çevirir.
 */
export type ExaminationFeeStatus = 'None' | 'Pending' | 'Converted' | 'Waived';

export interface ExaminationFeeOptionDto {
    productId: string;
    name: string;
    unitPrice?: number | null;
}

export interface ExaminationFeeStateDto {
    fee?: ExaminationFeeOptionDto | null;
    status: ExaminationFeeStatus;
    chargeSuggestionId?: string | null;
}

export interface ExaminationFeeOptionVm {
    productId: string;
    name: string;
    /** "Genel muayene · ₺500,00". */
    label: string;
}

export interface ExaminationFeeStateVm {
    fee: ExaminationFeeOptionVm | null;
    status: ExaminationFeeStatus;
    /** Çevrilmiş ya da ücretsiz sayılmış ücret değişmez. */
    locked: boolean;
    statusText: string;
}

export interface ClinicChargeSettingsVm {
    defaultExaminationFeeProductId: string | null;
    reasonFees: { appointmentReasonId: string; productId: string }[];
}

export const EXAMINATION_FEE_PROBLEM_MESSAGES: ProblemMessages = {
    'Examinations.FeeAlreadyDecided': 'Muayene ücreti ücrete çevrilmiş ya da ücretsiz sayılmış; artık değiştirilemez.',
    'Examinations.FeeServiceInvalid': 'Seçilen ücret aktif bir hizmet değil. Ürünler ekranında hizmeti kontrol edin.'
};

const STATUS_TEXT: Record<ExaminationFeeStatus, string> = {
    None: 'Ücret seçilmedi.',
    Pending: 'Ücret bekliyor; resepsiyon ücrete çevirir.',
    Converted: 'Ücrete çevrildi.',
    Waived: 'Ücretsiz sayıldı.'
};

export function mapExaminationFeeOption(dto: ExaminationFeeOptionDto | null | undefined): ExaminationFeeOptionVm | null {
    if (!dto?.productId) {
        return null;
    }

    const price = dto.unitPrice != null && dto.unitPrice > 0 ? ` · ${formatMoney(dto.unitPrice, 'TRY')}` : '';

    return { productId: dto.productId, name: dto.name, label: `${dto.name}${price}` };
}

export function mapExaminationFeeState(dto: ExaminationFeeStateDto): ExaminationFeeStateVm {
    return {
        fee: mapExaminationFeeOption(dto.fee),
        status: dto.status,
        locked: dto.status === 'Converted' || dto.status === 'Waived',
        statusText: STATUS_TEXT[dto.status] ?? STATUS_TEXT.None
    };
}

@Injectable({ providedIn: 'root' })
export class ExaminationFeeService {
    private readonly api = inject(ApiClient);

    /** Yeni muayenede önerilen ücret (randevu nedeni, yoksa varsayılan); kural yoksa `null`. */
    getDefault(context: { clinicId: string; appointmentId?: string | null; visitId?: string | null }): Observable<ExaminationFeeOptionVm | null> {
        let params = new HttpParams().set('clinicId', context.clinicId);

        if (context.appointmentId) {
            params = params.set('appointmentId', context.appointmentId);
        }

        if (context.visitId) {
            params = params.set('visitId', context.visitId);
        }

        return this.api
            .get<ExaminationFeeOptionDto | null>(ApiEndpoints.examinations.feeDefault(), params)
            .pipe(map(mapExaminationFeeOption), toUserError('Muayene ücreti önerisi yüklenemedi.'));
    }

    get(examinationId: string): Observable<ExaminationFeeStateVm> {
        return this.api
            .get<ExaminationFeeStateDto>(ApiEndpoints.examinations.fee(examinationId))
            .pipe(map(mapExaminationFeeState), toUserError('Muayene ücreti yüklenemedi.', EXAMINATION_FEE_PROBLEM_MESSAGES));
    }

    /** `null`: ücret yok (bekleyen ücret düşer). */
    set(examinationId: string, productId: string | null): Observable<ExaminationFeeStateVm> {
        return this.api
            .put<ExaminationFeeStateDto>(ApiEndpoints.examinations.fee(examinationId), { productId })
            .pipe(map(mapExaminationFeeState), toUserError('Muayene ücreti kaydedilemedi.', EXAMINATION_FEE_PROBLEM_MESSAGES));
    }

    getClinicSettings(clinicId: string): Observable<ClinicChargeSettingsVm> {
        return this.api.get<ClinicChargeSettingsVm | null>(ApiEndpoints.clinicChargeSettings(clinicId)).pipe(
            map((dto) => ({ defaultExaminationFeeProductId: dto?.defaultExaminationFeeProductId ?? null, reasonFees: dto?.reasonFees ?? [] })),
            toUserError('Muayene ücretleri yüklenemedi.', EXAMINATION_FEE_PROBLEM_MESSAGES)
        );
    }

    saveClinicSettings(clinicId: string, value: ClinicChargeSettingsVm): Observable<ClinicChargeSettingsVm> {
        return this.api.put<ClinicChargeSettingsVm>(ApiEndpoints.clinicChargeSettings(clinicId), value).pipe(
            map((dto) => ({ defaultExaminationFeeProductId: dto?.defaultExaminationFeeProductId ?? null, reasonFees: dto?.reasonFees ?? [] })),
            toUserError('Muayene ücretleri kaydedilemedi.', EXAMINATION_FEE_PROBLEM_MESSAGES)
        );
    }
}
