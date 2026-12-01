import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import { mapPagedStockCountsToVm, mapStockCountDtoToVm } from '@/app/features/inventory/data/stock-count.mapper';
import type {
    AddFoundBatchRequest,
    StartStockCountRequest,
    StockCountDto,
    StockCountPagedDto,
    StockCountsPagedVm,
    StockCountStatusApi,
    StockCountVm
} from '@/app/features/inventory/models/stock-count.model';
import { toUserError, type ProblemMessages } from '@/app/shared/utils/api-error.utils';

/** `STOCK_COUNT_API_CONTRACT.md` §3. */
export const STOCK_COUNT_PROBLEM_MESSAGES: ProblemMessages = {
    'StockCounts.DraftExists': 'Bu klinikte süren bir sayım var. Önce onu tamamlayın ya da iptal edin.',
    'StockCounts.NotDraft': 'Sayım tamamlanmış ya da iptal edilmiş; değiştirilemez. Sayfayı yenileyin.',
    'StockCounts.ConcurrencyConflict': 'Sayım başka bir kullanıcı tarafından değiştirildi. Sayfayı yenileyip girdiğiniz miktarları kontrol edin.',
    'StockCounts.NotFound': 'Sayım bulunamadı.',
    'StockBatches.LotAndExpiryRequired': 'Aşı ve kontrollü ürünlerde seri/lot no ile son kullanma tarihi zorunludur.'
};

@Injectable({ providedIn: 'root' })
export class StockCountService {
    private readonly api = inject(ApiClient);
    private readonly auth = inject(AuthService);

    list(query: { page: number; pageSize: number; status?: StockCountStatusApi | null }): Observable<StockCountsPagedVm> {
        let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
        const clinicId = this.auth.getClinicId()?.trim();

        if (clinicId) {
            params = params.set('clinicId', clinicId);
        }

        if (query.status) {
            params = params.set('status', query.status);
        }

        return this.api
            .get<StockCountPagedDto>(ApiEndpoints.stockCounts.list(), params)
            .pipe(map(mapPagedStockCountsToVm), toUserError('Sayımlar yüklenemedi.', STOCK_COUNT_PROBLEM_MESSAGES));
    }

    get(id: string): Observable<StockCountVm> {
        return this.api.get<StockCountDto>(ApiEndpoints.stockCounts.byId(id)).pipe(map(mapStockCountDtoToVm), toUserError('Sayım yüklenemedi.', STOCK_COUNT_PROBLEM_MESSAGES));
    }

    start(req: StartStockCountRequest): Observable<StockCountVm> {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId) {
            return throwError(() => new Error('Önce çalıştığınız kliniği seçin.'));
        }

        return this.api
            .post<StockCountDto>(ApiEndpoints.stockCounts.list(), {
                clinicId,
                productIds: req.productIds?.length ? req.productIds : null,
                productCategoryId: req.productCategoryId || null,
                onlyCountRequired: req.onlyCountRequired,
                note: req.note?.trim() || null
            })
            .pipe(map(mapStockCountDtoToVm), toUserError('Sayım başlatılamadı.', STOCK_COUNT_PROBLEM_MESSAGES));
    }

    /** Kısmi kayıt; `null` satırı sayılmamışa döndürür. */
    record(id: string, rowVersion: string, lines: { lineId: string; countedQuantity: number | null }[]): Observable<StockCountVm> {
        return this.api
            .put<StockCountDto>(ApiEndpoints.stockCounts.lines(id), { rowVersion, lines })
            .pipe(map(mapStockCountDtoToVm), toUserError('Sayılan miktarlar kaydedilemedi.', STOCK_COUNT_PROBLEM_MESSAGES));
    }

    addFoundBatch(id: string, rowVersion: string, req: AddFoundBatchRequest): Observable<StockCountVm> {
        return this.api
            .post<StockCountDto>(ApiEndpoints.stockCounts.foundBatches(id), { ...req, lotNumber: req.lotNumber.trim(), rowVersion })
            .pipe(map(mapStockCountDtoToVm), toUserError('Bulunan parti eklenemedi.', STOCK_COUNT_PROBLEM_MESSAGES));
    }

    removeFoundBatch(id: string, lineId: string, rowVersion: string): Observable<StockCountVm> {
        return this.api
            .delete<StockCountDto>(`${ApiEndpoints.stockCounts.foundBatch(id, lineId)}?rowVersion=${encodeURIComponent(rowVersion)}`)
            .pipe(map(mapStockCountDtoToVm), toUserError('Satır kaldırılamadı.', STOCK_COUNT_PROBLEM_MESSAGES));
    }

    /** Farklar tek işlemde düzeltme hareketi olarak yazılır; `requestId` ekran başına bir kez üretilir. */
    complete(id: string, rowVersion: string, requestId: string): Observable<StockCountVm> {
        return this.api
            .post<StockCountDto>(ApiEndpoints.stockCounts.complete(id), { rowVersion, requestId })
            .pipe(map(mapStockCountDtoToVm), toUserError('Sayım tamamlanamadı.', STOCK_COUNT_PROBLEM_MESSAGES));
    }

    cancel(id: string, rowVersion: string, reason: string): Observable<StockCountVm> {
        return this.api
            .post<StockCountDto>(ApiEndpoints.stockCounts.cancel(id), { rowVersion, reason: reason.trim() })
            .pipe(map(mapStockCountDtoToVm), toUserError('Sayım iptal edilemedi.', STOCK_COUNT_PROBLEM_MESSAGES));
    }
}
