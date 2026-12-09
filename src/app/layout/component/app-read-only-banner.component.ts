import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '@/app/core/auth/auth.service';
import { supportWhatsAppUrl } from '@/app/core/support/vetinity-support.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';

@Component({
    selector: 'app-read-only-banner',
    standalone: true,
    imports: [CommonModule, RouterLink, ButtonModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (ctx.accessState(); as a) {
            @if (a.isReadOnly) {
                <div class="mx-4 mt-4 mb-0 p-4 rounded-border border-l-4 border-amber-500 bg-amber-50 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60" role="status" data-testid="read-only-banner">
                    <div class="flex flex-col lg:flex-row lg:flex-wrap lg:items-center lg:justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <div class="font-semibold text-amber-950 dark:text-amber-100">Salt okunur mod</div>
                            <p class="m-0 mt-1 text-sm text-color">
                                @if (detailLine(); as line) {
                                    {{ line }}
                                }
                            </p>
                            <!-- Ücretli abonelik henüz açılmadı: ödeme yerine "yakında"; abonelik sayfasında aynı bilgi kartta yazar. -->
                            @if (paymentsComingSoon() && !onSubscriptionPage()) {
                                <p class="m-0 mt-1 text-sm text-color" data-testid="read-only-coming-soon">Ücretli abonelik yakında açılacak; şimdilik ödeme alınmıyor. Sorunuz için WhatsApp destek hattından bize yazın.</p>
                            }
                        </div>
                        @if (showBannerSubscriptionLinks()) {
                            <div class="flex flex-wrap gap-2 shrink-0">
                                <a routerLink="/panel/settings/subscription" pButton type="button" class="p-button-sm"><i class="pi pi-wallet"></i>Aboneliği görüntüle</a>
                                @if (paymentsComingSoon()) {
                                    <a [href]="supportUrl()" target="_blank" rel="noopener" pButton type="button" severity="secondary" class="p-button-sm" data-testid="read-only-support-link"><i class="pi pi-whatsapp"></i>WhatsApp destek</a>
                                } @else {
                                    <a routerLink="/panel/settings/subscription" pButton type="button" severity="secondary" class="p-button-sm"><i class="pi pi-cog"></i>Paketinizi yönetin</a>
                                }
                            </div>
                        }
                    </div>
                </div>
            }
        }
    `
})
export class AppReadOnlyBannerComponent {
    readonly ctx = inject(TenantReadOnlyContextService);
    private readonly router = inject(Router);
    private readonly auth = inject(AuthService);

    /** Bant layout'ta kalır; `router.url` sinyal olmadığı için adres gezinmede ayrıca izlenir. */
    private readonly url = signal(this.router.url);

    readonly onSubscriptionPage = computed(() => this.url().includes('/panel/settings/subscription'));

    readonly showBannerSubscriptionLinks = computed(() => this.ctx.showReadOnlyBannerSubscriptionActions() && !this.onSubscriptionPage());

    /**
     * Ücretli abonelik henüz açılmadı (bu oturumda yüklenen abonelik özetinden): "Paketinizi yönetin" yerine WhatsApp destek ve
     * "yakında" satırı. Özet yüklenmediyse bugünkü bant kalır.
     */
    readonly paymentsComingSoon = this.ctx.paymentsComingSoon;
    /** Menüdeki "WhatsApp destek" ile aynı adres. */
    readonly supportUrl = computed(() => supportWhatsAppUrl(this.auth.activeClinicLabel()));

    constructor() {
        this.router.events
            .pipe(
                filter((event): event is NavigationEnd => event instanceof NavigationEnd),
                takeUntilDestroyed(inject(DestroyRef))
            )
            .subscribe((event) => this.url.set(event.urlAfterRedirects));
    }

    /** Öncelik: backend `message`; yoksa rol bazlı sabit metin. */
    detailLine(): string | null {
        const a = this.ctx.accessState();

        if (!a?.isReadOnly) {
            return null;
        }

        const custom = a.message?.trim();

        if (custom) {
            return custom;
        }

        if (this.ctx.showReadOnlyBannerSubscriptionActions()) {
            return 'Deneme süreniz sona ermiş veya hesabınız yazma için kapalı. Verileri görüntüleyebilirsiniz; yazma işlemleri devre dışıdır. Aboneliği görüntüleyerek paket seçeneklerinizi inceleyin.';
        }

        return 'Bu işletme şu anda salt okunur moddadır; yeni kayıt veya düzenleme yapılamaz. Devam etmek için işletme yöneticinizin aboneliği güncellemesi gerekir.';
    }
}
