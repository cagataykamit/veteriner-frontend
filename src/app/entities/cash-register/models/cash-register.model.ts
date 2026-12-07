/** Hesap türü (M3): nakit kasa, banka hesabı, POS hesabı. Nakit kasaya, kart POS'a, havale bankaya yazılır. */
export type CashRegisterKind = 'Cash' | 'Bank' | 'Pos';

/**
 * Kasa ya da banka/POS hesabı (TIER-008, M3; `CASH_REGISTERS_API_CONTRACT.md` §3.1). Her klinikte tek Ana kasa vardır; pasife alınamaz.
 * Banka ve POS türünün en çok bir varsayılan hesabı olur; hesap seçilmeyen kart/havale ona yazılır.
 */
export interface CashRegisterDto {
    id: string;
    clinicId: string;
    code: string;
    name: string;
    isMain: boolean;
    isActive: boolean;
    kind: CashRegisterKind;
    isDefault: boolean;
}

export const CASH_REGISTER_KIND_LABELS: Readonly<Record<CashRegisterKind, string>> = {
    Cash: 'Nakit kasa',
    Bank: 'Banka hesabı',
    Pos: 'POS hesabı'
};

/** Ödeme yönteminin yazıldığı hesap türü (`cash`/`Cash` → kasa, kart → POS, havale → banka); bilinmeyen yöntemde boş. */
export function cashRegisterKindFor(method: string | null | undefined): CashRegisterKind | null {
    switch ((method ?? '').toLowerCase()) {
        case 'cash':
            return 'Cash';
        case 'card':
            return 'Pos';
        case 'transfer':
            return 'Bank';
        default:
            return null;
    }
}

/** Kasa giriş/çıkışının gelir/gider türü (kiracı geneli). */
export interface CashMovementCategoryDto {
    id: string;
    name: string;
    isActive: boolean;
}

export type CashMovementKind = 'In' | 'Out' | 'TransferIn' | 'TransferOut';
export type CashMovementDirection = 'In' | 'Out';

/** Kasa hareketi (§3.4); aktarım bacaklarında `transferId` ve karşı kasa dolu. */
export interface CashMovementDto {
    id: string;
    clinicId: string;
    cashRegisterId: string;
    cashRegisterName: string;
    kind: CashMovementKind;
    businessDate: string;
    amount: number;
    currency: string;
    categoryId: string | null;
    categoryName: string | null;
    description: string | null;
    transferId: string | null;
    counterpartCashRegisterId: string | null;
    counterpartCashRegisterName: string | null;
    createdByUserId: string;
    createdByName: string | null;
    createdAtUtc: string;
    isVoided: boolean;
    voidedAtUtc: string | null;
    voidedByName: string | null;
    voidReason: string | null;
    /** Nakit giderin kasa çıkışında gider (M1). */
    expenseId?: string | null;
}

