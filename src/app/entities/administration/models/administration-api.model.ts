/**
 * Uygulama (administration) API DTO'ları — `docs/ADMINISTRATIONS_API_CONTRACT.md`.
 * Yalnızca mapper ve servis kullanır.
 */

export interface AdministrationDto {
    id: string;
    clinicId: string;
    petId: string;
    examinationId?: string | null;
    treatmentId?: string | null;
    productId: string;
    productName: string;
    productSku?: string | null;
    unit: string;
    quantity: number;
    administeredAtUtc: string;
    notes?: string | null;
    status: string;
    voidedAtUtc?: string | null;
    voidedByUserId?: string | null;
    voidReason?: string | null;
    /** `StockReturned` | `WrittenOff`; yalnız iptalde. */
    voidStockOutcome?: string | null;
    addedAfterFinalization?: boolean | null;
    lateEntryReason?: string | null;
    createdByUserId: string;
    createdAtUtc: string;
    requestId?: string | null;
    /** Düşülen parti; `null` = partisiz bakiye (`BATCH_STOCK_API_CONTRACT.md` §6). */
    batchId?: string | null;
    lotNumber?: string | null;
    expiryDate?: string | null;
    /** Uygulama bir aşı kaydıyla birlikte yazıldıysa o aşı kaydı (`ADMINISTRATIONS_API_CONTRACT.md` §9). */
    vaccinationId?: string | null;
    /** Uygulama yolu/bölgesi (RECORD-005); aşıya bağlı uygulamada `null` (aşı kaydında). */
    route?: string | null;
    site?: string | null;
    /** Ürünün güncel üreticisi. */
    productManufacturer?: string | null;
    /** Satır ücret durumu (RECORD-001, §12); yalnız `Charges.Read` ile dolu, aksi hâlde `null`. */
    billing?: AdministrationBillingDto | null;
    /** Fiyatlı tedavi paketine dahil uygulamada paketin ücret kalemi (EXAM-007); ücret paket kalemindedir. */
    packageChargeSuggestionId?: string | null;
}

export interface AdministrationBillingDto {
    /** `None` | `Pending` | `Charged` | `ChargeVoided` | `Waived` | `Cancelled` | `IncludedInPackage`. */
    status: string;
    suggestedUnitPrice?: number | null;
    suggestedAmount?: number | null;
    chargeId?: string | null;
    chargeAmount?: number | null;
    waiveReason?: string | null;
}

/** Yalnız oluşturma yanıtında; düşümden sonraki stok. */
export interface AdministrationStockDto {
    quantityOnHand: number;
    /** Süresi geçmemiş miktar; "kalan stok" bildirimi buna göre. */
    availableQuantity?: number;
    minimumStockLevel: number;
    isBelowMinimum: boolean;
    /** Onaylı stoktan fazla uygulamadan sonra sayım bekliyor (ADR-055 K6); `quantityOnHand` eksi olabilir. */
    countRequired?: boolean;
}

export interface AdministrationCreateResultDto {
    created: boolean;
    administration: AdministrationDto;
    stock: AdministrationStockDto;
}

export interface AdministrationPagedResultDto {
    items?: AdministrationDto[] | null;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

export interface AdministrationCreateRequestDto {
    clinicId: string;
    petId: string;
    examinationId?: string | null;
    treatmentId?: string | null;
    productId: string;
    quantity: number;
    administeredAtUtc?: string | null;
    notes?: string | null;
    lateEntryReason?: string | null;
    requestId?: string | null;
    /** Verilmezse sunucu FEFO ile seçer. */
    batchId?: string | null;
    route?: string | null;
    site?: string | null;
    /** Stoktan fazla uygulamayı onaylar (ADR-055 K6). */
    acceptStockShortage?: boolean;
}
