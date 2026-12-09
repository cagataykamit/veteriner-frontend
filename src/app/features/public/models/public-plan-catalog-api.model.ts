/** `GET /api/v1/public/subscription-plans` (WEB-007, backend `docs/SUBSCRIPTION_PLAN_CATALOG_API_CONTRACT.md` §2). */
export interface PublicSubscriptionPlanDto {
    planCode?: string | null;
    name?: string | null;
    maxUsers?: number | null;
    /** Kuruş, KDV hariç; fiyat yapılandırılmamışsa `null`. */
    monthlyPriceMinor?: number | null;
    yearlyPriceMinor?: number | null;
    /** Klinik başına aylık yapay zekâ kredisi (ADR-044 madde 5; backend `Ai:PlanMonthlyCredits`). */
    monthlyAiCredits?: number | null;
}

export interface PublicSubscriptionPlanCatalogDto {
    currency?: string | null;
    vatIncluded?: boolean | null;
    yearlyBilledMonths?: number | null;
    /** Ücretli abonelik açık mı (backend `Billing:PaymentsEnabled`, sözleşme §7); `false` iken tüm fiyatlar `null`. Yoksa açık sayılır. */
    paymentsEnabled?: boolean | null;
    plans?: PublicSubscriptionPlanDto[] | null;
}
