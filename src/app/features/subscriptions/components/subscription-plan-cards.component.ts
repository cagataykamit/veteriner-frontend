import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import type { SubscriptionBillingPeriod, SubscriptionCheckoutSessionVm, SubscriptionPlanVm, SubscriptionSummaryVm } from '@/app/entities/subscription/models/subscription-vm.model';
import { defByPlanKey, formatPlanPrice, formatUserLimit, paymentsComingSoon, planCardFeatures, yearlyOfferText, type PlanCardFeatures } from '@/app/entities/subscription/utils/pricing-plan.utils';
import { SUBSCRIPTION_BILLING_PERIOD_LABELS, subscriptionPlanLabel } from '@/app/entities/subscription/utils/subscription-plan.utils';
import { canPayDuringComplimentary, isActiveTrialingSubscription, isExpiredReadOnlySubscription } from '@/app/features/subscriptions/utils/subscription-access.utils';
import { canChooseBillingPeriod, isSwitchToYearly } from '@/app/features/subscriptions/utils/subscription-billing-period.utils';
import { hasOpenCheckoutForPlan, isCurrentPlan, isDowngradePlan, isPaymentFreePlanChange, isUpgradePlan } from '@/app/features/subscriptions/utils/subscription-plan-change.utils';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';

/**
 * Abonelik sayfası plan kartı: ödeme dönemi seçimi, paket kartları ve paket eylemi. Eylemi sayfa yürütür. Ücretli abonelik henüz
 * açılmamışken (`paymentsComingSoon`) dönem seçimi ve fiyat yok; yalnız ödemesiz paket değişikliği düğmesi kalır
 * (`isPaymentFreePlanChange`).
 */
