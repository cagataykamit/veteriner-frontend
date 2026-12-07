/**
 * `GET /api/v1/clients/{id}/statement` yanıtı (`CLIENT_STATEMENT_API_CONTRACT.md` §3, muhasebe M4).
 * Bakiye artı ise borç, eksi ise alacaktır; tutarlar TRY. Eski programdan aktarılan hareketler bakiyeye katılmaz, `legacyEntries` bilgi özetidir.
 */
export type ClientStatementLineKind = 'Charge' | 'Payment' | 'Credit' | 'Refund';

export interface ClientStatementLineDto {
    /** Ücret, ödeme ya da kredi kimliği. */
    referenceId: string;
    kind: ClientStatementLineKind;
    occurredAtUtc: string;
    description: string;
    petName: string | null;
    debit: number;
    credit: number;
    /** Satırdan sonraki yürüyen bakiye. */
    balance: number;
    /** Devir ücreti ya da devir alacağı. */
    isImported: boolean;
    /** Ücret satırının ödeme vadesi `yyyy-MM-dd` (M7); diğer satırlarda ve vadesiz ücrette `null`. */
    dueDate?: string | null;
}

export interface ClientStatementLegacyEntriesDto {
    count: number;
    debitTotal: number;
    creditTotal: number;
    firstOccurredOn: string | null;
    lastOccurredOn: string | null;
}

export interface ClientStatementDto {
    clientId: string;
    clientName: string;
    clinicId: string | null;
    currency: string;
    /** `yyyy-MM-dd`; yoksa ilk hareketten başlanır. */
    from: string | null;
    to: string;
    openingBalance: number;
    debitTotal: number;
    creditTotal: number;
    closingBalance: number;
    lines: ClientStatementLineDto[];
    legacyEntries: ClientStatementLegacyEntriesDto;
}

/** `POST /api/v1/clients/{id}/statement/send-email` yanıtı (§5). */
export interface ClientStatementEmailResultDto {
    sentAtUtc: string;
    maskedEmail: string;
}

/** Dönem: `yyyy-MM-dd`; `from` boşsa ilk hareketten, `to` boşsa bugüne kadar. */
export interface ClientStatementPeriod {
    from: string | null;
    to: string | null;
}
