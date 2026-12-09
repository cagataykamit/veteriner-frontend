import type { SubscriptionSummaryVm } from '@/app/entities/subscription/models/subscription-vm.model';
import { paymentsComingSoon } from '@/app/entities/subscription/utils/pricing-plan.utils';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';

/** Kiracı yazma erişimi kapalı — ödeme/yenileme CTA akışı gerekir. */
export function isExpiredReadOnlySubscription(summary: SubscriptionSummaryVm): boolean {
    return summary.isReadOnly === true;
}

/** Aktif deneme — plan schedule / downgrade metinleri korunur. */
export function isActiveTrialingSubscription(summary: SubscriptionSummaryVm): boolean {
    return summary.status === 'trialing' && !summary.isReadOnly;
}

/**
 * Kurucu klinik ücretsiz dönemi sürüyor (2026-11-30; backend `complimentaryUntilUtc` yalnız dönem sürerken dolu).
 */
export function isComplimentarySubscription(summary: SubscriptionSummaryVm): boolean {
    return !!summary.complimentaryUntilUtc && !summary.isReadOnly;
}

/**
 * Ücretsiz dönemde henüz ödeme yok (2026-11-29): üst pakete geçiş ödemesiz; mevcut paket için isterse aylık ya da yıllık öder,
 * ödenen dönem ücretsiz dönem bitince başlar (backend `paidPeriodStartsAtUtc` ödemeden sonra dolar).
 */
export function canPayDuringComplimentary(summary: SubscriptionSummaryVm): boolean {
    return isComplimentarySubscription(summary) && !summary.paidPeriodStartsAtUtc;
}

/** Aktif ücretli abonelik — upgrade/downgrade akışı korunur. */
export function isActivePaidSubscription(summary: SubscriptionSummaryVm): boolean {
    return summary.status === 'active' && !summary.isReadOnly;
}

/** Deneme bitmiş, salt okunur kiracı (aktif deneme değil). */
export function isTrialExpiredReadOnly(summary: SubscriptionSummaryVm): boolean {
    if (!summary.isReadOnly || summary.status === 'trialing') {
        return false;
    }

    return !!summary.trialEndsAtUtc?.trim() && summary.status !== 'active';
}

/** Ücretli abonelik süresi bitmiş salt okunur kiracı. */
export function isPaidExpiredReadOnly(summary: SubscriptionSummaryVm): boolean {
    return isExpiredReadOnlySubscription(summary) && !isTrialExpiredReadOnly(summary);
}

export function expiredReadOnlyBannerMessage(summary: SubscriptionSummaryVm): string {
    // Ödeme kapalıyken (paket kataloğu sözleşmesi §7) ödeme istenmez; ayrıntı "Ücretli abonelik yakında" kartında.
    if (isExpiredReadOnlySubscription(summary) && paymentsComingSoon(summary)) {
        return `${isTrialExpiredReadOnly(summary) ? 'Deneme süreniz sona erdi' : 'Aboneliğiniz salt okunur modda'}. Ücretli abonelik yakında açılacak; şimdilik ödeme alınmıyor.`;
    }

    if (isTrialExpiredReadOnly(summary)) {
        return 'Deneme süreniz sona erdi. Devam etmek için paket seçip ödeme yapın.';
    }

    if (isPaidExpiredReadOnly(summary)) {
        return 'Abonelik süreniz sona erdi. Yazma işlemlerini açmak için paket seçip ödeme yapın.';
    }

    if (isExpiredReadOnlySubscription(summary)) {
        return 'Aboneliğiniz salt okunur modda. Yazma işlemlerini açmak için ödeme yapın.';
    }

    return '';
}

export function subscriptionPeriodEndUtc(summary: SubscriptionSummaryVm): string | null | undefined {
    return summary.status === 'trialing'
        ? summary.trialEndsAtUtc || summary.currentPeriodEndUtc
        : summary.currentPeriodEndUtc || summary.trialEndsAtUtc;
}

export function isSubscriptionPeriodEndPast(summary: SubscriptionSummaryVm): boolean {
    const endRaw = subscriptionPeriodEndUtc(summary);

    if (!endRaw?.trim()) {
        return summary.daysRemaining === 0;
    }

    const end = new Date(endRaw);

    if (Number.isNaN(end.getTime())) {
        return summary.daysRemaining === 0;
    }

    return end.getTime() < Date.now();
}

export function shouldShowMisleadingNextRenewal(summary: SubscriptionSummaryVm): boolean {
    if (isActiveTrialingSubscription(summary)) {
        return false;
    }

    return !isExpiredReadOnlySubscription(summary) && !isSubscriptionPeriodEndPast(summary);
}

/** Expired/read-only yenileme veya paket seçimi checkout'u — proration değil tam ödeme metni. */
export function isRenewalCheckoutContext(summary: SubscriptionSummaryVm): boolean {
    return isExpiredReadOnlySubscription(summary);
}

/** "Yenileme bekliyor" satırı: süresi dolmuşsa metin, değilse sonraki faturalama tarihi. */
export function nextRenewalWaitingText(summary: SubscriptionSummaryVm): string {
    if (isExpiredReadOnlySubscription(summary)) {
        return 'Süre doldu';
    }

    return formatDateDisplay(summary.nextBillingAtUtc || summary.currentPeriodEndUtc);
}