export interface CashMovementPageDto {
    items: CashMovementDto[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** Kasanın dönem toplamları; `netAmount` beklenen nakdin ve bakiyenin tek hesabıdır (sunucu hesaplar). */
export interface CashRegisterTotalsDto {
    cashNetAmount: number;
    inAmount: number;
    outAmount: number;
    transferInAmount: number;
    transferOutAmount: number;
    netAmount: number;
}

export type CashRegisterReportRowKind = 'Collection' | 'CollectionVoid' | 'CreditRefund' | 'In' | 'Out' | 'TransferIn' | 'TransferOut';

export interface CashRegisterReportRowDto {
    businessDate: string;
    atUtc: string;
    kind: CashRegisterReportRowKind;
    referenceId: string;
    cashRegisterId: string | null;
    cashRegisterName: string;
    description: string;
    inAmount: number;
    outAmount: number;
    balance: number;
    performedByName: string | null;
    /** Nakit giderin kasa çıkışında gider; bu satır kasadan değil Giderler'den iptal edilir (M1). */
    expenseId?: string | null;
    /** Tahsilat satırında ödeme yöntemi (M3: kart POS'a, havale bankaya yazılır). */
    paymentMethod?: 'Cash' | 'Card' | 'Transfer' | null;
}

/** Kasa hareketleri raporu (§3.6): devreden, dönemin satırları, dönem sonu. Kasa verilmezse klinikteki tüm kasalar. */
export interface CashRegisterReportDto {
    clinicId: string;
    cashRegisterId: string | null;
    cashRegisterName: string | null;
    from: string;
    to: string;
    currency: string;
    openingBalance: number;
    totals: CashRegisterTotalsDto;
    closingBalance: number;
    rows: CashRegisterReportRowDto[];
}

export interface CreateCashMovementBody {
    clinicId: string;
    cashRegisterId: string;
    direction: CashMovementDirection;
    businessDate: string;
    amount: number;
    categoryId: string;
    description: string | null;
}

export interface CreateCashTransferBody {
    clinicId: string;
    sourceCashRegisterId: string;
    targetCashRegisterId: string;
    businessDate: string;
    amount: number;
    description: string | null;
}

/** Sunucu kuralları (`CashMovement`, `CashRegister`); doğrusu backend'dedir. */
export const CASH_MOVEMENT_MAX_AMOUNT = 10_000_000;
export const CASH_MOVEMENT_DESCRIPTION_MAX = 500;
export const CASH_REGISTER_CODE_MAX = 20;
export const CASH_REGISTER_NAME_MAX = 100;

export const CASH_REGISTER_REPORT_KIND_LABELS: Readonly<Record<CashRegisterReportRowKind, string>> = {
    Collection: 'Nakit tahsilat',
    CollectionVoid: 'Tahsilat iptali',
    CreditRefund: 'Kredi iadesi',
    In: 'Kasa girişi',
    Out: 'Kasa çıkışı',
    TransferIn: 'Gelen aktarım',
    TransferOut: 'Giden aktarım'
};

const COLLECTION_METHOD_LABELS: Readonly<Record<string, string>> = { Card: 'Kart tahsilatı', Transfer: 'Havale tahsilatı' };

/** Rapor satırının türü; tahsilatta yönteme göre (nakit, kart, havale). */
export function cashRegisterReportRowLabel(row: Pick<CashRegisterReportRowDto, 'kind' | 'paymentMethod'>): string {
    const byMethod = row.kind === 'Collection' && row.paymentMethod ? COLLECTION_METHOD_LABELS[row.paymentMethod] : undefined;

    return byMethod ?? CASH_REGISTER_REPORT_KIND_LABELS[row.kind] ?? row.kind;
}

/** Rapor satırlarının giriş/çıkış toplamı ve sayısı; aktarım bacakları ayrı sayılır. */
export interface CashReportRowTotals {
    inAmount: number;
    outAmount: number;
    count: number;
    transferCount: number;
}

const TRANSFER_ROW_KINDS: ReadonlySet<CashRegisterReportRowKind> = new Set(['TransferIn', 'TransferOut']);

/**
 * Dönemin girişi ve çıkışı rapor satırlarından (tahsilat, iptal, iade, kasa hareketi; sunucu satır bakiyesini de bu satırlardan yürütür,
 * açılış + giriş − çıkış = kapanış). `withTransfers` false iken aktarım bacakları dışarıda kalır: tüm kasaların raporunda aynı para
 * hem giriş hem çıkış görünmesin; aktarım sayısı giden bacaktan.
 */
export function cashReportRowTotals(rows: readonly CashRegisterReportRowDto[], withTransfers: boolean): CashReportRowTotals {
    const counted = withTransfers ? rows : rows.filter((r) => !TRANSFER_ROW_KINDS.has(r.kind));

    return {
        inAmount: counted.reduce((sum, r) => sum + (r.inAmount ?? 0), 0),
        outAmount: counted.reduce((sum, r) => sum + (r.outAmount ?? 0), 0),
        count: counted.length,
        transferCount: rows.filter((r) => r.kind === 'TransferOut').length
    };
}

export const CASH_MOVEMENT_KIND_LABELS: Readonly<Record<CashMovementKind, string>> = {
    In: 'Giriş',
    Out: 'Çıkış',
    TransferIn: 'Gelen aktarım',
    TransferOut: 'Giden aktarım'
};
