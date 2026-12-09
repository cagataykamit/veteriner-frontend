import { Component, computed, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { VETINITY_CONTACT_EMAIL, VETINITY_SUPPORT_WHATSAPP_URL } from '@/app/core/support/vetinity-support.constants';
import { PUBLIC_PATHS } from '@/app/features/public/utils/public-navigation.utils';
import {
    customSolutionsAudience,
    formatUserLimit,
    planCardFeatures,
    planOffer,
    planPriceView,
    pricesComingSoon,
    pricingVatSuffix,
    PRICING_COMING_SOON_TEXT,
    PRICING_CUSTOM_SOLUTIONS,
    PRICING_FEATURE_ROWS,
    PRICING_ON_REQUEST_TEXT,
    PRICING_PLAN_DEFS,
    yearlyOfferText,
    type PricingBillingPeriod,
    type PricingCatalogState,
    type PlanCardFeatures,
    type PricingFeatureRowDef,
    type PricingPlanDef,
    type PricingPriceView
} from '@/app/entities/subscription/utils/pricing-plan.utils';

interface PlanCardVm {
    readonly def: PricingPlanDef;
    readonly price: PricingPriceView | null;
    readonly userLimit: string | null;
    readonly features: PlanCardFeatures;
}

/**
 * Paket kartları (tasarım belgesi 5.5, ADR-035): yan yana üç kart, önerilen kart teal çerçeve + etiket (gölge yok).
 * Metin `pricing-plan.utils.ts`'ten; kart "kimin için" satırını ve yalnız bir önceki paketten farkını sayar ("Temel'deki her şey,
 * artı:"), maddeler özellik tablosundan türer (TIER-023). Fiyat ve kullanıcı sınırı backend kataloğundan (WEB-007). Katalog
 * yüklenirken yer tutucu, alınamazsa ya da paketin fiyatı yoksa "Fiyat için bize yazın" (iletişim) yazar; sabit sayı yok.
 * Fiyatın yanında "+ KDV" (2026-11-25). Ücretli abonelik henüz açılmadıysa (`paymentsEnabled: false`) tutar yerine "Fiyatlar
 * yakında" yazar, Aylık/Yıllık anahtarı çizilmez; "Ücretsiz dene" kalır. Dördüncü kart "Size özel çözümler": fiyat yerine "Teklif alın" (WhatsApp destek hattı)
 * ve e-posta; ödeme yok.
 */
@Component({
    selector: 'app-public-plan-cards',
    standalone: true,
    imports: [RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (periodToggle() && hasYearly() && !comingSoon()) {
            <div class="mb-6 flex flex-wrap items-center justify-center gap-3">
                <div class="flex gap-2" role="group" aria-label="Ödeme dönemi">
                    @for (option of periodOptions; track option.value) {
                        <button type="button" class="public-chip-tab" [class.public-chip-tab--active]="period() === option.value" [attr.aria-pressed]="period() === option.value" (click)="period.set(option.value)">
                            {{ option.label }}
                        </button>
                    }
                </div>
                @if (yearlyOfferLabel(); as offer) {
                    <span class="text-sm font-semibold text-[var(--public-accent-text)]" data-yearly-offer>{{ offer }}</span>
                }
            </div>
        }
        <ul class="m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2 md:gap-6 xl:grid-cols-4" [attr.aria-busy]="pricing().status === 'loading'">
            @for (card of cards(); track card.def.slug) {
                <li class="public-card public-plan-card flex flex-col p-6 md:p-7" [class.public-plan-card--recommended]="card.def.recommended" [attr.data-plan]="card.def.slug">
                    <div class="flex items-center justify-between gap-3">
                        <h3 class="m-0 text-xl font-semibold text-surface-900 dark:text-surface-0">{{ card.def.title }}</h3>
                        @if (card.def.recommended) {
                            <span class="public-plan-badge">Önerilen</span>
                        }
                    </div>
                    <p class="m-0 mt-2 text-sm leading-relaxed text-surface-600 md:min-h-[2.75rem] dark:text-surface-300" data-plan-audience>
                        <span class="font-semibold text-surface-800 dark:text-surface-100">Kimin için:</span> {{ card.def.description }}
                    </p>

                    @if (pricing().status === 'loading') {
                        <p class="m-0 mt-5 flex items-baseline" data-price-loading>
                            <span class="inline-block h-9 w-32 animate-pulse rounded-md bg-surface-200 dark:bg-surface-700" aria-hidden="true"></span>
                            <span class="sr-only">Fiyat yükleniyor</span>
                        </p>
                        <p class="m-0 mt-1 min-h-5"></p>
                    } @else if (comingSoon()) {
                        <!-- Ücretli abonelik henüz açılmadı (backend paymentsEnabled: false): tutar ve iletişim bağlantısı yok, deneme açık. -->
                        <p class="m-0 mt-5 public-plan-price public-plan-price--text text-surface-900 dark:text-surface-0" data-price-coming-soon>{{ comingSoonText }}</p>
                        <p class="m-0 mt-1 min-h-5 text-sm text-muted-color">Şimdilik ödeme alınmıyor</p>
                    } @else if (card.price) {
                        <!-- Tutar, "+ KDV" ve dönem tek satır; kırılmaz (2026-11-29). -->
                        <p class="public-plan-price-line m-0 mt-5 flex items-baseline gap-x-1.5 whitespace-nowrap" data-plan-price>
                            <span class="public-plan-price text-surface-900 dark:text-surface-0">{{ card.price.amount }}</span>
                            <span class="text-base text-surface-600 dark:text-surface-300">
                                <small class="text-sm font-medium" data-plan-vat>{{ vatSuffix() }}</small> {{ card.price.unit }}
                            </span>
                        </p>
                        <p class="m-0 mt-1 min-h-5 text-sm text-muted-color">{{ card.price.note }}</p>
                    } @else {
                        <p class="m-0 mt-5">
                            <a [routerLink]="paths.contact" class="public-plan-price public-plan-price--text public-brand-link" data-price-on-request>{{ onRequestText }}</a>
                        </p>
                        <p class="m-0 mt-1 min-h-5"></p>
                    }

                    <div class="mt-5 border-t border-[var(--public-border)] pt-5">
                        @if (card.userLimit) {
                            <p class="m-0 mb-4 flex items-start gap-2.5 text-sm font-semibold text-surface-800 dark:text-surface-100">
                                <i class="pi pi-users mt-0.5 shrink-0 text-[var(--public-accent)]" aria-hidden="true"></i>
                                <span>{{ card.userLimit }}</span>
                            </p>
                        }
                        <p class="m-0 text-sm font-semibold text-surface-900 dark:text-surface-0" data-plan-lead>{{ card.features.lead }}</p>
                        <ul class="m-0 mt-2.5 list-none space-y-2.5 p-0">
                            @for (item of card.features.items; track item.label) {
                                <li class="flex items-start gap-2.5 text-sm text-surface-700 dark:text-surface-200">
                                    <i class="pi pi-check mt-0.5 shrink-0 text-[var(--public-accent)]" aria-hidden="true"></i>
                                    <span>
                                        {{ item.label }}
                                        @if (item.badge) {
                                            <span class="public-plan-badge ml-1 align-middle" data-row-badge>{{ item.badge }}</span>
                                        }
                                    </span>
                                </li>
                            }
                        </ul>
                    </div>

                    <div class="mt-auto pt-6">
                        <a
                            routerLink="/auth/signup"
                            [queryParams]="{ plan: card.def.slug }"
                            class="public-btn w-full"
                            [class.public-btn-primary]="card.def.recommended"
                            [class.public-btn-secondary]="!card.def.recommended"
                            [attr.aria-label]="card.def.title + ' paketini ücretsiz deneyin'"
                            >Ücretsiz dene</a
                        >
                        <p class="m-0 mt-3 text-center text-sm text-muted-color">{{ card.def.trialDays }} gün ücretsiz · kart gerekmez</p>
                    </div>
                </li>
            }
            <li class="public-card public-plan-card public-plan-card--custom ps-tone-sun flex flex-col p-6 md:p-7" data-plan="custom">
                <h3 class="m-0 text-xl font-semibold text-surface-900 dark:text-surface-0">{{ custom.title }}</h3>
                <p class="m-0 mt-2 text-sm leading-relaxed text-surface-700 md:min-h-[2.75rem] dark:text-surface-200" data-plan-audience>
                    <span class="font-semibold text-surface-900 dark:text-surface-0">Kimin için:</span> {{ customAudience() }}
                </p>
                <p class="m-0 mt-5 public-plan-price public-plan-price--text text-surface-900 dark:text-surface-0">Teklif üzerine</p>
                <p class="m-0 mt-1 min-h-5 text-sm text-surface-700 dark:text-surface-200">İhtiyacınıza göre fiyatlandırılır</p>

                <div class="public-plan-card-custom-rule mt-5 border-t pt-5">
                    <p class="m-0 text-sm font-semibold text-surface-900 dark:text-surface-0" data-plan-lead>{{ custom.lead }}</p>
                    <ul class="m-0 mt-2.5 list-none space-y-2.5 p-0">
                        @for (item of custom.items; track item) {
                            <li class="flex items-start gap-2.5 text-sm text-surface-800 dark:text-surface-100">
                                <i class="pi pi-check mt-0.5 shrink-0 public-plan-card-custom-tick" aria-hidden="true"></i>
                                <span>{{ item }}</span>
                            </li>
                        }
                    </ul>
                </div>

                <div class="mt-auto pt-6">
                    <a [href]="quoteWhatsAppUrl" target="_blank" rel="noopener" class="public-btn public-btn-primary w-full" data-custom-quote>
                        <i class="pi pi-whatsapp" aria-hidden="true"></i>Teklif alın
                    </a>
                    <p class="m-0 mt-3 text-center text-sm text-surface-700 dark:text-surface-200">
                        ya da <a [href]="quoteMailUrl" class="font-semibold underline underline-offset-2" data-custom-mail>{{ contactEmail }}</a>
                    </p>
                </div>
            </li>
        </ul>
    `
})
export class PublicPlanCardsComponent {
    readonly plans = input<readonly PricingPlanDef[]>(PRICING_PLAN_DEFS);
    readonly featureRows = input<readonly PricingFeatureRowDef[]>(PRICING_FEATURE_ROWS);
    /** Backend paket kataloğu durumu (`PublicPlanCatalogService.state`). */
    readonly pricing = input<PricingCatalogState>({ status: 'loading' });

    readonly paths = PUBLIC_PATHS;
    readonly onRequestText = PRICING_ON_REQUEST_TEXT;
    readonly comingSoonText = PRICING_COMING_SOON_TEXT;
    /** Ücretli abonelik henüz açılmadı: tutar ve dönem anahtarı yerine "Fiyatlar yakında". */
    readonly comingSoon = computed(() => pricesComingSoon(this.pricing()));
    /** Paketler sayfasında Aylık/Yıllık anahtarı (BILL-001); ana sayfa yalnız aylık gösterir. */
    readonly periodToggle = input(false);
    readonly period = signal<PricingBillingPeriod>('monthly');
    readonly periodOptions: readonly { readonly value: PricingBillingPeriod; readonly label: string }[] = [
        { value: 'monthly', label: 'Aylık' },
        { value: 'yearly', label: 'Yıllık' }
    ];

    private readonly catalog = computed(() => {
        const state = this.pricing();

        return state.status === 'ready' ? state.catalog : null;
    });

    readonly vatSuffix = computed(() => {
        const catalog = this.catalog();

        return catalog ? pricingVatSuffix(catalog) : '';
    });

    readonly custom = PRICING_CUSTOM_SOLUTIONS;
    /** Kullanıcı sayısı en büyük paketin katalogdaki sınırından ("16 ve üzeri kullanıcı"). */
    readonly customAudience = computed(() => customSolutionsAudience(this.pricing(), this.plans()));
    readonly contactEmail = VETINITY_CONTACT_EMAIL;
    readonly quoteWhatsAppUrl = `${VETINITY_SUPPORT_WHATSAPP_URL}?text=${encodeURIComponent(PRICING_CUSTOM_SOLUTIONS.whatsAppText)}`;
    readonly quoteMailUrl = `mailto:${VETINITY_CONTACT_EMAIL}?subject=${encodeURIComponent(PRICING_CUSTOM_SOLUTIONS.emailSubject)}`;

    /** Yıllık anahtarı yalnız katalogda yıllık tutar varken çizilir. */
    readonly hasYearly = computed(() => this.catalog()?.plans.some((p) => p.yearlyPriceTry != null) ?? false);

    readonly yearlyOfferLabel = computed(() => {
        const catalog = this.catalog();

        return catalog ? yearlyOfferText(catalog.yearlyBilledMonths) : null;
    });

    readonly cards = computed<readonly PlanCardVm[]>(() => {
        const state = this.pricing();
        const period = this.periodToggle() && this.hasYearly() ? this.period() : 'monthly';

        return this.plans().map((def) => {
            const offer = planOffer(state, def);

            return {
                def,
                price: planPriceView(offer, this.catalog(), period),
                userLimit: formatUserLimit(offer?.maxUsers ?? null),
                features: planCardFeatures(def.slug, this.featureRows(), this.plans())
            };
        });
    });
}
