/** GET `/api/v1/reports/overdue-charges` — `docs/CHARGE_DUE_DATE_API_CONTRACT.md` §4 (M7). */
export interface OverdueChargeItemDto {
    clientId: string;
    clientName: string;
    phone?: string | null;
    overdueAmount: number;
    overdueChargeCount: number;
    /** En eski vadesi geçmiş ücretin vadesi `yyyy-MM-dd`. */
    oldestDueDate: string;
    daysOverdue: number;
}

export interface OverdueChargesReportDto {
    currency?: string | null;
    totalCount: number;
    totalOverdueAmount: number;
    items?: OverdueChargeItemDto[] | null;
}
