/**
 * Stok sayım oturumu (ADR-055 K7, süreç denetimi 45) — `docs/STOCK_COUNT_API_CONTRACT.md`.
 * Sayılan miktar girilir; tamamlamada fark o anki bakiyeye düzeltme hareketiyle tek işlemde yazılır.
 */

export type StockCountStatusApi = 'Draft' | 'Completed' | 'Cancelled';

export interface StockCountSummaryDto {
    id: string;
    clinicId: string;
    status: StockCountStatusApi;
    note?: string | null;
    lineCount: number;
    countedLineCount: number;
    differenceLineCount: number;
    createdAtUtc: string;
    createdByName?: string | null;
    completedAtUtc?: string | null;
    completedByName?: string | null;
    cancelledAtUtc?: string | null;
    cancelReason?: string | null;
}

export interface StockCountLineDto {
    id: string;
    productId: string;
    productName: string;
    productSku?: string | null;
    unit: string;
    requiresLotAndExpiry: boolean;
    batchId?: string | null;
    lotNumber?: string | null;
    expiryDate?: string | null;
    isUnbatched: boolean;
    isFoundBatch: boolean;
    expectedQuantity: number;
    countedQuantity?: number | null;
    difference?: number | null;
    appliedMovementId?: string | null;
    countRequired: boolean;
}

export interface StockCountDto {
    summary: StockCountSummaryDto;
    rowVersion: string;
    lines: StockCountLineDto[];
}

export interface StockCountPagedDto {
    items?: StockCountSummaryDto[] | null;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

export interface StartStockCountRequest {
    productIds?: string[];
    productCategoryId?: string | null;
    onlyCountRequired: boolean;
    note?: string | null;
}

export interface AddFoundBatchRequest {
    productId: string;
    lotNumber: string;
    /** `yyyy-MM-dd`; aşı/kontrollü üründe zorunlu. */
    expiryDate?: string | null;
    countedQuantity: number;
}

export interface StockCountSummaryVm {
    id: string;
    status: StockCountStatusApi;
    statusLabel: string;
    statusSeverity: 'info' | 'success' | 'secondary';
    note: string;
    progressText: string;
    differenceText: string;
    createdText: string;
    closedText: string;
}

export interface StockCountLineVm {
    id: string;
    productId: string;
    productName: string;
    productSku: string;
    unit: string;
    requiresLotAndExpiry: boolean;
    /** "Parti LOT-1 · SKT 01.01.2027", "Partisiz bakiye", "Bulunan parti LOT-9". */
    batchText: string;
    isUnbatched: boolean;
    isFoundBatch: boolean;
    expectedQuantity: number;
    expectedText: string;
    countedQuantity: number | null;
    countRequired: boolean;
}

export interface StockCountVm {
    summary: StockCountSummaryVm;
    rowVersion: string;
    isDraft: boolean;
    lines: StockCountLineVm[];
    /** Sayımdaki ürünler (bulunan parti eklerken seçenek). */
    products: { value: string; label: string; requiresLotAndExpiry: boolean }[];
}

export interface StockCountsPagedVm {
    items: StockCountSummaryVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}
