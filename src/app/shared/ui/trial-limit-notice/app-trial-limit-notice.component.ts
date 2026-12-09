import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { SUBSCRIPTIONS_MANAGE_CLAIM, SUBSCRIPTIONS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { SUBSCRIPTION_ROUTE } from '@/app/core/routing/panel-navigation';
import { supportWhatsAppUrl } from '@/app/core/support/vetinity-support.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { TRIAL_LIMIT_ACTION_LABEL } from '@/app/shared/utils/api-error.utils';

/**
 * Deneme (trial) kısıtı uyarısı — `docs/TRIAL_LIMITS_API_CONTRACT.md` §5: sunucunun `detail` metni ve "Aboneliğe geç" bağlantısı.
 * Abonelik sayfasına erişimi olmayan rol için bağlantı yerine yöneticiye yönlendirme metni gösterilir (salt okunur banner ile aynı kural).
 * Ücretli abonelik henüz açılmamışken (bu oturumda yüklenen abonelik özetinden, `paymentsComingSoon`) her rolde "yakında" notu ve
 * menüdeki WhatsApp destek adresine "Bize yazın" bağlantısı.
 */
@Component({
    selector: 'app-trial-limit-notice',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink],
    template: `
        <div class="mb-4 rounded-border border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700 dark:bg-amber-950/40" role="alert" data-testid="trial-limit-notice">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <i class="pi pi-lock text-amber-700 dark:text-amber-300" aria-hidden="true"></i>
                <span class="text-surface-900 dark:text-surface-0 font-medium m-0">{{ message() }}</span>
                @if (paymentsComingSoon()) {
                    <span class="text-muted-color" data-testid="trial-limit-coming-soon">Ücretli abonelik yakında açılacak.</span>
                    <a [href]="supportUrl()" target="_blank" rel="noopener" class="text-primary font-medium no-underline whitespace-nowrap" data-testid="trial-limit-support-link">
                        Bize yazın <i class="pi pi-whatsapp text-xs" aria-hidden="true"></i>
                    </a>
                } @else if (canOpenSubscription()) {
                    <a [routerLink]="subscriptionRoute" class="text-primary font-medium no-underline whitespace-nowrap" data-testid="trial-limit-subscription-link">
                        {{ actionLabel }} <i class="pi pi-arrow-right text-xs" aria-hidden="true"></i>
                    </a>
                } @else {
                    <span class="text-muted-color">Abonelik için kurum yöneticinize başvurun.</span>
                }
            </div>
        </div>
    `
})
export class AppTrialLimitNoticeComponent {
    private readonly auth = inject(AuthService);

    readonly message = input.required<string>();

    protected readonly subscriptionRoute = SUBSCRIPTION_ROUTE;
    protected readonly actionLabel = TRIAL_LIMIT_ACTION_LABEL;
    protected readonly paymentsComingSoon = inject(TenantReadOnlyContextService).paymentsComingSoon;
    /** Menüdeki "WhatsApp destek" ile aynı adres. */
    protected readonly supportUrl = computed(() => supportWhatsAppUrl(this.auth.activeClinicLabel()));

    protected readonly canOpenSubscription = computed(
        () => this.auth.hasOperationClaim(SUBSCRIPTIONS_READ_CLAIM) || this.auth.hasOperationClaim(SUBSCRIPTIONS_MANAGE_CLAIM)
    );
}
