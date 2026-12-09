import type { SubscriptionBillingPeriod } from '@/app/entities/subscription/models/subscription-vm.model';

export interface SubscriptionPlanDto {
    code?: string | null;
    name?: string | null;
    description?: string | null;
    maxUsers?: number | null;
    /** WEB-007: liste fiyatı, kuruş, KDV hariç; yapılandırılmamışsa `null`. */
    monthlyPriceMinor?: number | null;
    yearlyPriceMinor?: number | null;
    /** Kiracının indirim kodu bir sonraki ödemeye uygulanacaksa indirimli tutar; yoksa `null` (2026-12-01). */
    discountedMonthlyPriceMinor?: number | null;
    discountedYearlyPriceMinor?: number | null;
}

export interface SubscriptionSummaryDto {
    tenantId?: string | null;
    tenantName?: string | null;
    planCode?: string | null;
    planName?: string | null;
    status?: number | string | null;
    trialStartsAtUtc?: string | null;
    trialEndsAtUtc?: string | null;
    daysRemaining?: number | null;
    currentPeriodStartUtc?: string | null;
    currentPeriodEndUtc?: string | null;
    billingCycleAnchorUtc?: string | null;
    nextBillingAtUtc?: string | null;
    pendingPlanChange?: PendingPlanChangeDto | null;
    /** ADR-035 2026-11-08: dönem sonunda sığmadığı için uygulanmayan son düşürme; `fit` bugünkü sayılardır. */
    rejectedPlanChange?: PendingPlanChangeDto | null;
    isReadOnly?: boolean | null;
    canManageSubscription?: boolean | null;
    availablePlans?: SubscriptionPlanDto[] | null;
    /** BILL-001: `Monthly` | `Yearly`; hiç ödeme yoksa `Monthly`. */
    billingPeriod?: string | null;
    /** Kurucu klinik: ödemesiz etkin dönemin sonu; dönem yoksa `null`. */
    complimentaryUntilUtc?: string | null;
    /** Kurucu klinik: paket fiyatlarının sabit kaldığı son an; kilit yoksa ya da düştüyse `null`. */
    priceLockedUntilUtc?: string | null;
    /** Kurucu klinik: ücretsiz dönemde ödeme alındıysa ödenen dönemin başlangıcı (= ücretsiz dönemin sonu); yoksa `null`. */
    paidPeriodStartsAtUtc?: string | null;
    /** Ücretli abonelik açık mı (backend `Billing:PaymentsEnabled`, paket kataloğu sözleşmesi §7); `false` iken plan fiyatları `null`. Yoksa açık sayılır. */
    paymentsEnabled?: boolean | null;
}

export interface PendingPlanChangeDto {
    currentPlanCode?: string | null;
    targetPlanCode?: string | null;
    changeType?: number | string | null;
    status?: number | string | null;
    effectiveAtUtc?: string | null;
    fit?: SubscriptionPlanFitDto | null;
}

/** `Subscriptions.PlanLimitsExceeded` (409) gövdesindeki ve `rejectedPlanChange.fit` alanları. */
export interface SubscriptionPlanFitDto {
    targetPlanCode?: string | null;
    maxActiveClinics?: number | null;
    maxUsers?: number | null;
    activeClinicCount?: number | null;
    memberCount?: number | null;
    pendingInviteCount?: number | null;
    excessClinicCount?: number | null;
    excessUserCount?: number | null;
}

export interface SubscriptionCheckoutSessionDto {
    checkoutSessionId?: string | null;
    tenantId?: string | null;
    currentPlanCode?: string | null;
    targetPlanCode?: string | null;
    /** Backend string veya sayısal enum (ör. Pending=0, RedirectReady=1, Completed=2, …) dönebilir. */
    status?: number | string | null;
    /** Backend string veya sayısal enum (ör. None=0, Manual=1, Stripe=2, Iyzico=3) dönebilir. */
    provider?: number | string | null;
    checkoutUrl?: string | null;
    canContinue?: boolean | null;
    expiresAtUtc?: string | null;
    /** Örn. Stripe session / payment intent referansı — backend dönerse gösterilir. */
    externalReference?: string | null;
    proratedChargeMinor?: number | null;
    chargeCurrencyCode?: string | null;
    prorationRatio?: number | null;
    /** BILL-001: oturumun ödeme dönemi. */
    billingPeriod?: string | null;
    /** BILL-005: çift ödeme iadesi (`Pending` | `Refunded` | `ManualRequired`); olağan oturumda `null`. */
    refundStatus?: string | null;
    /** Denemede ya da kurucu klinik ücretsiz döneminde paket ödemesiz değişti; oturum açılmadı (kimlik, durum ve adres `null`). */
    trialPlanChangeApplied?: boolean | null;
}

export interface StartSubscriptionCheckoutRequestDto {
    targetPlanCode: string;
    /** BILL-001: boşsa backend mevcut dönemi (ilk ödemede aylık) kullanır. */
    billingPeriod?: SubscriptionBillingPeriod;
}

export interface FinalizeSubscriptionCheckoutRequestDto {
    externalReference?: string | null;
}

export interface ScheduleSubscriptionDowngradeRequestDto {
    targetPlanCode: string;
    reason?: string | null;
}
