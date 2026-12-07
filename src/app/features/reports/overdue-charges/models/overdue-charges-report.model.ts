/** Vadesi geçen borçlar tablo satırı; telefon yoksa `null`. */
export interface OverdueChargeRowVm {
    /** Ortak rapor satır anahtarı (`reportTableRowTrackKey`) için müşteri kimliği. */
    readonly id: string;
    readonly clientId: string;
    readonly clientName: string;
    readonly phone: string | null;
    readonly overdueAmount: number;
    readonly overdueChargeCount: number;
    /** `yyyy-MM-dd`. */
    readonly oldestDueDate: string;
    readonly daysOverdue: number;
}

export interface OverdueChargesReportResultVm {
    readonly items: readonly OverdueChargeRowVm[];
    readonly totalCount: number;
    /** Filtreye uyan tüm müşterilerin vadesi geçen toplamı (yalnız sayfa değil). */
    readonly totalOverdueAmount: number;
    readonly currency: string;
    readonly page: number;
    readonly pageSize: number;
}
