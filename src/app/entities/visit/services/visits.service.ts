import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import {
    mapCorrectVisitToApiBody,
    findVeterinarianUserId,
    mapCreateVisitToApiBody,
    mapOpenItemVisitsDtoToVm,
    mapPreparationToApiBody,
    mapRestoreVisitToApiBody,
    mapUrgencyToApiBody,
    mapTodayDtoToVm,
    mapVeterinarianDtoToVm,
    mapVisitCreateResultDtoToVm,
    mapVisitDtoToVm,
    todayQueryToHttpParams
} from '@/app/entities/visit/data/visit.mapper';
import type {
    OpenItemVisitsDto,
    TodayDto,
    VeterinarianDto,
    VisitCreateResultDto,
    VisitDto
} from '@/app/entities/visit/models/visit-api.model';
import type {
    CorrectVisitRequest,
    CreateVisitRequest,
    OpenItemVisitKind,
    OpenItemVisitsQuery,
    OpenItemVisitsVm,
    TodayQuery,
    TodayVm,
    VeterinarianVm,
    VisitCreateResultVm,
    VisitPreparationRequest,
    VisitVm
} from '@/app/entities/visit/models/visit-vm.model';
import { VISIT_PREPARATION_PROBLEM_MESSAGES } from '@/app/entities/visit/utils/visit-error.utils';
import { toUserError } from '@/app/shared/utils/api-error.utils';

@Injectable({ providedIn: 'root' })
export class VisitsService {
    private readonly api = inject(ApiClient);
    private readonly auth = inject(AuthService);

    /** Aktif klinik için İstanbul gününün kuyruğu (randevular + gelen hastalar). */
    getToday(query: TodayQuery = {}): Observable<TodayVm> {
        const params = todayQueryToHttpParams(this.auth.getClinicId()?.trim() || null, query);

        return this.api.get<TodayDto>(ApiEndpoints.visits.today(), params).pipe(
            map(mapTodayDtoToVm),
            toUserError('Bugün listesi yüklenemedi.')
        );
    }

    /** Aktif kliniğin "Ücret yok" ya da "Önceki günden açık geliş" ziyaretleri (Bugün özetiyle aynı kural). */
    /**
     * Açık iş listesi (`OPEN_ITEMS_API_CONTRACT.md` §10). Sayfalı; `Uncharged` için `fromDate`/`toDate` (yyyy-MM-dd, İstanbul) son 30 gün
     * penceresinin yerine geçer (yalnız `toDate` → başlangıç sınırsız). İkisi de boşsa Bugün sayacıyla aynı pencere.
     */
    getOpenItemVisits(kind: OpenItemVisitKind, options: OpenItemVisitsQuery = {}): Observable<OpenItemVisitsVm> {
        const clinicId = this.auth.getClinicId()?.trim();
        let params = new HttpParams();

        if (clinicId) {
            params = params.set('clinicId', clinicId);
        }

        if (options.fromDate) {
            params = params.set('fromDate', options.fromDate);
        }

        if (options.toDate) {
            params = params.set('toDate', options.toDate);
        }

        if (options.page) {
            params = params.set('page', String(options.page));
        }

        if (options.pageSize) {
            params = params.set('pageSize', String(options.pageSize));
        }

        return this.api.get<OpenItemVisitsDto>(ApiEndpoints.visits.openItems(kind === 'Uncharged' ? 'uncharged' : 'incomplete'), params).pipe(
            map(mapOpenItemVisitsDtoToVm),
            toUserError('Açık iş listesi yüklenemedi.')
        );
    }

    getVisitById(id: string): Observable<VisitVm> {
        return this.api.get<VisitDto>(ApiEndpoints.visits.byId(id)).pipe(
            map(mapVisitDtoToVm),
            toUserError('Geliş kaydı yüklenemedi.')
        );
    }

    getVeterinarians(clinicId: string): Observable<VeterinarianVm[]> {
        return this.api.get<VeterinarianDto[]>(ApiEndpoints.clinics.veterinarians(clinicId)).pipe(
            map((list) => list.map(mapVeterinarianDtoToVm)),
            toUserError('Hekim listesi yüklenemedi.')
        );
    }

