import type { ChargeLineKind } from '@/app/entities/charge/utils/charge-tax.utils';

export interface ChargeVm {
    id: string;
    clientId: string;
    clientName: string;
    petId: string | null;
    petName: string | null;
    visitId: string | null;
    examinationId: string | null;
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
    /** Bilinmiyorsa `null`. */
    allocatedAmount: number | null;
    outstandingAmount: number | null;
    currency: string;
    createdAtUtc: string;
    lineKind: ChargeLineKind;
    /** `null` = klinik varsayılanı. */
    vatRate: number | null;
    /** Eski programdan aktarılan devir ücreti: ciroya, gün sonuna ve kasaya girmez; bakiyeye girer (ADR-048 T3). */
    isImported?: boolean;
    /** Bağlı geçerli e-belge; `null` = belgesiz. */
    eDocumentId: string | null;
    /** Ödeme vadesi `yyyy-MM-dd` (M7); `null` = vadesiz. */
    dueDate: string | null;
}

export interface ChargesPagedVm {
    items: ChargeVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** GET /charges sorgusu. Sözleşmede tarih/durum filtresi yoktur. */
export interface ChargesListQuery {
    page?: number;
    pageSize?: number;
    clinicId?: string;
    clientId?: string;
    petId?: string;
    visitId?: string;
    examinationId?: string;
}

export interface CreateChargeRequest {
    clientId: string;
    petId?: string | null;
    visitId?: string | null;
    examinationId?: string | null;
    description: string;
    quantity: number;
    unitPrice: number;
    /** Form başına bir kez üretilen anahtar; aynı anahtarla tekrar istek ikinci ücret üretmez. */
    requestId: string;
    /** Verilmezse sunucu hizmet + klinik varsayılanı KDV yazar. */
    lineKind?: ChargeLineKind;
    vatRate?: number | null;
    /** Ödeme vadesi `yyyy-MM-dd` (M7); boş = vadesiz. */
    dueDate?: string | null;
}

/** Çok kalemli ücret (ADR-056 K2): ortak bağlam ve satırlar; tek istekte atomik. */
export interface CreateChargesRequest {
    clientId: string;
    petId?: string | null;
    visitId?: string | null;
    examinationId?: string | null;
    /** Form başına bir kez üretilir; satırların anahtarı sunucuda bundan türetilir. */
    requestId: string;
    lines: Pick<CreateChargeRequest, 'description' | 'quantity' | 'unitPrice' | 'lineKind' | 'vatRate'>[];
    /** Tüm satırlara yazılan ödeme vadesi `yyyy-MM-dd` (M7); boş = vadesiz. */
    dueDate?: string | null;
}

export interface CorrectChargeRequest {
    description: string;
    quantity: number;
    unitPrice: number;
    /** Zorunlu gerekçe (5–500 karakter, sunucuda audit'e yazılır). */
    reason: string;
    /** Verilirse satır türü ve KDV oranı birlikte yazılır; verilmezse dokunulmaz. */
    lineKind?: ChargeLineKind;
    vatRate?: number | null;
}

export interface ChargeCreateResultVm {
    /** `false`: aynı `requestId` ile daha önce kaydedilmiş ücret döndü. */
    created: boolean;
    charge: ChargeVm;
}
