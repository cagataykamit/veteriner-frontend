import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CHARGES_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import type { ClientBalanceVm } from '@/app/entities/client/models/client-balance-vm.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { formatMoney } from '@/app/shared/utils/money.utils';

/**
 * Kapanış adımlarında (taburcu, "Gelişi tamamla") müşterinin açık borcu varsa kısa not (süreç denetimi 40): ödeme alınmadan
 * kapatma fark edilsin. Tutar sunucudaki müşteri bakiyesinden; `Charges.Read` yoksa, borç yoksa ya da yüklenemezse hiçbir şey çizmez.
 */
@Component({
    selector: 'app-client-open-balance-notice',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (outstanding(); as o) {
            <p class="m-0 text-sm text-amber-800 dark:text-amber-200" role="status" data-testid="client-open-balance-notice">
                <i class="pi pi-wallet mr-1" aria-hidden="true"></i>Müşterinin {{ o }} açık borcu var.{{ hint() ? ' ' + hint() : '' }}
            </p>
        }
    `
})
export class ClientOpenBalanceNoticeComponent {
    readonly clientId = input<string | null | undefined>(null);
    /** Borcun yanında ne yapılabileceği, ör. "Taburcudan önce ödemeyi alabilirsiniz." */
    readonly hint = input('');

    private readonly clients = inject(ClientsService);
    private readonly canReadCharges = inject(AuthService).hasOperationClaim(CHARGES_READ_CLAIM);

    private readonly balance = toSignal(
        toObservable(this.clientId).pipe(
            switchMap((id) => (id?.trim() && this.canReadCharges ? this.clients.getClientBalance(id.trim()).pipe(catchError(() => of(null))) : of<ClientBalanceVm | null>(null)))
        ),
        { initialValue: null }
    );

    protected readonly outstanding = computed(() => {
        const b = this.balance();

        return b && b.outstandingAmount > 0 ? formatMoney(b.outstandingAmount, b.currency) : null;
    });
}
