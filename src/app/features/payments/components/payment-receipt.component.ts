import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { PaymentAllocationVm } from '@/app/entities/payment/models/payment-vm.model';
import { formatMoney } from '@/app/shared/utils/money.utils';

export interface PaymentReceiptData {
    clinicName: string;
    dateText: string;
    clientName: string;
    petName: string | null;
    amount: number;
    currency: string;
    methodLabel: string;
    creditedAmount: number;
    allocations: PaymentAllocationVm[];
}

/**
 * Ödeme makbuzu (süreç denetimi 32): satış fişi deseni, A5 yazdırılır, resmî belge değildir. Yazdırmada mevcut `.sale-receipt` kuralı
 * kullanılır (`_print.scss`, `printSaleReceipt`); yeni baskı stili yok. Kısmi ödenen ücrette kalan yazar.
 */
@Component({
    selector: 'app-payment-receipt',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @let d = data();
        <article class="sale-receipt mx-auto max-w-md p-5 bg-surface-0 dark:bg-surface-900 border border-surface rounded-border text-sm" aria-label="Ödeme makbuzu" data-testid="payment-receipt">
            <header class="text-center mb-4">
                <div class="text-xs uppercase tracking-wide text-muted-color">{{ d.clinicName }}</div>
                <h2 class="m-0 mt-1 text-lg font-semibold">Ödeme makbuzu</h2>
                <div class="text-muted-color">{{ d.dateText }}</div>
            </header>

            <dl class="m-0 mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt class="text-muted-color">Müşteri</dt>
                <dd class="m-0">{{ d.clientName }}</dd>
                @if (d.petName) {
                    <dt class="text-muted-color">Hasta</dt>
                    <dd class="m-0">{{ d.petName }}</dd>
                }
                <dt class="text-muted-color">Yöntem</dt>
                <dd class="m-0">{{ d.methodLabel }}</dd>
            </dl>

            @if (d.allocations.length > 0) {
                <table class="w-full border-collapse mb-3">
                    <thead>
                        <tr class="border-b border-surface text-left">
                            <th class="py-1 font-medium">Ödenen ücret</th>
                            <th class="py-1 font-medium text-right">Bu ödemeden</th>
                        </tr>
                    </thead>
                    <tbody>
                        @for (a of d.allocations; track a.chargeId) {
                            <tr class="align-top">
                                <td class="py-1 pr-2">
                                    {{ a.description }}
                                    @if (a.chargeRemainingAmount != null && a.chargeRemainingAmount > 0) {
                                        <span class="block text-xs text-muted-color">Kısmi ödendi · kalan {{ money(a.chargeRemainingAmount, d.currency) }}</span>
                                    }
                                </td>
                                <td class="py-1 text-right whitespace-nowrap">{{ money(a.amount, d.currency) }}</td>
                            </tr>
                        }
                    </tbody>
                </table>
            }

            <dl class="m-0 border-t border-surface pt-2 grid grid-cols-2 gap-y-1">
                <dt class="font-semibold">Alınan</dt>
                <dd class="m-0 text-right font-semibold">{{ money(d.amount, d.currency) }}</dd>
                @if (d.creditedAmount > 0) {
                    <dt>Krediye yazılan</dt>
                    <dd class="m-0 text-right">{{ money(d.creditedAmount, d.currency) }}</dd>
                }
            </dl>
            <p class="mt-4 mb-0 text-xs text-center text-muted-color">Bu makbuz bilgi amaçlıdır; fatura veya e-belge değildir.</p>
        </article>
    `
})
export class PaymentReceiptComponent {
    readonly data = input.required<PaymentReceiptData>();

    protected money(n: number, currency: string): string {
        return formatMoney(n, currency);
    }
}
