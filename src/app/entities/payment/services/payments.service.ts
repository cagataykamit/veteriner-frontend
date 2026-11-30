import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { AuthService } from '@/app/core/auth/auth.service';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import {
    mapCreatePaymentToApiBody,
    mapPaymentAllocationDtoToVm,
    mapUpdatePaymentToApiBody,
    mapPaymentDetailDtoToEditVm,
    mapPaymentDetailDtoToVm,
    mapPagedPaymentsToVm,
    paymentsQueryToHttpParams
} from '@/app/entities/payment/data/payment.mapper';
import type { PaymentAllocationItemDto, PaymentDetailDto, PaymentListItemDtoPagedResult } from '@/app/entities/payment/models/payment-api.model';
import type { CreatePaymentRequest, OverpaymentPreview, PaymentAllocationInput, UpdatePaymentRequest } from '@/app/entities/payment/models/payment-create.model';
import type { PaymentsListQuery } from '@/app/entities/payment/models/payment-query.model';
import type { PaymentAllocationVm, PaymentDetailVm, PaymentEditVm, PaymentListItemVm } from '@/app/entities/payment/models/payment-vm.model';
import { messageFromHttpError, toUserError } from '@/app/shared/utils/api-error.utils';

export interface PaymentsPagedVm {
    items: PaymentListItemVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

@Injectable({ providedIn: 'root' })
export class PaymentsService {
    private readonly api = inject(ApiClient);
    private readonly auth = inject(AuthService);

    getPayments(query: PaymentsListQuery): Observable<PaymentsPagedVm> {
        const clinicFromAuth = this.auth.getClinicId()?.trim() ?? '';
        const merged: PaymentsListQuery = {
            ...query,
            clinicId: query.clinicId?.trim() ? query.clinicId.trim() : clinicFromAuth || undefined
        };
        const params = paymentsQueryToHttpParams(merged);

        return this.api.get<PaymentListItemDtoPagedResult>(ApiEndpoints.payments.list(), params).pipe(
            map((res) => mapPagedPaymentsToVm(res)),
            catchError((err: HttpErrorResponse) =>
                throwError(() => new Error(messageFromHttpError(err, 'Ödeme listesi yüklenemedi.')))
            )
        );
    }

    getPaymentById(id: string): Observable<PaymentDetailVm> {
        return this.api.get<PaymentDetailDto>(ApiEndpoints.payments.byId(id)).pipe(
            map((dto) => mapPaymentDetailDtoToVm(dto)),
            catchError((err: HttpErrorResponse) =>
                throwError(() => new Error(messageFromHttpError(err, 'Ödeme bulunamadı veya yüklenemedi.')))
            )
        );
    }

