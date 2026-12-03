import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EXPENSE_METHOD_OPTIONS, type IncomeExpensePeriodDto } from '@/app/entities/expense/models/expense.model';
import { formatPercent, performanceDelta, performanceDeltaLabel, type PerformanceDelta } from '@/app/features/reports/performance/utils/performance.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

/** Özet kutusu: değer ve önceki döneme göre fark; giderde artış kötü yöndür (renk ters). */
interface IncomeExpenseTile {
    readonly key: 'collected' | 'expense' | 'net';
    readonly label: string;
    readonly value: string;
    readonly hint: string;
    readonly deltaText: string | null;
    readonly tone: 'good' | 'bad' | 'flat' | null;
}

/**
 * Gelir-gider özeti (M2, `EXPENSES_API_CONTRACT.md` §5): tahsilat − gider = net, türe ve yönteme göre gider, önceki dönemle fark. Hesap
 * sunucudadır (`IncomeExpenseLoader`); burada yalnız gösterilir. İşletme performansı bölümü ve Raporlar › Gelir-gider aynı bileşeni kullanır.
 * Tahsilatı görme izni yoksa tahsilat ve net kutusu çizilmez.
 */
@Component({
    selector: 'app-income-expense-summary',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink],
    template: `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4" data-testid="income-expense-tiles">
            @for (t of tiles(); track t.key) {
                <div class="rounded-lg border px-4 py-3 flex flex-col gap-1 min-w-0" [class]="t.key === 'net' ? 'border-primary bg-primary-50 dark:bg-primary-950/40' : 'border-surface'" [attr.data-testid]="'income-expense-' + t.key">
                    <span class="text-sm text-muted-color">{{ t.label }} <i class="pi pi-info-circle text-xs ml-1" [attr.title]="t.hint" [attr.aria-label]="t.hint"></i></span>
                    <b class="text-2xl font-semibold tabular-nums">{{ t.value }}</b>
                    @if (t.deltaText) {
                        <span class="text-xs tabular-nums" [class.text-success]="t.tone === 'good'" [class.text-danger]="t.tone === 'bad'" [class.text-muted-color]="t.tone === 'flat'">{{ t.deltaText }}</span>
                    }
                </div>
            }
        </div>

        <div class="grid grid-cols-12 gap-4">
            <div class="col-span-12 lg:col-span-7" data-testid="income-expense-categories">
                <h6 class="mt-0 mb-3">Türe göre gider</h6>
                @if (categories().length === 0) {
                    <p class="text-sm text-muted-color m-0">
                        Bu dönemde gider yok.
                        @if (expensesRoute()) {
                            <a [routerLink]="expensesRoute()" class="text-primary font-medium hover:underline">Gider ekleyin</a>
                        }
                    </p>
                } @else {
                    @for (c of categories(); track c.key) {
                        <div class="mb-3">
                            <div class="flex justify-between gap-3 text-sm mb-1">
                                <span class="min-w-0 truncate">{{ c.name }} <span class="text-muted-color">· {{ c.count }}</span></span>
                                <span class="font-medium tabular-nums whitespace-nowrap">{{ c.value }}@if (c.share) {<span class="text-muted-color font-normal"> ({{ c.share }})</span>}</span>
                            </div>
                            <div class="h-2 rounded bg-surface-200 dark:bg-surface-700"><div class="h-2 rounded bg-primary" [style.width.%]="c.width"></div></div>
                        </div>
                    }
                }
            </div>
            <div class="col-span-12 lg:col-span-5" data-testid="income-expense-methods">
                <h6 class="mt-0 mb-3">Ödeme yöntemine göre gider</h6>
                <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 m-0 text-sm">
                    @for (m of methods(); track m.label) {
                        <dt class="text-muted-color">{{ m.label }}</dt>
                        <dd class="m-0 tabular-nums text-right">{{ m.value }}</dd>
                    }
                </dl>
            </div>
        </div>
    `
})
export class IncomeExpenseSummaryComponent {
    readonly current = input.required<IncomeExpensePeriodDto>();
    readonly previous = input<IncomeExpensePeriodDto | null>(null);
    readonly currency = input('TRY');
    /** Boş dönemde "Gider ekleyin" bağlantısı (yalnız gider girebilen kullanıcıya). */
    readonly expensesRoute = input<string | null>(null);

    readonly tiles = computed<IncomeExpenseTile[]>(() => {
        const cur = this.current();
        const prev = this.previous();
        const tiles: IncomeExpenseTile[] = [];

        if (cur.collectedAmount != null) {
            tiles.push(this.tile('collected', 'Tahsilat', cur.collectedAmount, prev?.collectedAmount, false, 'Net tahsilat: alınan ödeme eksi iptal ve kredi iadesi; kasa özetiyle aynı hesap.'));
        }

        tiles.push(this.tile('expense', `Gider (${cur.expenseCount})`, cur.expenseAmount, prev?.expenseAmount, true, 'İptal edilmemiş gider kayıtları. Bankaya yatırma gibi kasa aktarımları gider sayılmaz.'));

        if (cur.netAmount != null) {
            tiles.push(this.tile('net', 'Net', cur.netAmount, prev?.netAmount, false, 'Tahsilat eksi gider. Yönetim raporudur, resmî kâr-zarar değildir.'));
        }

        return tiles;
    });

    readonly categories = computed(() => {
        const cur = this.current();
        const max = Math.max(0, ...cur.byCategory.map((c) => c.amount));

        return cur.byCategory.map((c) => ({
            key: c.categoryId,
            name: c.name,
            count: c.count,
            value: this.money(c.amount),
            share: cur.expenseAmount > 0 ? formatPercent((c.amount / cur.expenseAmount) * 100) : null,
            width: max > 0 ? (c.amount / max) * 100 : 0
        }));
    });

    readonly methods = computed(() =>
        this.current().byMethod.map((m) => ({
            label: EXPENSE_METHOD_OPTIONS.find((o) => o.value === m.method)?.label ?? m.method,
            value: this.money(m.amount)
        }))
    );

    private money(n: number): string {
        return formatMoney(n, this.currency(), 'tr-TR');
    }

    private tile(key: IncomeExpenseTile['key'], label: string, value: number, previous: number | null | undefined, lowerIsBetter: boolean, hint: string): IncomeExpenseTile {
        const delta = performanceDelta(value, previous);

        return { key, label, value: this.money(value), hint, deltaText: delta ? performanceDeltaLabel(delta, (n) => this.money(n)) : null, tone: delta ? tone(delta, lowerIsBetter) : null };
    }
}

function tone(delta: PerformanceDelta, lowerIsBetter: boolean): IncomeExpenseTile['tone'] {
    if (delta.direction === 'flat') {
        return 'flat';
    }

    return (delta.direction === 'up') !== lowerIsBetter ? 'good' : 'bad';
}
