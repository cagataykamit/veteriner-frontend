/** Açık (kalanı > 0) ücret; hayvan ve ziyaret bilgisiyle düzleştirilmiş. */
export interface ClientOpenChargeVm {
    chargeId: string;
    clinicId: string;
    petId: string | null;
    petName: string | null;
    visitId: string | null;
    visitArrivedAtUtc: string | null;
    examinationId: string | null;
    description: string;
    amount: number;
    allocatedAmount: number;
    outstandingAmount: number;
    createdAtUtc: string;
    /** Ödeme vadesi `yyyy-MM-dd` (M7); `null` = vadesiz. */
    dueDate: string | null;
}

export interface ClientBalanceVm {
    clientId: string;
    clientName: string;
    currency: string;
    chargedAmount: number;
    allocatedAmount: number;
    outstandingAmount: number;
    /** Kullanılabilir müşteri kredisi; açık borçtan düşülmez, ayrı gösterilir. */
    creditBalance: number;
    openCreditCount: number;
    /** Vadesi geçmiş açık ücretlerin toplamı (M7; kural sunucuda). */
    overdueAmount: number;
    /** En eski vadesi geçmiş ücretin vadesi `yyyy-MM-dd`; yoksa `null`. */
    oldestOverdueDueDate: string | null;
    openCharges: ClientOpenChargeVm[];
}
