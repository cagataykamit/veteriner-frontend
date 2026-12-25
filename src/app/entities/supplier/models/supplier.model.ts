/** Tedarikçi listesi durum filtresi; varsayılan yalnız aktifler (`SUPPLIERS_API_CONTRACT.md` §2). */
export type SupplierStatusFilter = 'Active' | 'Inactive' | 'All';

/** `SupplierDto` (§4): bakiye ve vade alanları okuma kapsamındaki kliniklerden, bugünkü durum. Bakiye artı = tedarikçiye borcumuz. */
export interface SupplierDto {
    id: string;
    name: string;
    taxIdentity: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
    isActive: boolean;
    createdAtUtc: string;
    currency: string;
    balance: number;
    overdueAmount: number;
    oldestOverdueDueDate: string | null;
    nextDueDate: string | null;
    lastMovementDate: string | null;
}

/** Sayfalı liste; toplamlar filtreye uyan tüm tedarikçiler, sayfadan bağımsız. */
export interface SupplierListDto {
    items: SupplierDto[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    totalBalance: number;
    totalOverdueAmount: number;
}

export interface SupplierListQuery {
    search: string | null;
    status: SupplierStatusFilter;
    withBalanceOnly: boolean;
    page: number;
    pageSize: number;
}

/** `POST /suppliers` ve `PUT /suppliers/{id}` gövdesi (§3); `isActive` yalnız düzenlemede anlamlı. */
export interface SupplierBody {
    name: string;
    taxIdentity: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
    isActive: boolean;
}

export type SupplierBillSource = 'Manual' | 'GoodsReceipt';

/** `SupplierBillDto` (§4): `openAmount` bugünkü kalan (ödemeler en eski alıştan kapatır). */
export interface SupplierBillDto {
    id: string;
    supplierId: string;
    clinicId: string;
    billDate: string;
    dueDate: string | null;
    amount: number;
    currency: string;
    documentNumber: string | null;
    description: string | null;
    source: SupplierBillSource;
    openAmount: number;
    createdByUserId: string;
    createdByName: string | null;
    createdAtUtc: string;
    isVoided: boolean;
    voidedAtUtc: string | null;
    voidReason: string | null;
}

/** `POST /suppliers/{id}/bills` (§3): elle alış (hizmet, stoğa girmeyen malzeme, devir borcu). */
export interface CreateSupplierBillBody {
    clinicId: string;
    billDate: string;
    dueDate: string | null;
    amount: number;
    documentNumber: string | null;
    description: string | null;
    /** Tekrar koruması: aynı kimlikle ikinci istek yeni borç yazmaz. */
    requestId: string;
}

export type SupplierStatementLineKind = 'Purchase' | 'Payment';

export interface SupplierStatementLineDto {
    /** Alışta `SupplierBill`, ödemede `Expense` kimliği. */
    referenceId: string;
    kind: SupplierStatementLineKind;
    date: string;
    description: string;
    documentNumber: string | null;
    dueDate: string | null;
    purchaseAmount: number;
    paymentAmount: number;
    balance: number;
    /** Yalnız alışta: bugünkü kalan; ödemede `null`. */
    openAmount: number | null;
}

/** `SupplierStatementDto` (§5): `from` öncesi açılış; `from` yoksa tüm geçmiş. */
export interface SupplierStatementDto {
    supplierId: string;
    supplierName: string;
    taxIdentity: string | null;
    clinicId: string | null;
    currency: string;
    from: string | null;
    to: string;
    openingBalance: number;
    purchaseTotal: number;
    paymentTotal: number;
    closingBalance: number;
    lines: SupplierStatementLineDto[];
}

export interface SupplierStatementPeriod {
    from: string | null;
    to: string | null;
}

/** Sunucu kuralları (`Supplier`, `SupplierBill`); doğrusu backend'dedir. */
export const SUPPLIER_NAME_MAX = 200;
export const SUPPLIER_PHONE_MAX = 30;
export const SUPPLIER_EMAIL_MAX = 200;
export const SUPPLIER_ADDRESS_MAX = 500;
export const SUPPLIER_NOTES_MAX = 1000;
export const SUPPLIER_TAX_IDENTITY_MAX = 11;
export const SUPPLIER_BILL_DOCUMENT_NUMBER_MAX = 50;
export const SUPPLIER_BILL_DESCRIPTION_MAX = 500;
