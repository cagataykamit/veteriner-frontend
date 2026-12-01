import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, MonoTypeOperatorFunction, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { TenantAccountDetailDto, TenantAccountListItemDto, TenantAccountPage, TenantDeletionRequestDto } from '@/app/features/tenant-accounts/models/tenant-account.model';
import { messageFromHttpError } from '@/app/shared/utils/api-error.utils';

/** Sözleşme hata kodları (Veteriner `docs/TENANT_CLOSURE_AND_DELETION_API_CONTRACT.md` §4). */
export const TENANT_ACCOUNT_PROBLEM_MESSAGES: Record<string, string> = {
    'Tenants.NotFound': 'Klinik hesabı bulunamadı; silinmiş olabilir.',
    'Tenants.Protected': 'Platform hesabı kapatılamaz ve silinemez.',
    'Tenants.AlreadyClosed': 'Hesap zaten kapalı.',
    'Tenants.NotClosed': 'Hesap zaten açık.',
    'Tenants.ConfirmationMismatch': 'Yazdığınız ad hesabın adıyla aynı değil. Büyük-küçük harf ve Türkçe karakterler dahil birebir yazın.',
    'Tenants.DeletionBlocked': 'Kalıcı silme koşulları sağlanmıyor. Sayfadaki koşul listesine bakın.',
    'Tenants.DeletionRequestNotFound': 'Silme talebi bulunamadı.',
    'Tenants.DeletionRequestNotPending': 'Talep artık onay beklemiyor; sayfayı yenileyin.',
    'Tenants.DeletionRequestClosed': 'Talep zaten iptal edilmiş ya da tamamlanmış.',
    'Tenants.DeletionSecondApproverRequired': 'Talebi başka bir platform yöneticisi onaylamalı.',
    'Tenants.DeletionApprovalTooEarly': 'Tek yönetici kendi talebini 7 günlük bekleme dolunca onaylayabilir.'
};

function toTenantAccountError<T>(fallback: string): MonoTypeOperatorFunction<T> {
    return catchError((err: unknown) => {
        if (!(err instanceof HttpErrorResponse)) {
            return throwError(() => err);
        }

        return throwError(() => new Error(messageFromHttpError(err, fallback, TENANT_ACCOUNT_PROBLEM_MESSAGES)));
    });
}

/** Platform yöneticisi: klinik hesaplarını kapatma, yeniden açma ve kalıcı silme talebi (ADR-058). */
@Injectable({ providedIn: 'root' })
export class TenantAccountsService {
    private readonly api = inject(ApiClient);

    list(): Observable<TenantAccountPage<TenantAccountListItemDto>> {
        return this.api.get<TenantAccountPage<TenantAccountListItemDto>>(ApiEndpoints.adminTenants.list(), new HttpParams().set('pageSize', 200)).pipe(toTenantAccountError('Klinik hesapları yüklenemedi.'));
    }

    deleted(): Observable<TenantAccountPage<TenantDeletionRequestDto>> {
        return this.api.get<TenantAccountPage<TenantDeletionRequestDto>>(ApiEndpoints.adminTenants.deleted(), new HttpParams().set('pageSize', 200)).pipe(toTenantAccountError('Silinen hesaplar yüklenemedi.'));
    }

    detail(tenantId: string): Observable<TenantAccountDetailDto> {
        return this.api.get<TenantAccountDetailDto>(ApiEndpoints.adminTenants.byId(tenantId)).pipe(toTenantAccountError('Hesap yüklenemedi.'));
    }

    close(tenantId: string, confirmName: string, reason: string): Observable<TenantAccountDetailDto> {
        return this.api.post<TenantAccountDetailDto>(ApiEndpoints.adminTenants.close(tenantId), { confirmName, reason }).pipe(toTenantAccountError('Hesap kapatılamadı.'));
    }

    reopen(tenantId: string, reason: string): Observable<TenantAccountDetailDto> {
        return this.api.post<TenantAccountDetailDto>(ApiEndpoints.adminTenants.reopen(tenantId), { reason }).pipe(toTenantAccountError('Hesap açılamadı.'));
    }

    requestDeletion(tenantId: string, confirmName: string, reason: string): Observable<TenantAccountDetailDto> {
        return this.api.post<TenantAccountDetailDto>(ApiEndpoints.adminTenants.deletionRequests(tenantId), { confirmName, reason }).pipe(toTenantAccountError('Silme talebi açılamadı.'));
    }

    approveDeletion(tenantId: string, requestId: string, confirmName: string): Observable<TenantAccountDetailDto> {
        return this.api.post<TenantAccountDetailDto>(ApiEndpoints.adminTenants.approveDeletion(tenantId, requestId), { confirmName }).pipe(toTenantAccountError('Talep onaylanamadı.'));
    }

    cancelDeletion(tenantId: string, requestId: string, reason: string): Observable<TenantAccountDetailDto> {
        return this.api.post<TenantAccountDetailDto>(ApiEndpoints.adminTenants.cancelDeletion(tenantId, requestId), { reason }).pipe(toTenantAccountError('Talep iptal edilemedi.'));
    }
}