    /**
     * Giriş yapan kullanıcı aktif klinikte hekimse kimliği, değilse `null`. Kural backend ile aynıdır
     * (kliniğe atanmış aktif `Veteriner`): hekim listesinde bulunup bulunmamaya bakılır. Liste alınamazsa `null`
     * (süzgeç gizlenir, tüm liste gösterilir).
     */
    getCurrentVeterinarianUserId(): Observable<string | null> {
        const userId = this.auth.getUserId()?.trim().toLowerCase();
        const clinicId = this.auth.getClinicId()?.trim();

        if (!userId || !clinicId) {
            return of(null);
        }

        return this.getVeterinarians(clinicId).pipe(
            map((vets) => findVeterinarianUserId(vets, userId)),
            catchError(() => of(null))
        );
    }

    /**
     * `201` yeni kayıt, `200` mevcut açık Visit (`created: false`); ikisi de başarıdır.
     * Aynı hasta/randevu için tekrar istek ikinci Visit üretmez.
     */
    createVisit(request: CreateVisitRequest): Observable<VisitCreateResultVm> {
        return this.api.post<VisitCreateResultDto>(ApiEndpoints.visits.create(), mapCreateVisitToApiBody(request)).pipe(
            map(mapVisitCreateResultDtoToVm),
            toUserError('Geliş kaydı oluşturulamadı.', VISIT_PREPARATION_PROBLEM_MESSAGES)
        );
    }

    /** `Visits.Update`; geliş nedeni ve hazırlanan şablonun tam yazımı (boş alan temizler). Şablon uygulanmaz. */
    setPreparation(id: string, request: VisitPreparationRequest): Observable<VisitVm> {
        return this.api.put<VisitDto>(ApiEndpoints.visits.preparation(id), mapPreparationToApiBody(request)).pipe(
            map(mapVisitDtoToVm),
            toUserError('Hazırlık kaydedilemedi.', VISIT_PREPARATION_PROBLEM_MESSAGES)
        );
    }

    /** `Waiting → InProgress`; zaten hedef durumdaysa sunucu `200` ve mevcut kaydı döner. */
    startVisit(id: string): Observable<VisitVm> {
        return this.api.post<VisitDto>(ApiEndpoints.visits.start(id), {}).pipe(
            map(mapVisitDtoToVm),
            toUserError('Bakım başlatılamadı.')
        );
    }

    /**
     * `InProgress → Completed`; ödeme eksikliği geçişi engellemez. `withoutCharge`: muayene ve ücret yokken bilinçli ücretsiz kapatma
     * (Açık işler "Ücret yok"a girmez; OPEN_ITEMS madde 1a).
     */
    completeVisit(id: string, options: { withoutCharge?: boolean } = {}): Observable<VisitVm> {
        return this.api.post<VisitDto>(ApiEndpoints.visits.complete(id), options.withoutCharge ? { withoutCharge: true } : {}).pipe(
            map(mapVisitDtoToVm),
            toUserError('Bakım tamamlanamadı.')
        );
    }

    /** `Visits.Correct`; gerekçe zorunlu, sunucuda audit'e yazılır. */
    correctVisit(id: string, request: CorrectVisitRequest): Observable<VisitVm> {
        return this.api.post<VisitDto>(ApiEndpoints.visits.corrections(id), mapCorrectVisitToApiBody(request)).pipe(
            map(mapVisitDtoToVm),
            toUserError('Düzeltme kaydedilemedi.')
        );
    }

    /** `Visits.Update`; idempotent. Tamamlanmış kayıtta değişim `Visits.NotOpen` (409). */
    setUrgency(id: string, isUrgent: boolean): Observable<VisitVm> {
        return this.api.put<VisitDto>(ApiEndpoints.visits.urgency(id), mapUrgencyToApiBody(isUrgent)).pipe(
            map(mapVisitDtoToVm),
            toUserError('Acil işareti güncellenemedi.')
        );
    }

    /** `Visits.Correct`; yanlış geliş işaretini kaldırır, gerekçe zorunlu. Çakışmada 409 döner. */
    restoreVisit(id: string, reason: string): Observable<VisitVm> {
        return this.api.post<VisitDto>(ApiEndpoints.visits.restore(id), mapRestoreVisitToApiBody(reason)).pipe(
            map(mapVisitDtoToVm),
            toUserError('Geri alma kaydedilemedi.')
        );
    }
}
