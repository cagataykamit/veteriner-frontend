/** Gider ödeme yöntemi; tahsilatla aynı `PaymentMethod`, JSON'da ad olarak (`EXPENSES_API_CONTRACT.md` §1). */
export type ExpenseMethod = 'Cash' | 'Card' | 'Transfer';

export const EXPENSE_METHOD_OPTIONS: { label: string; value: ExpenseMethod }[] = [
    { label: 'Nakit', value: 'Cash' },
    { label: 'Kart', value: 'Card' },
    { label: 'Havale / EFT', value: 'Transfer' }
];

export function expenseMethodLabel(method: ExpenseMethod | string): string {
    return EXPENSE_METHOD_OPTIONS.find((o) => o.value === method)?.label ?? method;
}

/** `ExpenseDto` (§4). Nakit giderde kasa ve kasa çıkışı dolu; kart ve havalede boş. */
export interface ExpenseDto {
    id: string;
    clinicId: string;
    expenseDate: string;
    categoryId: string;
    categoryName: string | null;
    amount: number;
    currency: string;
    method: ExpenseMethod;
    description: string | null;
    documentNumber: string | null;
    cashRegisterId: string | null;
    cashRegisterName: string | null;
    cashMovementId: string | null;
    fileCount: number;
    createdByUserId: string;
    createdByName: string | null;
    createdAtUtc: string;
    isVoided: boolean;
    voidedAtUtc: string | null;
    voidedByName: string | null;
    voidReason: string | null;
    /** Tedarikçiye ödeme (M5): ödenen tedarikçi; değilse `null`. */
    supplierId?: string | null;
    supplierName?: string | null;
}

/** Sayfalı liste; `totalAmount` filtreye uyan iptal edilmemiş giderlerin toplamı, sayfadan bağımsız. */
export interface ExpenseListDto {
    items: ExpenseDto[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    totalAmount: number;
}

export interface ExpenseListQuery {
    clinicId: string;
    from: string;
    to: string;
    categoryId: string | null;
    method: ExpenseMethod | null;
    /** Yalnız bu tedarikçiye ödemeler (M5). */
    supplierId?: string | null;
    includeVoided: boolean;
    page: number;
    pageSize: number;
}

/** `POST /expenses` gövdesi (§3); `cashRegisterId` yalnız nakitte, boşsa Ana kasa. */
export interface CreateExpenseBody {
    clinicId: string;
    expenseDate: string;
    categoryId: string;
    amount: number;
    method: ExpenseMethod;
    cashRegisterId: string | null;
    description: string | null;
    documentNumber: string | null;
    /** Tedarikçiye ödeme (M5): borcu en eski alıştan kapatır; borçtan fazlası 409. */
    supplierId?: string | null;
}

/** Sunucu kuralları (`Expense`); doğrusu backend'dedir. */
export const EXPENSE_MAX_AMOUNT = 10_000_000;
export const EXPENSE_DESCRIPTION_MAX = 500;
export const EXPENSE_DOCUMENT_NUMBER_MAX = 50;

export interface IncomeExpenseCategoryDto {
    categoryId: string;
    name: string;
    amount: number;
    count: number;
}

export interface IncomeExpenseMethodDto {
    method: ExpenseMethod;
    amount: number;
    count: number;
}

/** Gelir-gider dönemi (§5): tahsilat görülmüyorsa `collectedAmount` ve `netAmount` boş. */
export interface IncomeExpensePeriodDto {
    from: string;
    to: string;
    collectedAmount: number | null;
    expenseAmount: number;
    expenseCount: number;
    netAmount: number | null;
    byCategory: IncomeExpenseCategoryDto[];
    byMethod: IncomeExpenseMethodDto[];
}

export interface IncomeExpenseReportDto {
    currency: string;
    current: IncomeExpensePeriodDto;
    previous: IncomeExpensePeriodDto | null;
}
