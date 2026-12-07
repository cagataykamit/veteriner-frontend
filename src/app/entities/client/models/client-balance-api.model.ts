/**
 * GET /clients/{id}/balance — `CLIENT_BALANCE_API_CONTRACT.md` §3.
 * Yalnızca mapper ve servis kullanır. Eski ödemeler (`unallocatedPayments`) bu ekranlarda okunmaz.
 */

export interface ClientBalanceChargeDto {
    chargeId: string;
    clinicId: string;
    examinationId?: string | null;
    description: string;
    amount: number;
    allocatedAmount: number;
    outstandingAmount: number;
    createdAtUtc: string;
    /** Ödeme vadesi `yyyy-MM-dd` (M7); `null` = vadesiz. */
    dueDate?: string | null;
}

export interface ClientBalanceVisitDto {
    visitId?: string | null;
    visitArrivedAtUtc?: string | null;
    outstandingAmount: number;
    charges?: ClientBalanceChargeDto[] | null;
}

export interface ClientBalancePetDto {
    petId?: string | null;
    petName?: string | null;
    outstandingAmount: number;
    visits?: ClientBalanceVisitDto[] | null;
}

export interface ClientBalanceDto {
    clientId: string;
    clientName?: string | null;
    clinicId?: string | null;
    currency: string;
    chargedAmount: number;
    allocatedAmount: number;
    outstandingAmount: number;
    openChargeCount: number;
    /** FIN-005: kapsamdaki açık kredilerin kalan toplamı; açık borçtan düşülmez (`CLIENT_CREDIT_API_CONTRACT.md` §7, K9). */
    creditBalance?: number | null;
    openCreditCount?: number | null;
    /** M7: vadesi geçmiş açık ücretlerin toplamı ve en eski vadesi (`CHARGE_DUE_DATE_API_CONTRACT.md` §3). */
    overdueAmount?: number | null;
    oldestOverdueDueDate?: string | null;
    pets?: ClientBalancePetDto[] | null;
}