@Component({
    selector: 'app-subscription-plan-cards',
    standalone: true,
    imports: [FormsModule, ButtonModule, SelectButtonModule, AppEmptyStateComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @let s = summary();
        <div class="card mb-0">
            <h5 class="mt-0 mb-4">{{ canManage() ? 'Kullanılabilir planlar' : 'Plan bilgileri' }}</h5>
            @if (canManage() && !paymentsComingSoon(s)) {
                @if (canChooseBillingPeriod(s)) {
                    <div class="flex flex-wrap items-center gap-3 mb-4">
                        <p-selectbutton
                            [options]="billingPeriodOptions"
                            [ngModel]="billingPeriod()"
                            (ngModelChange)="billingPeriod.set($event)"
                            optionLabel="label"
                            optionValue="value"
                            [allowEmpty]="false"
                            ariaLabel="Ödeme dönemi"
                        />
                        <span class="text-sm text-muted-color" data-testid="yearly-terms">{{ yearlyTermsText() }}</span>
                    </div>
                } @else if (s.billingPeriod === 'Yearly' && !isTrialingSubscription(s)) {
                    <p class="mt-0 mb-4 text-sm text-muted-color">Yıllık ödeme dönemindesiniz. Aylık ödemeye dönem bitince, yenilemede geçebilirsiniz.</p>
                }
            }
            @if (s.availablePlans.length === 0) {
                <app-empty-state message="Plan listesi bulunamadı." />
            } @else {
                <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    @for (plan of s.availablePlans; track plan.code) {
                        <div class="flex flex-col rounded-lg border border-surface-200 dark:border-surface-700 p-3 min-w-0">
                            <div class="flex items-center justify-between gap-2 min-h-7">
                                <div class="font-medium break-words">{{ planLabel(plan) }}</div>
                                @if (isCurrentPlan(plan, s)) {
                                    <span class="text-xs px-2 py-1 rounded-md bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">Mevcut</span>
                                }
                            </div>
                            @let text = planTexts().get(plan.code);
                            @if (text) {
                                <p class="mt-2 mb-0 text-sm text-color break-words" data-testid="plan-audience"><span class="font-medium">Kimin için:</span> {{ text.audience }}</p>
                            } @else if (plan.description) {
                                <p class="mt-2 mb-0 text-sm text-color break-words">{{ plan.description }}</p>
                            }
                            @if (planPrice(plan, s); as price) {
                                <p class="mt-2 mb-0 text-sm font-medium text-color" data-testid="plan-price">
                                    {{ price.text }}
                                    @if (price.listText) {
                                        <span class="ml-1 font-normal text-muted-color line-through" data-testid="plan-list-price">{{ price.listText }}</span>
                                        <span class="ml-1 font-normal text-primary">indirimli</span>
                                    }
                                </p>
                            }
                            @if (userLimitLabel(plan.maxUsers); as userLimit) {
                                <div class="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div class="rounded-lg bg-surface-100 dark:bg-surface-800 px-2.5 py-2">
                                        <div class="text-[0.7143rem] font-medium uppercase tracking-wide text-muted-color">Kullanıcı</div>
                                        <div class="text-xs font-semibold text-color">{{ userLimit }}</div>
                                    </div>
                                </div>
                            }
                            @if (text && text.features.items.length > 0) {
                                <div class="mt-3" data-testid="plan-features">
                                    <p class="m-0 text-sm font-medium text-color">{{ text.features.lead }}</p>
                                    <ul class="m-0 mt-1.5 p-0 list-none flex flex-col gap-1">
                                        @for (item of text.features.items; track item.label) {
                                            <li class="flex items-start gap-2 text-sm text-muted-color"><i class="pi pi-check text-primary text-xs mt-1 shrink-0" aria-hidden="true"></i><span>{{ item.label }}</span></li>
                                        }
                                    </ul>
                                </div>
                            }
                            @if (canManage() && shouldShowPlanAction(plan, s)) {
                                <!-- Düğmeler kart altına hizalı: fiyatı/açıklaması kısa kart da aynı hizada kalır. -->
                                <div class="mt-auto pt-3">
                                    <button pButton type="button" [disabled]="busy()" (click)="planAction.emit(plan)"><i class="p-button-icon" [class]="busyPlanCodes().includes(plan.code) ? 'pi pi-spin pi-spinner' : 'pi pi-arrow-right'"></i>{{ planActionLabel(plan, s) }}</button>
                                </div>
                            }
                        </div>
                    }
                </div>
            }
            @if (actionError()) {
                <p class="text-danger mt-3 mb-0 text-sm" role="alert">{{ actionError() }}</p>
            }
            @if (actionInfo()) {
                <p class="text-primary mt-3 mb-0 text-sm">{{ actionInfo() }}</p>
            }
        </div>
    `
})
export class SubscriptionPlanCardsComponent {
    readonly summary = input.required<SubscriptionSummaryVm>();
    /** Özet `canManageSubscription` + `Subscriptions.Manage` yetkisi. */
    readonly canManage = input(false);
    /** Kartlarda gösterilen ve ödemede kullanılan dönem (BILL-001). */
    readonly billingPeriod = model<SubscriptionBillingPeriod>('Monthly');
    readonly checkoutSession = input<SubscriptionCheckoutSessionVm | null>(null);
    /** Plan eylemi, ödeme veya doğrulama sürüyor: eylem düğmeleri kapalı. */
    readonly busy = input(false);
    /** Eylemi süren paket kodları (ödeme başlatma, dönem sonu düşürme); düğmede dönen simge. */
    readonly busyPlanCodes = input<readonly (string | null)[]>([]);
    readonly actionError = input<string | null>(null);
    readonly actionInfo = input<string | null>(null);

    readonly planAction = output<SubscriptionPlanVm>();

    readonly billingPeriodOptions: { readonly label: string; readonly value: SubscriptionBillingPeriod }[] = [
        { label: SUBSCRIPTION_BILLING_PERIOD_LABELS.Monthly, value: 'Monthly' },
        { label: SUBSCRIPTION_BILLING_PERIOD_LABELS.Yearly, value: 'Yearly' }
    ];
    /**
     * Yıllık ödeme açıklaması. Ücretlendirilen ay backend fiyatlarından (yıllık ÷ aylık; kural `SubscriptionPricing.YearlyBilledMonths`,
     * bugün 10 ay, "2 ay hediye"); fiyat yoksa yalnız geçiş cümlesi.
     */
    readonly yearlyTermsText = computed(() => {
        const plan = this.summary().availablePlans.find((p) => p.monthlyPriceTry && p.yearlyPriceTry);
        const months = plan ? Math.round(plan.yearlyPriceTry! / plan.monthlyPriceTry!) : null;
        const offer = months != null ? yearlyOfferText(months) : null;
        // Kurucu klinik ücretsiz döneminde düşülecek ödenmiş gün yoktur; ödenen dönem ücretsiz dönem bitince başlar.
        const switchNote = canPayDuringComplimentary(this.summary())
            ? 'Ödenen dönem ücretsiz döneminiz bittikten sonra başlar.'
            : 'Aylıktan geçişte kalan günleriniz ücretten düşülür.';

        return offer ? `${offer}: 12 ay için ${months} ay ücreti alınır. ${switchNote}` : switchNote;
    });
    readonly canChooseBillingPeriod = canChooseBillingPeriod;
    readonly paymentsComingSoon = paymentsComingSoon;
    readonly isTrialingSubscription = isActiveTrialingSubscription;
    readonly isCurrentPlan = isCurrentPlan;
    /** Kullanıcı sınırı backend kataloğundan (`maxUsers`); klinik sınırı backend'de yok, gösterilmez (WEB-007). */
    readonly userLimitLabel = formatUserLimit;
    /**
     * Paket metni tanıtım sitesiyle aynı kaynaktan (`pricing-plan.utils`): "Kimin için" ve bir önceki paketten farkı. Kataloğu
     * bilinmeyen paket backend açıklamasıyla kalır.
     */
    readonly planTexts = computed(() => {
        const texts = new Map<string, { readonly audience: string; readonly features: PlanCardFeatures }>();

        for (const plan of this.summary().availablePlans) {
            const def = defByPlanKey(plan.code);

            if (def) {
                texts.set(plan.code, { audience: def.description, features: planCardFeatures(def.slug) });
            }
        }

        return texts;
    });

    planLabel(plan: { code: string; name: string }): string {
        return subscriptionPlanLabel(plan.code, plan.name);
    }

    planActionLabel(plan: SubscriptionPlanVm, summary: SubscriptionSummaryVm): string {
        // Ödeme kapalıyken açık ödeme oturumuna devam edilmez; düğme yalnız ödemesiz paket değişikliğidir.
        if (paymentsComingSoon(summary) || !hasOpenCheckoutForPlan(plan, this.checkoutSession(), this.billingPeriod())) {
            if (isExpiredReadOnlySubscription(summary)) {
                return isCurrentPlan(plan, summary) ? 'Aboneliği yenile' : 'Bu paketle devam et';
            }

            // Kurucu klinik: ücretsiz dönemde isterse öder; ödenen dönem ücretsiz dönem bitince başlar (2026-11-29).
            if (isCurrentPlan(plan, summary) && canPayDuringComplimentary(summary)) {
                return 'Şimdi öde';
            }

            if (isCurrentPlan(plan, summary) && isSwitchToYearly(summary, this.billingPeriod())) {
                return 'Yıllığa geç';
            }

            if (isDowngradePlan(plan, summary)) {
                return isActiveTrialingSubscription(summary) ? 'Deneme bitiminde bu pakete geç' : 'Dönem sonunda bu pakete geç';
            }

            if (isUpgradePlan(plan, summary)) {
                // Denemede üst pakete geçiş ödemesiz ve hemen uygulanır (backend `ApplyTrialPlanChange`); "yükselt" ödeme çağrıştırır.
                return isActiveTrialingSubscription(summary) || canPayDuringComplimentary(summary) ? 'Bu pakete geç' : 'Hemen yükselt';
            }

            return 'Bu paketi aktifleştir';
        }

        const url = this.checkoutSession()?.checkoutUrl?.trim();

        return url ? 'Ödemeye devam et' : 'Durumu yenile';
    }

    shouldShowPlanAction(plan: SubscriptionPlanVm, summary: SubscriptionSummaryVm): boolean {
        if (paymentsComingSoon(summary)) {
            return isPaymentFreePlanChange(plan, summary);
        }

        if (isExpiredReadOnlySubscription(summary)) {
            return true;
        }

        return !isCurrentPlan(plan, summary) || isSwitchToYearly(summary, this.billingPeriod()) || canPayDuringComplimentary(summary);
    }

    /**
     * Kartta seçilen dönemin fiyatı ("₺1.490 / ay", "₺14.900 / yıl"), backend özetinden; checkout aynı kuraldan çeker (WEB-007).
     * İndirim kodu bir sonraki ödemeye uygulanacaksa indirimli tutar yazılır, liste fiyatı yanında (`listText`, 2026-12-01).
     * Fiyat yapılandırılmamışsa ya da ödeme kapalıysa `null`.
     */
    planPrice(plan: SubscriptionPlanVm, summary: SubscriptionSummaryVm): { readonly text: string; readonly listText: string | null } | null {
        if (paymentsComingSoon(summary)) {
            return null;
        }

        const period = canChooseBillingPeriod(summary) ? this.billingPeriod() : summary.billingPeriod;
        const yearly = period === 'Yearly';
        const list = formatPlanPrice(yearly ? plan.yearlyPriceTry : plan.monthlyPriceTry);
        const discounted = formatPlanPrice((yearly ? plan.discountedYearlyPriceTry : plan.discountedMonthlyPriceTry) ?? null);
        const unit = yearly ? '/ yıl' : '/ ay';

        if (!list) {
            return null;
        }

        return discounted ? { text: `${discounted} ${unit}`, listText: list } : { text: `${list} ${unit}`, listText: null };
    }
}
