import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TableModule } from 'primeng/table';
import { CHARGES_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { REPORTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { formatDueDate } from '@/app/entities/charge/utils/charge-due-date.utils';
import type { OverdueChargesReportQuery } from '@/app/features/reports/overdue-charges/models/overdue-charges-report-query.model';
import type { OverdueChargesReportResultVm } from '@/app/features/reports/overdue-charges/models/overdue-charges-report.model';
import { OverdueChargesReportService } from '@/app/features/reports/overdue-charges/services/overdue-charges-report.service';
import { ReportFilterBarComponent } from '@/app/features/reports/shared/report-filter-bar.component';
import { ReportListState } from '@/app/features/reports/shared/report-list-state';
import { ReportResultsComponent } from '@/app/features/reports/shared/report-results.component';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { reportTableRowTrackKey } from '@/app/shared/utils/report-row-track.utils';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';

/** Sayfa metni; yalnız bu tembel yüklenen sayfada kullanıldığı için ilk yükteki `PANEL_COPY`'ye girmez. */
const TEXT = {
    title: 'Vadesi geçen borçlar',
    description: 'Vadesi geçmiş ve ödenmemiş ücretleri olan müşteriler, en uzun gecikenden başlayarak.',
    periodHint: 'Bugüne göre anlık durumu gösterir. Yalnız vade girilmiş ücretler sayılır; vade günü gecikme sayılmaz. Vadesiz borçlar için Borç raporu.',
    totalAmount: 'Vadesi geçen toplam',
    totalCount: 'Müşteri',
    minDays: 'En az gecikme',
    colAmount: 'Vadesi geçen tutar',
    colCount: 'Ücret',
    colOldest: 'En eski vade',
    colDays: 'Gecikme (gün)',
    emptyMessage: 'Vadesi geçen borç yok.',
    emptyHint: 'Seçili filtrelere uygun vadesi geçmiş ücret yok. Vade, ücret eklerken ya da ücret listesindeki "Vade" eylemiyle verilir.'
} as const;

/** "En az gecikme" seçenekleri; boş = vadesi bir gün bile geçmiş herkes (sunucu varsayılanı 1). */
const MIN_DAYS_OVERDUE_OPTIONS = [7, 15, 30, 60, 90].map((d) => ({ label: `${d} gün ve üzeri`, value: String(d) }));

/**
 * Vadesi geçen borçlar (M7, `CHARGE_DUE_DATE_API_CONTRACT.md` §4): müşteri başına vadesi geçmiş açık ücretler, en eski vadeden
 * başlayarak. Vadesiz ücretler burada yoktur; onlar "Borç raporu"ndadır.
 */
@Component({
    selector: 'app-overdue-charges-report-page',
    standalone: true,
    imports: [CommonModule, RouterLink, TableModule, AppPageHeaderComponent, ReportFilterBarComponent, ReportResultsComponent, MoneyPipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header [categoryLink]="reportsRoute" categoryLinkLabel="Raporlar" [title]="text.title" [description]="text.description" />

        <app-report-filter-bar
            [state]="state"
            idPrefix="overdueRep"
            dateLimit="past"
            [periodHint]="text.periodHint"
            [searchPlaceholder]="copy.outstandingBalancesReportSearchPlaceholder"
            [extraFilter]="{ label: text.minDays, options: minDaysOptions }"
        />

        <app-report-results [state]="state" [totalLabel]="text.totalCount" [emptyMessage]="text.emptyMessage" [emptyHint]="text.emptyHint">
            <ng-template #summary>
                <div class="col-span-12 sm:col-span-6">
                    <span class="block text-muted-color text-sm mb-1">{{ text.totalAmount }}</span>
                    <div class="text-red-600 dark:text-red-400 font-medium text-xl" data-testid="overdue-total">{{ state.report()!.totalOverdueAmount | money }}</div>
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
                        [tableStyle]="{ 'min-width': '52rem' }"
                        [showCurrentPageReport]="true"
                        currentPageReportTemplate="{first} - {last} / {totalRecords}"
                    >
                        <ng-template #header>
                            <tr>
                                <th>{{ copy.labelClient }}</th>
                                <th>Telefon</th>
                                <th class="text-right">{{ text.colAmount }}</th>
                                <th class="text-right">{{ text.colCount }}</th>
                                <th>{{ text.colOldest }}</th>
                                <th class="text-right">{{ text.colDays }}</th>
                                <th style="width: 6rem"></th>
                            </tr>
                        </ng-template>
                        <ng-template #body let-row>
                            <tr>
                                <td>
                                    <a [routerLink]="['/panel/clients', row.clientId]" class="text-primary font-medium no-underline">{{ row.clientName }}</a>
                                </td>
                                <td>{{ row.phone ?? '—' }}</td>
                                <td class="text-right font-medium">{{ row.overdueAmount | money }}</td>
                                <td class="text-right">{{ row.overdueChargeCount }}</td>
                                <td>{{ dueDate(row.oldestDueDate) }}</td>
                                <td class="text-right font-medium text-red-600 dark:text-red-400 tabular-nums">{{ row.daysOverdue }}</td>
                                <td>
                                    <a [routerLink]="chargesRoute" [queryParams]="{ clientId: row.clientId }" class="text-primary font-medium no-underline text-sm">{{ copy.outstandingBalancesReportCharges }}</a>
                                </td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>

                <div class="lg:hidden space-y-3">
                    @for (row of displayedRows(); track reportTableRowTrackKey(row, $index)) {
                        <div class="rounded-border border border-surface-200 dark:border-surface-700 bg-surface-0 dark:bg-surface-900 p-4 shadow-sm">
                            <div class="flex items-baseline justify-between gap-3">
                                <a [routerLink]="['/panel/clients', row.clientId]" class="text-primary font-medium no-underline break-words min-w-0">{{ row.clientName }}</a>
                                <span class="text-sm font-medium text-red-600 dark:text-red-400 whitespace-nowrap">{{ row.daysOverdue }} gün</span>
                            </div>
                            <div class="text-sm text-muted-color mb-2">{{ row.phone ?? '—' }}</div>
                            <div class="font-medium mb-1">{{ row.overdueAmount | money }}</div>
                            <div class="text-sm text-muted-color mb-2">
                                {{ text.colCount }}: {{ row.overdueChargeCount }} · {{ text.colOldest }}: {{ dueDate(row.oldestDueDate) }}
                            </div>
                            <div class="flex justify-end pt-2 border-t border-surface-200 dark:border-surface-700">
                                <a [routerLink]="chargesRoute" [queryParams]="{ clientId: row.clientId }" class="text-primary font-medium no-underline text-sm">{{ copy.outstandingBalancesReportCharges }} →</a>
                            </div>
                        </div>
                    }
                </div>
            </ng-template>
        </app-report-results>
    `
})
export class OverdueChargesReportPageComponent implements OnInit {
    readonly reportsRoute = REPORTS_ROUTE;
    readonly chargesRoute = '/panel/charges';
    readonly copy = PANEL_COPY;
    readonly text = TEXT;
    readonly reportTableRowTrackKey = reportTableRowTrackKey;
    readonly minDaysOptions = MIN_DAYS_OVERDUE_OPTIONS;

    readonly state = new ReportListState<OverdueChargesReportQuery, OverdueChargesReportResultVm>({
        source: inject(OverdueChargesReportService),
        stateKey: 'panel:reports:overdue-charges:listState',
        readClaim: CHARGES_READ_CLAIM,
        exportFilePrefix: 'vadesi-gecen-borclar',
        extraFilterKey: 'minDaysOverdue',
        snapshot: true
    });

    readonly displayedRows = computed(() => [...(this.state.report()?.items ?? [])]);
    readonly totalCount = computed(() => this.state.report()?.totalCount ?? 0);

    readonly dueDate = formatDueDate;

    ngOnInit(): void {
        this.state.init();
    }
}
