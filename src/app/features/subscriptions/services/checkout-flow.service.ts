import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, forkJoin, map, Observable, of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { SUBSCRIPTIONS_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type {
    PendingPlanChangeVm,
    SubscriptionBillingPeriod,
    SubscriptionCheckoutSessionVm,
    SubscriptionPlanFitVm,
    SubscriptionPlanVm,
    SubscriptionSummaryVm
} from '@/app/entities/subscription/models/subscription-vm.model';
import type { SubscriptionSummaryRequestOptions } from '@/app/entities/subscription/services/subscriptions.service';
import { CheckoutAlreadyPaidError, PlanLimitsExceededError } from '@/app/entities/subscription/services/subscription-checkout.errors';
import { paymentsComingSoon } from '@/app/entities/subscription/utils/pricing-plan.utils';
import { subscriptionPlanLabel } from '@/app/entities/subscription/utils/subscription-plan.utils';
import { SubscriptionsService } from '@/app/entities/subscription/services/subscriptions.service';
import { CheckoutReturnVerificationService, type CheckoutReturnVerificationHost } from '@/app/features/subscriptions/services/checkout-return-verification.service';
import { isActiveTrialingSubscription, isExpiredReadOnlySubscription } from '@/app/features/subscriptions/utils/subscription-access.utils';
import { canChooseBillingPeriod } from '@/app/features/subscriptions/utils/subscription-billing-period.utils';
import { hasSubscriptionCheckoutReturnQuery, parseSubscriptionCheckoutReturn, type ParsedSubscriptionCheckoutReturn } from '@/app/features/subscriptions/utils/subscription-checkout-return.utils';
import {
    clearStoredCheckoutSessionId,
    consumeExpectingHostedCheckoutReturn,
    markExpectingHostedCheckoutReturn,
    readStoredCheckoutSessionId,
    writeStoredCheckoutSessionId
} from '@/app/features/subscriptions/utils/subscription-checkout-storage.utils';
import { hasOpenCheckoutForPlan, isDowngradePlan } from '@/app/features/subscriptions/utils/subscription-plan-change.utils';
import type { PlanFitMode } from '@/app/features/subscriptions/utils/subscription-plan-fit.utils';

/**
 * Abonelik sayfasının durumu ve ödeme akışı: özet yükleme, plan eylemi, hosted checkout, ödeme dönüşünün işlenmesi.
 * Dönüş sonrası doğrulama turları `CheckoutReturnVerificationService`'te; ikisi de sayfa bileşeninde sağlanır (`providers`).
 */
@Injectable()
export class CheckoutFlowService {
    private readonly subscriptions = inject(SubscriptionsService);
    private readonly tenantReadOnlyContext = inject(TenantReadOnlyContextService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly auth = inject(AuthService);
    private readonly returnVerification = inject(CheckoutReturnVerificationService);

    /** Doğrulama turları özeti ve checkout oturumunu bu servisin durumuna yazar. */
    private readonly verificationHost: CheckoutReturnVerificationHost = {
        fetchSnapshot: (sessionId) =>
            forkJoin([this.subscriptions.getCheckout(sessionId), this.subscriptions.getSubscriptionSummary({ bustCache: true }), this.pendingPlanChangeObservable({ bustCache: true })]).pipe(
                map(([session, data, pending]) => [session, this.mergeSummaryWithPending(data, pending)] as const)
            ),
        applySummary: (summary) => this.applySummary(summary),
        setCheckoutSession: (session) => this.checkoutSession.set(session)
    };

    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly summary = signal<SubscriptionSummaryVm | null>(null);
    readonly checkoutSession = signal<SubscriptionCheckoutSessionVm | null>(null);
    readonly checkoutLoading = signal(false);
    readonly checkoutError = signal<string | null>(null);
    readonly planActionLoadingCode = signal<string | null>(null);
    readonly schedulingDowngradeCode = signal<string | null>(null);
    readonly finalizing = signal(false);
    readonly finalizeError = signal<string | null>(null);
    readonly planActionError = signal<string | null>(null);
    readonly planActionInfo = signal<string | null>(null);
    /** Paket değişimi hedef pakete sığmadı (ADR-035 2026-11-08): ekran sınırları, sayıları ve yapılacakları gösterir. */
    readonly planFitBlock = signal<{ readonly fit: SubscriptionPlanFitVm; readonly mode: PlanFitMode } | null>(null);
    readonly pendingCancelLoading = signal(false);
    readonly pendingCancelError = signal<string | null>(null);
    readonly returnBanner = this.returnVerification.returnBanner;
    readonly postCheckoutSyncing = this.returnVerification.postCheckoutSyncing;
    /** Ödeme dönüşü sonrası anlık faz: processing öncelikli, sonra banner şiddeti. */
    readonly postCheckoutPhase = this.returnVerification.postCheckoutPhase;
    /** Uyarı banner’ındaki “Durumu yenile” — tam sayfa loading olmadan özet + checkout yeniler. */
    readonly subscriptionRefreshLoading = signal(false);
    /** Plan kartları ve yenileme ödemesi için seçilen dönem (BILL-001); özet yüklenince mevcut döneme döner. */
    readonly selectedBillingPeriod = signal<SubscriptionBillingPeriod>('Monthly');

    /** Plan değişikliği, ödeme veya doğrulama sürüyor: plan ve ödeme düğmeleri kapalı. */
    readonly planActionsBusy = computed(() => this.planActionLoadingCode() !== null || this.schedulingDowngradeCode() !== null || this.finalizing() || this.postCheckoutSyncing());

    /** Hosted checkout / plan aksiyonu kromu — yalnızca yönetim yetkisi olan kullanıcıya gösterilir. */
    readonly showManageFlowChrome = computed(() => {
        const s = this.summary();

        return !!s && this.canManageSubscriptionOperations(s);
    });

    /**
     * Checkout kartı: dönem sonu düşürme beklerken boş “oturum yok” göstermemek için gizlenir (ödeme yok). Salt okunur/yenileme gerekli
     * durumda her zaman gösterilir. Ücretli abonelik henüz açılmamışken (`paymentsComingSoon`) hiç gösterilmez; plan eyleminin hatası
     * plan kartının altında yazar.
     */
    readonly showSubscriptionCheckoutCard = computed(() => {
        const s = this.summary();

        if (!s || !this.canManageSubscriptionOperations(s) || paymentsComingSoon(s)) {
            return false;
        }

        if (isExpiredReadOnlySubscription(s)) {
            return true;
        }

        if (this.checkoutLoading() || this.checkoutError() != null || this.checkoutSession() != null) {
            return true;
        }

        if (s.pendingPlanChange?.changeType === 'downgrade') {
            return false;
        }

        return true;
    });

    /**
     * Özet `canManageSubscription` + JWT `Subscriptions.Manage` — paket değişimi, checkout, bekleyen plan iptali.
     */
    canManageSubscriptionOperations(s: SubscriptionSummaryVm): boolean {
        return !!s.canManageSubscription && this.auth.hasOperationClaim(SUBSCRIPTIONS_MANAGE_CLAIM);
    }

    /** Sayfa açılışı: özet yüklenir; ödeme dönüşüyse (query veya hosted’dan dönüş) dönüş işlenir. */
    start(): void {
        const params = this.route.snapshot.queryParamMap;
        const storedId = readStoredCheckoutSessionId();
        const expectingHostedReturn = consumeExpectingHostedCheckoutReturn();
        const returnQueryPresent = hasSubscriptionCheckoutReturnQuery(params);
        const parsedReturn = parseSubscriptionCheckoutReturn(params, storedId);

        /** Query (iyzico token vb.) veya hosted’a gidip dönüş: oturum id sessionStorage’da. */
        const hostedCheckoutEntry = returnQueryPresent || (expectingHostedReturn && !!storedId);

        if (returnQueryPresent) {
            void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
        }

        const sessionForSync = (parsedReturn.sessionId?.trim() || storedId?.trim()) ?? '';
        const shouldStartProcessingEarly = hostedCheckoutEntry && parsedReturn.outcome === 'success' && !!sessionForSync;

        if (shouldStartProcessingEarly) {
            this.postCheckoutSyncing.set(true);
        }

        this.reload(
            () => {
                if (hostedCheckoutEntry) {
                    this.handleCheckoutReturn(parsedReturn);
                } else if (storedId) {
                    this.restoreOpenCheckout(storedId);
                }
            },
            { bustSummaryCache: hostedCheckoutEntry }
        );
    }

    /**
     * Ödeme sayfasından dönüş işareti olmadan (ör. tarayıcının geri tuşu) gelindiyse saklanan oturum gösterilir; kapanmışsa
     * bırakılır. Ödemesi alınmışsa backend bunu sonraki başlatmada ya da arka plan uzlaştırmasında işler.
     */
    private restoreOpenCheckout(sessionId: string): void {
        this.subscriptions.getCheckout(sessionId).subscribe({
            next: (session) => {
                if (session.canContinue) {
                    this.checkoutSession.set(session);
                } else {
                    clearStoredCheckoutSessionId();
                }
            },
            error: () => clearStoredCheckoutSessionId()
        });
    }

    reload(onComplete?: () => void, options?: { readonly bustSummaryCache?: boolean }): void {
        this.loading.set(true);
        this.error.set(null);
        const bust = !!options?.bustSummaryCache;

        forkJoin([this.subscriptions.getSubscriptionSummary({ bustCache: bust }), this.pendingPlanChangeObservable({ bustCache: bust })]).subscribe({
            next: ([data, pending]) => {
                const merged = { ...data, pendingPlanChange: pending };

                this.summary.set(merged);
                this.selectedBillingPeriod.set(merged.billingPeriod);
                this.tenantReadOnlyContext.applySummary(merged);
                this.finalizeError.set(null);
                this.planActionError.set(null);
                this.pendingCancelError.set(null);
                this.loading.set(false);
                onComplete?.();
            },
            error: (e: unknown) => {
                this.summary.set(null);
                this.error.set(e instanceof Error ? e.message : 'Abonelik özeti alınamadı.');
                this.loading.set(false);
                onComplete?.();
            }
        });
    }

    /**
     * Tam sayfa loading açmadan abonelik özetini ve (varsa) checkout oturumunu yeniler.
     * Uyarı / zaman aşımı banner’larındaki “Durumu yenile” için.
     */
    refreshSubscriptionSnapshot(): void {
        this.subscriptionRefreshLoading.set(true);
        this.planActionError.set(null);
        const sessionId = this.checkoutSession()?.checkoutSessionId?.trim() ?? readStoredCheckoutSessionId()?.trim() ?? null;

        const done = (e: unknown) => {
            this.subscriptionRefreshLoading.set(false);
            this.planActionError.set(e instanceof Error ? e.message : 'Durum yenilenemedi.');
        };

        if (sessionId) {
            forkJoin([this.subscriptions.getSubscriptionSummary({ bustCache: true }), this.pendingPlanChangeObservable({ bustCache: true }), this.subscriptions.getCheckout(sessionId)]).subscribe({
                next: ([data, pending, session]) => {
                    this.applySummary(this.mergeSummaryWithPending(data, pending));
                    this.checkoutSession.set(session);
                    this.subscriptionRefreshLoading.set(false);
                },
                error: done
            });
        } else {
            forkJoin([this.subscriptions.getSubscriptionSummary({ bustCache: true }), this.pendingPlanChangeObservable({ bustCache: true })]).subscribe({
                next: ([data, pending]) => {
                    this.applySummary(this.mergeSummaryWithPending(data, pending));
                    this.subscriptionRefreshLoading.set(false);
                },
                error: done
            });
        }
    }

    onPlanAction(plan: SubscriptionPlanVm): void {
        const summary = this.summary();

        if (!summary) {
            return;
        }

        if (!this.canManageSubscriptionOperations(summary)) {
            return;
        }

        this.planActionError.set(null);
        this.planActionInfo.set(null);
        this.planFitBlock.set(null);

        // Ödeme kapalıyken açık ödeme oturumuna devam edilmez (kart yalnız ödemesiz paket değişikliğini sunar).
        if (!paymentsComingSoon(summary) && hasOpenCheckoutForPlan(plan, this.checkoutSession(), this.selectedBillingPeriod())) {
            if (this.checkoutSession()?.checkoutUrl?.trim()) {
                this.continueCheckout();

                return;
            }

            this.refreshCheckout();

            return;
        }

        if (isExpiredReadOnlySubscription(summary)) {
            this.startCheckout(plan.code);

            return;
        }

        if (isDowngradePlan(plan, summary)) {
            this.scheduleDowngrade(plan.code);

            return;
        }

        this.startCheckout(plan.code);
    }

    /**
     * Açık oturumun ödeme sayfasına doğrudan gidilmez: sağlayıcı sayfayı (iyzico'da vazgeçme ya da başarısız deneme sonrası)
     * bildirmeden geçersiz kılmış olabilir. Backend'e aynı hedefle yeniden başlatma sorulur; sayfa hâlâ ödenebiliyorsa aynı
     * oturumu, değilse yenisini döner ve oraya gidilir.
     */
    continueCheckout(): void {
        const session = this.checkoutSession();
        const target = session?.targetPlanCode?.trim();

        if (!session || !target) {
            return;
        }

        this.startCheckout(target, { billingPeriod: session.billingPeriod, continueToProvider: true });
    }

    private goToHostedCheckout(checkoutUrl: string): void {
        const id = this.checkoutSession()?.checkoutSessionId?.trim();

        if (id) {
            writeStoredCheckoutSessionId(id);
            markExpectingHostedCheckoutReturn();
        }

        window.location.assign(checkoutUrl.trim());
    }

    retryCheckout(): void {
        if (this.checkoutSession()?.checkoutSessionId) {
            this.refreshCheckout();
        }
    }

    refreshCheckout(): void {
        const sessionId = this.checkoutSession()?.checkoutSessionId;

        if (!sessionId) {
            return;
        }

        this.checkoutLoading.set(true);
        this.checkoutError.set(null);
        this.subscriptions.getCheckout(sessionId).subscribe({
            next: (session) => {
                this.checkoutSession.set(session);
                this.checkoutLoading.set(false);
            },
            error: (e: unknown) => {
                this.checkoutError.set(e instanceof Error ? e.message : 'Ödeme durumu yüklenemedi.');
                this.checkoutLoading.set(false);
            }
        });
    }

    finalizeCheckout(): void {
        const sessionId = this.checkoutSession()?.checkoutSessionId;

        if (!sessionId) {
            return;
        }

        const s = this.summary();

        if (!s || !this.canManageSubscriptionOperations(s)) {
            return;
        }

        this.finalizing.set(true);
        this.finalizeError.set(null);
        this.subscriptions.finalizeCheckout(sessionId).subscribe({
            next: (session) => {
                this.checkoutSession.set(session);
                this.finalizing.set(false);
                clearStoredCheckoutSessionId();
                this.reload();
            },
            error: (e: unknown) => {
                this.finalizing.set(false);
                this.finalizeError.set(e instanceof Error ? e.message : 'Aktivasyon tamamlanamadı.');
            }
        });
    }

    startPaymentForCurrentPlan(): void {
        const summary = this.summary();
        const planCode = summary?.planCode?.trim();

        if (!summary || !planCode || !this.canManageSubscriptionOperations(summary)) {
            return;
        }

        this.startCheckout(planCode);
    }

    cancelPendingPlanChange(): void {
        const s = this.summary();

        if (!s || !this.canManageSubscriptionOperations(s)) {
            return;
        }

        this.pendingCancelLoading.set(true);
        this.pendingCancelError.set(null);
        this.planActionInfo.set(null);
        this.subscriptions.cancelPendingPlanChange().subscribe({
            next: () => {
                this.pendingCancelLoading.set(false);
                this.reload(() => this.planActionInfo.set('Bekleyen plan değişikliği iptal edildi.'));
            },
            error: (e: unknown) => {
                this.pendingCancelLoading.set(false);
                this.pendingCancelError.set(e instanceof Error ? e.message : 'Bekleyen plan değişikliği iptal edilemedi.');
            }
        });
    }

    private startCheckout(targetPlanCode: string, options: { billingPeriod?: SubscriptionBillingPeriod; continueToProvider?: boolean } = {}): void {
        const sum = this.summary();

        if (!sum || !this.canManageSubscriptionOperations(sum)) {
            return;
        }

        this.planActionLoadingCode.set(targetPlanCode);
        this.checkoutLoading.set(true);
        this.checkoutError.set(null);
        this.finalizeError.set(null);
        this.planActionError.set(null);
        this.planActionInfo.set(null);
        this.planFitBlock.set(null);
        // Dönem seçilemiyorsa (deneme, etkin yıllık dönem) backend mevcut dönemi kullanır; açık oturuma devamda oturumun dönemi.
        const billingPeriod = options.billingPeriod ?? (canChooseBillingPeriod(sum) ? this.selectedBillingPeriod() : undefined);

        this.subscriptions.startCheckout(targetPlanCode, billingPeriod).subscribe({
            next: (session) => {
                // Denemede ya da ücretsiz dönemde paket ödemesiz değişti, oturum açılmadı: özet (ve paket özellikleri) yenilenir.
                if (session.trialPlanChangeApplied) {
                    this.planActionLoadingCode.set(null);
                    this.checkoutLoading.set(false);
                    this.checkoutSession.set(null);
                    this.reload(() => this.planActionInfo.set(`${subscriptionPlanLabel(targetPlanCode, null)} paketine geçildi.`), { bustSummaryCache: true });

                    return;
                }

                this.checkoutSession.set(session);
                const url = session.checkoutUrl?.trim();

                if (url) {
                    writeStoredCheckoutSessionId(session.checkoutSessionId);
                }

                this.planActionLoadingCode.set(null);
                this.checkoutLoading.set(false);

                if (url && options.continueToProvider) {
                    this.goToHostedCheckout(url);
                }
            },
            error: (e: unknown) => {
                this.planActionLoadingCode.set(null);
                this.checkoutLoading.set(false);

                // Önceki ödeme sağlayıcıda alınmış ve backend onu aboneliğe işledi: hata değil; oturum bırakılır, özet yenilenir.
                if (e instanceof CheckoutAlreadyPaidError) {
                    clearStoredCheckoutSessionId();
                    this.checkoutSession.set(null);
                    this.reload(() => this.planActionInfo.set(e.message), { bustSummaryCache: true });

                    return;
                }

                if (e instanceof PlanLimitsExceededError) {
                    this.planFitBlock.set({ fit: e.fit, mode: 'change' });

                    return;
                }

                const message = e instanceof Error ? e.message : 'Ödeme işlemi başlatılamadı.';

                this.checkoutError.set(message);
                this.planActionError.set(message);
            }
        });
    }

    private scheduleDowngrade(targetPlanCode: string): void {
        const sum = this.summary();

        if (!sum || !this.canManageSubscriptionOperations(sum)) {
            return;
        }

        this.schedulingDowngradeCode.set(targetPlanCode);
        this.planActionError.set(null);
        this.planActionInfo.set(null);
        this.planFitBlock.set(null);
        this.subscriptions.scheduleDowngrade(targetPlanCode).subscribe({
            next: () => {
                this.schedulingDowngradeCode.set(null);
                this.checkoutSession.set(null);
                this.reload(() => this.planActionInfo.set(isActiveTrialingSubscription(sum) ? 'Plan değişikliği deneme bitimine planlandı.' : 'Paket düşürme dönem sonuna planlandı.'));
            },
            error: (e: unknown) => {
                this.schedulingDowngradeCode.set(null);

                if (e instanceof PlanLimitsExceededError) {
                    this.planFitBlock.set({ fit: e.fit, mode: 'downgrade' });

                    return;
                }

                this.planActionError.set(e instanceof Error ? e.message : 'Paket düşürme planlanamadı.');
            }
        });
    }

    private handleCheckoutReturn(parsed: ParsedSubscriptionCheckoutReturn): void {
        this.returnBanner.set(null);

        if (parsed.outcome === 'cancel') {
            this.returnBanner.set({
                severity: 'warn',
                title: 'Ödeme sayfasından ayrıldınız veya işlemi iptal ettiniz.',
                detail: 'Ödeme alınmadı. Ödemeyi yeniden başlatabilirsiniz.'
            });
            const sessionId = parsed.sessionId ?? readStoredCheckoutSessionId();

            if (sessionId) {
                this.closeCancelledCheckout(sessionId);
            }

            return;
        }

        if (parsed.outcome === 'success') {
            const sessionId = parsed.sessionId ?? readStoredCheckoutSessionId();

            if (!sessionId) {
                this.returnBanner.set({
                    severity: 'warn',
                    title: 'Ödeme dönüşü algılandı ancak işlem bilgisi bulunamadı.',
                    detail: 'Plan değişikliğini bu sayfadan yeniden başlatabilirsiniz.',
                    showRefreshCta: true
                });

                return;
            }

            this.returnVerification.verify(sessionId, this.verificationHost);
        }
    }

    /**
     * Sağlayıcı vazgeçilen ödeme sayfasının token'ını geçersiz kılar; oturum açık kalırsa sonraki başlatma aynı ölü sayfaya
     * gider. Oturum backend'de kapatılır, sayfadaki ve saklanan oturum bırakılır; kapatma başarısız olsa da bırakılır
     * (backend süre dolunca kendisi kapatır).
     */
    private closeCancelledCheckout(sessionId: string): void {
        this.checkoutLoading.set(true);
        this.subscriptions
            .cancelCheckout(sessionId)
            .pipe(finalize(() => this.checkoutLoading.set(false)))
            .subscribe({ error: () => undefined });
        clearStoredCheckoutSessionId();
        this.checkoutSession.set(null);
    }


    private pendingPlanChangeObservable(options?: SubscriptionSummaryRequestOptions): Observable<PendingPlanChangeVm | null> {
        return this.auth.hasOperationClaim(SUBSCRIPTIONS_MANAGE_CLAIM) ? this.subscriptions.getPendingPlanChange(options) : of(null);
    }

    private mergeSummaryWithPending(data: SubscriptionSummaryVm, pending: PendingPlanChangeVm | null): SubscriptionSummaryVm {
        return { ...data, pendingPlanChange: pending };
    }

    private applySummary(summary: SubscriptionSummaryVm): void {
        this.summary.set(summary);
        this.tenantReadOnlyContext.applySummary(summary);
    }
}
