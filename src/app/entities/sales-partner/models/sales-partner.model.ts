import type { PricingPlanApiCode } from '@/app/entities/subscription/utils/pricing-plan.utils';

/** Satış ortağı ve indirim kodu sözleşme modelleri (`SALES_PARTNER_DISCOUNT_API_CONTRACT.md`); tutarlar kuruş. */

export interface DiscountCodeValidationDto {
    readonly valid: boolean;
    readonly code: string | null;
    readonly discountPercent: number | null;
    readonly discountMonths: number | null;
    /** Kurucu klinik: denemeye ek ücretsiz ay (yoksa 0 ya da `null`). */
    readonly freeMonths?: number | null;
    /** Kurucu klinik: fiyat kilidi süresi, ay (yoksa 0 ya da `null`). */
    readonly priceLockMonths?: number | null;
}

export interface SubscriptionDiscountDto {
    readonly applied: boolean;
    readonly code: string | null;
    readonly discountPercent: number | null;
    readonly discountMonths: number | null;
    readonly windowStartsAtUtc: string | null;
    readonly windowEndsAtUtc: string | null;
    readonly canApply: boolean;
    readonly freeMonths?: number | null;
    readonly priceLockMonths?: number | null;
}

export interface SalesPartnerSummaryDto {
    readonly redemptionCount: number;
    readonly trialCustomerCount: number;
    readonly paidCustomerCount: number;
    readonly revenueNetMinor: number;
    readonly commissionEarnedMinor: number;
    readonly commissionPaidMinor: number;
    readonly commissionPendingMinor: number;
    readonly commissionClawbackMinor: number;
}

export interface SalesPartnerDto {
    readonly id: string;
    readonly name: string;
    readonly email: string | null;
    readonly phone: string | null;
    readonly linkedTenantId: string | null;
    readonly isActive: boolean;
    readonly createdAtUtc: string;
    readonly codeCount: number;
    readonly summary: SalesPartnerSummaryDto;
}

/** Paket başına komisyon yüzdeleri (ADR-037 2026-12-01 ikinci eki). Her tahsilat kendi paketinin oranıyla hesaplanır. */
export interface PlanCommissionRates {
    readonly basicCommissionPercent: number;
    readonly proCommissionPercent: number;
    readonly premiumCommissionPercent: number;
}

/** Yeni kodda gelen oranlar (sunucu varsayılanıyla aynı: `PlanCommissionRates.Default`). */
export const DEFAULT_PLAN_COMMISSION_RATES: PlanCommissionRates = {
    basicCommissionPercent: 20,
    proCommissionPercent: 15,
    premiumCommissionPercent: 10
};

/** Oran alanı ↔ paket API kodu; sıra Temel, Profesyonel, Kurumsal. */
export const PLAN_COMMISSION_FIELDS: readonly { readonly field: keyof PlanCommissionRates; readonly planCode: PricingPlanApiCode }[] = [
    { field: 'basicCommissionPercent', planCode: 'Basic' },
    { field: 'proCommissionPercent', planCode: 'Pro' },
    { field: 'premiumCommissionPercent', planCode: 'Premium' }
];

export interface DiscountCodeDto extends PlanCommissionRates {
    readonly id: string;
    readonly salesPartnerId: string;
    readonly code: string;
    readonly discountPercent: number;
    readonly validFromUtc: string | null;
    readonly validUntilUtc: string | null;
    readonly maxRedemptions: number | null;
    readonly redemptionCount: number;
    readonly isActive: boolean;
    readonly createdAtUtc: string;
    readonly deactivatedAtUtc: string | null;
    /** Kurucu klinik: denemeye ek ücretsiz ay (0 = yok). */
    readonly freeMonths?: number;
    /** Kurucu klinik: fiyat kilidi süresi, ay (0 = yok). */
    readonly priceLockMonths?: number;
    /** İndirim süresi, ay (ilk ödemeden itibaren; varsayılan 12, 1–36; 2026-12-01). */
    readonly discountMonths?: number;
}

export interface SalesPartnerDetailDto {
    readonly partner: SalesPartnerDto;
    readonly codes: DiscountCodeDto[];
}

export type CommissionStatus = 'Accrued' | 'Cancelled' | 'Paid';

export interface DiscountCollectionDto {
    readonly id: string;
    readonly checkoutSessionId: string;
    readonly billingPeriod: 'Monthly' | 'Yearly';
    /** Tahsilatın paketi (yükseltme farkında yeni paket). */
    readonly planCode: PricingPlanApiCode;
    /** Bu tahsilata uygulanan komisyon yüzdesi (komisyon süresi dışında 0). */
    readonly commissionPercent: number;
    readonly collectedAtUtc: string;
    readonly grossAmountMinor: number;
    readonly discountAmountMinor: number;
    readonly netAmountMinor: number;
    readonly commissionAmountMinor: number;
    readonly status: CommissionStatus;
    readonly paidAtUtc: string | null;
    readonly paidNote: string | null;
    readonly cancelledAtUtc: string | null;
    readonly cancelReason: string | null;
}

export interface DiscountRedemptionRowDto extends PlanCommissionRates {
    readonly redemptionId: string;
    readonly tenantId: string;
    readonly tenantName: string | null;
    readonly code: string;
    readonly discountPercent: number;
    readonly redeemedAtUtc: string;
    readonly windowStartsAtUtc: string | null;
    readonly windowEndsAtUtc: string | null;
    readonly customerStatus: 'Trial' | 'Paid';
    readonly collections: DiscountCollectionDto[];
}

export interface SalesPartnerInput {
    readonly name: string;
    readonly email: string | null;
    readonly phone: string | null;
    readonly linkedTenantId: string | null;
    readonly isActive: boolean;
}

export interface DiscountCodeTermsInput extends PlanCommissionRates {
    readonly code?: string;
    readonly discountPercent: number;
    readonly validFromUtc: string | null;
    readonly validUntilUtc: string | null;
    readonly maxRedemptions: number | null;
    /** Kurucu klinik: ücretsiz ay (verilmezse 0). */
    readonly freeMonths?: number;
    /** Kurucu klinik: fiyat kilidi ayı (verilmezse 0). */
    readonly priceLockMonths?: number;
    /** İndirim süresi, ay (verilmezse 12; 1–36). Komisyon süresi bundan bağımsız 12 aydır. */
    readonly discountMonths?: number;
}

export const COMMISSION_STATUS_LABELS: Readonly<Record<CommissionStatus, string>> = {
    Accrued: 'Tahakkuk',
    Paid: 'Ödendi',
    Cancelled: 'İptal'
};

/** Kuruş → TL. */
export function minorToAmount(minor: number): number {
    return minor / 100;
}