    /** Ödemenin kapattığı ücretler (hangi ücrete ne kadar sayıldı). */
    getPaymentAllocations(id: string): Observable<PaymentAllocationVm[]> {
        return this.api.get<PaymentAllocationItemDto[]>(ApiEndpoints.payments.allocations(id)).pipe(
            map((rows) => (rows ?? []).map(mapPaymentAllocationDtoToVm)),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(messageFromHttpError(err, 'Kapatılan ücretler yüklenemedi.'))))
        );
    }

    getPaymentForEditById(id: string): Observable<PaymentEditVm> {
        return this.api.get<PaymentDetailDto>(ApiEndpoints.payments.byId(id)).pipe(
            map((dto) => mapPaymentDetailDtoToEditVm(dto)),
            catchError((err: HttpErrorResponse) =>
                throwError(() => new Error(messageFromHttpError(err, 'Ödeme düzenleme bilgileri yüklenemedi.')))
            )
        );
    }

    /** Kaydetmeden önce fazla tutarın dağılımı; ödeme kaydıyla aynı kural (backend `OverpaymentDistribution`). */
    previewOverpayment(body: { clinicId: string; clientId: string; allocations: PaymentAllocationInput[]; creditAmount: number }): Observable<OverpaymentPreview> {
        return this.api.post<OverpaymentPreview>(ApiEndpoints.payments.overpaymentPreview(), body);
    }

    createPayment(payload: CreatePaymentRequest): Observable<{ id: string }> {
        let body: unknown;

        try {
            body = mapCreatePaymentToApiBody(payload);
        } catch (e: unknown) {
            if (e instanceof Error && e.message === 'PAYMENT_WRITE_METHOD_UNSUPPORTED') {
                return throwError(() => new Error('Ödeme yöntemi desteklenmiyor. Lütfen geçerli bir yöntem seçin.'));
            }

            if (e instanceof Error && e.message === 'PAYMENT_WRITE_PAID_AT_REQUIRED') {
                return throwError(() => new Error('Ödeme tarihi / saati zorunludur.'));
            }

            if (e instanceof Error && e.message === 'PAYMENT_WRITE_CLINIC_ID_REQUIRED') {
                return throwError(() => new Error('Aktif klinik kimliği eksik. Lütfen yeniden giriş yapın.'));
            }

            return throwError(() => (e instanceof Error ? e : new Error('Ödeme oluşturulamadı.')));
        }

        return this.api.post<unknown>(ApiEndpoints.payments.list(), body).pipe(
            map((raw) => {
                const id = extractCreatedPaymentIdFromPostResponse(raw);

                if (!id) {
                    throw new Error('PAYMENT_CREATE_NO_ID_IN_RESPONSE');
                }

                return { id };
            }),
            catchError((err: unknown) => {
                if (err instanceof HttpErrorResponse) {
                    // Create formunda alan bazlı parse için ham HttpErrorResponse korunur.
                    return throwError(() => err);
                }

                if (err instanceof Error && err.message === 'PAYMENT_CREATE_NO_ID_IN_RESPONSE') {
                    return throwError(
                        () =>
                            new Error('Sunucu yanıtında ödeme kimliği okunamadı. Kayıt oluşmuş olabilir; ödeme listesini kontrol edin.')
                    );
                }

                return throwError(() => (err instanceof Error ? err : new Error('Ödeme oluşturulamadı.')));
            })
        );
    }

    updatePayment(id: string, payload: UpdatePaymentRequest): Observable<void> {
        let body: unknown;

        try {
            body = mapUpdatePaymentToApiBody(payload);
        } catch (e: unknown) {
            if (e instanceof Error && e.message === 'PAYMENT_WRITE_METHOD_UNSUPPORTED') {
                return throwError(() => new Error('Ödeme yöntemi desteklenmiyor. Lütfen geçerli bir yöntem seçin.'));
            }

            if (e instanceof Error && e.message === 'PAYMENT_WRITE_PAID_AT_REQUIRED') {
                return throwError(() => new Error('Ödeme tarihi / saati zorunludur.'));
            }

            if (e instanceof Error && e.message === 'PAYMENT_WRITE_CLINIC_ID_REQUIRED') {
                return throwError(() => new Error('Aktif klinik kimliği eksik. Lütfen yeniden giriş yapın.'));
            }

            return throwError(() => (e instanceof Error ? e : new Error('Ödeme güncellenemedi.')));
        }

        return this.api.put<unknown>(ApiEndpoints.payments.byId(id), body).pipe(
            map(() => void 0),
            catchError((err: unknown) => {
                if (err instanceof HttpErrorResponse) {
                    return throwError(() => err);
                }

                return throwError(() =>
                    err instanceof Error ? err : new Error('Ödeme güncellenemedi.')
                );
            })
        );
    }

    /** `Payments.Correct`; "hiç alınmamış sayılır": tahsisler geri alınır, ücretlerin açık tutarı artar. 204. */
    voidPayment(id: string, reason: string): Observable<void> {
        return this.api
            .post<void>(ApiEndpoints.payments.void(id), { reason: reason.trim() })
            .pipe(map(() => void 0), toUserError('Ödeme iptal edilemedi.'));
    }
}

function extractCreatedPaymentIdFromPostResponse(body: unknown): string | null {
    if (body == null) {
        return null;
    }

    if (typeof body === 'string') {
        return body.trim() || null;
    }

    if (typeof body !== 'object') {
        return null;
    }

    const o = body as Record<string, unknown>;
    const idKeys = ['id', 'Id', 'paymentId', 'PaymentId'];

    for (const k of idKeys) {
        const v = o[k];

        if (typeof v === 'string' && v.trim()) {
            return v.trim();
        }

        if (typeof v === 'number' && !Number.isNaN(v)) {
            return String(v);
        }
    }

    const wrappers = ['data', 'Data', 'value', 'Value', 'result', 'Result', 'payment', 'Payment'];

    for (const w of wrappers) {
        const inner = o[w];

        if (inner && typeof inner === 'object') {
            const n = inner as Record<string, unknown>;

            for (const k of idKeys) {
                const v = n[k];

                if (typeof v === 'string' && v.trim()) {
                    return v.trim();
                }

                if (typeof v === 'number' && !Number.isNaN(v)) {
                    return String(v);
                }
            }
        }
    }

    return null;
}
