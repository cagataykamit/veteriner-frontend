import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TableModule } from 'primeng/table';
import { EXPENSES_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { REPORTS_ROUTE, SUPPLIERS_ROUTE } from '@/app/core/routing/panel-navigation';
import type { SupplierPayablesReportQuery, SupplierPayablesReportResultVm } from '@/app/features/reports/supplier-payables/models/supplier-payables-report.model';
import { SupplierPayablesReportService } from '@/app/features/reports/supplier-payables/services/supplier-payables-report.service';
import { ReportFilterBarComponent } from '@/app/features/reports/shared/report-filter-bar.component';
import { ReportListState } from '@/app/features/reports/shared/report-list-state';
import { ReportResultsComponent } from '@/app/features/reports/shared/report-results.component';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';
import { reportTableRowTrackKey } from '@/app/shared/utils/report-row-track.utils';

/** Sayfa metni; yalnız bu tembel yüklenen sayfada kullanıldığı için ilk yükteki `PANEL_COPY`'ye girmez. */
const TEXT = {
    title: 'Tedarikçi borçları',
    description: 'Tedarikçilere bugünkü borcumuz; vadesi geçen tutar ve en uzun gecikme önce.',
    periodHint: 'Bugüne göre anlık durumu gösterir. Ödemeler en eski alıştan başlayarak kapatır; vade günü gecikme sayılmaz.',
    searchPlaceholder: 'Tedarikçi adı, VKN/TCKN ya da telefon',
    filter: 'Vade',
    onlyOverdue: 'Yalnız vadesi geçenler',
    totalBalance: 'Toplam borcumuz',
    totalOverdue: 'Vadesi geçen',
    totalCount: 'Tedarikçi',
    colSupplier: 'Tedarikçi',
    colBalance: 'Borcumuz',
    colOverdue: 'Vadesi geçen',
    colDays: 'Gecikme (gün)',
    colNextDue: 'Sıradaki vade',
    colLast: 'Son hareket',
    emptyMessage: 'Tedarikçiye borç yok.',
    emptyHint: 'Borç mal kabulde tedarikçi seçilince ya da tedarikçi kartından "Alış ekle" ile yazılır.'
} as const;

/** Tedarikçi borçları (M5, `SUPPLIERS_API_CONTRACT.md` §6): borcumuz olan tedarikçiler, vadesi geçen en eski vadeden başlayarak. */
@Component({
    selector: 'app-supplier-payables-report-page',
    standalone: true,
    imports: [CommonModule, RouterLink, TableModule, AppPageHeaderComponent, ReportFilterBarComponent, ReportResultsComponent, MoneyPipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header [categoryLink]="reportsRoute" categoryLinkLabel="Raporlar" [title]="text.title" [description]="text.description" />

        <app-report-filter-bar [state]="state" idPrefix="supplierPayRep" dateLimit="past" [periodHint]="text.periodHint" [searchPlaceholder]="text.searchPlaceholder" [extraFilter]="{ label: text.filter, options: overdueOptions }" />

        <app-report-results [state]="state" [totalLabel]="text.totalCount" [emptyMessage]="text.emptyMessage" [emptyHint]="text.emptyHint">
            <ng-template #summary>
                <div class="col-span-12 sm:col-span-6">
                    <span class="block text-muted-color text-sm mb-1">{{ text.totalBalance }}</span>
                    <div class="text-surface-900 dark:text-surface-0 font-medium text-xl" data-testid="supplier-payables-total">{{ state.report()!.totalBalance | money }}</div>
                </div>
                <div class="col-span-12 sm:col-span-6">
                    <span class="block text-muted-color text-sm mb-1">{{ text.totalOverdue }}</span>
                    <div class="font-medium text-xl" [class]="state.report()!.totalOverdueAmount > 0 ? 'text-red-600 dark:text-red-400' : ''" data-testid="supplier-payables-overdue">
                        {{ state.report()!.totalOverdueAmount | money }}
                    </div>
                </div>
            </ng-template>
            <ng-template #rows>
                <div class="hidden lg:block list-table">
                    <p-table
                        [value]="displayedRows()"
                        [paginator]="true"
                        [rows]="state.pageSize()"
                        [rowsPerPageOptions]="state.rowsPerPageOptions"
                        [paginatorDropdownAppendTo]="'body'"
                        [totalRecords]="totalCount()"
                        [lazy]="true"
                        [first]="state.first()"
                        (onLazyLoad)="state.onTableLazyLoad($event)"
                        [tableStyle]="{ 'min-width': '56rem' }"
                        [showCurrentPageReport]="true"
                        currentPageReportTemplate="{first} - {last} / {totalRecords}"
                    >
                        <ng-template #header>
                            <tr>
                                <th>{{ text.colSupplier }}</th>
                                <th>Telefon</th>
                                <th class="text-right">{{ text.colBalance }}</th>
                                <th class="text-right">{{ text.colOverdue }}</th>
                                <th class="text-right">{{ text.colDays }}</th>
                                <th>{{ text.colNextDue }}</th>
                                <th>{{ text.colLast }}</th>
                            </tr>
                        </ng-template>
                        <ng-template #body let-row>
                            <tr>
                                <td>
                                    <a [routerLink]="[suppliersRoute, row.supplierId]" class="text-primary font-medium no-underline">{{ row.supplierName }}</a>
                                </td>
                                <td>{{ row.phone ?? '—' }}</td>
                                <td class="text-right font-medium tabular-nums">{{ row.balance | money }}</td>
                                <td class="text-right tabular-nums" [class]="row.overdueAmount > 0 ? 'text-red-600 dark:text-red-400' : ''">{{ row.overdueAmount > 0 ? (row.overdueAmount | money) : '—' }}</td>
                                <td class="text-right tabular-nums" [class]="row.daysOverdue ? 'font-medium text-red-600 dark:text-red-400' : ''">{{ row.daysOverdue ?? '—' }}</td>
                                <td>{{ day(row.nextDueDate) }}</td>
                                <td>{{ day(row.lastMovementDate) }}</td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>

                <div class="lg:hidden space-y-3">
                    @for (row of displayedRows(); track reportTableRowTrackKey(row, $index)) {
                        <div class="rounded-border border border-surface-200 dark:border-surface-700 bg-surface-0 dark:bg-surface-900 p-4 shadow-sm">
                            <div class="flex items-baseline justify-between gap-3">
                                <a [routerLink]="[suppliersRoute, row.supplierId]" class="text-primary font-medium no-underline break-words min-w-0">{{ row.supplierName }}</a>
                                <b class="tabular-nums whitespace-nowrap">{{ row.balance | money }}</b>
                            </div>
                            <div class="text-sm text-muted-color mb-1">{{ row.phone ?? '—' }}</div>
                            @if (row.overdueAmount > 0) {
                                <div class="text-sm text-red-600 dark:text-red-400">{{ text.colOverdue }} {{ row.overdueAmount | money }} · {{ row.daysOverdue }} gün</div>
                            } @else {
                                <div class="text-sm text-muted-color">{{ text.colNextDue }}: {{ day(row.nextDueDate) }}</div>
                            }
                        </div>
                    }
                </div>
            </ng-template>
        </app-report-results>
    `
})
export class SupplierPayablesReportPageComponent implements OnInit {
    readonly reportsRoute = REPORTS_ROUTE;
    readonly suppliersRoute = SUPPLIERS_ROUTE;
    readonly text = TEXT;
    readonly overdueOptions = [{ label: TEXT.onlyOverdue, value: 'true' }];
    readonly reportTableRowTrackKey = reportTableRowTrackKey;

    readonly state = new ReportListState<SupplierPayablesReportQuery, SupplierPayablesReportResultVm>({
        source: inject(SupplierPayablesReportService),
        stateKey: 'panel:reports:supplier-payables:listState',
        readClaim: EXPENSES_READ_CLAIM,
        exportFilePrefix: 'tedarikci-borclari',
        extraFilterKey: 'onlyOverdue',
        snapshot: true
    });

    readonly displayedRows = computed(() => [...(this.state.report()?.items ?? [])]);
    readonly totalCount = computed(() => this.state.report()?.totalCount ?? 0);

    readonly day = (ymd: string | null) => (ymd ? formatDateDisplay(ymd) : '—');

    ngOnInit(): void {
        this.state.init();
    }
}
