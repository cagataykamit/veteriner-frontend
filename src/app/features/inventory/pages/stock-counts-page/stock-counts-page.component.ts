import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Paginator, type PaginatorState } from 'primeng/paginator';
import { TableModule } from 'primeng/table';
import { AuthService } from '@/app/core/auth/auth.service';
import { STOCK_MOVEMENTS_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import type { StockCountSummaryVm } from '@/app/features/inventory/models/stock-count.model';
import { StockCountService } from '@/app/features/inventory/services/stock-count.service';
import { AppListEmptyStateComponent } from '@/app/shared/ui/empty-state/app-list-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { RowLinkDirective } from '@/app/shared/ui/row-link/row-link.directive';

/**
 * Stok sayımları (ADR-055 K7, süreç denetimi 45): süren sayım üstte, geçmiş sayımlar denetim izi olarak listelenir.
 * Klinikte aynı anda tek sayım sürer; yeni sayım süren sayım yokken başlar.
 */
@Component({
    selector: 'app-stock-counts-page',
    standalone: true,
    imports: [RouterLink, ButtonModule, TableModule, Paginator, AppListHeaderComponent, AppLoadingStateComponent, AppErrorStateComponent, AppListEmptyStateComponent, AppStatusTagComponent, RowLinkDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="card">
            <app-list-header title="Stok sayımı" [count]="totalItems()">
                <p hint class="text-muted-color text-sm m-0 mt-1">Sayılan miktarı girin; tamamlayınca farklar stok hareketi olarak yazılır ve "sayım gerekli" işaretleri kalkar.</p>
                @if (canCount) {
                    @if (openCount(); as open) {
                        <a actions pButton [routerLink]="['/panel/stock-counts', open.id]" data-testid="stock-count-continue"><i class="p-button-icon pi pi-arrow-right"></i>Süren sayıma devam et</a>
                    } @else {
                        <a actions pButton routerLink="/panel/stock-counts/new" data-testid="stock-count-new"><i class="p-button-icon pi pi-plus"></i>Yeni sayım</a>
                    }
                }
            </app-list-header>

            @if (loading()) {
                <app-loading-state message="Sayımlar yükleniyor…" />
            } @else if (error()) {
                <app-error-state [detail]="error()!" (retry)="load()" />
            } @else if (items().length === 0) {
                <app-list-empty-state [filtered]="false" emptyMessage="Henüz stok sayımı yok." [createLabel]="canCount ? 'Yeni sayım' : null" createLink="/panel/stock-counts/new" />
            } @else {
                <p-table [value]="items()" dataKey="id" styleClass="p-datatable-sm" [tableStyle]="{ 'min-width': '48rem' }">
                    <ng-template #header>
                        <tr>
                            <th>Başlangıç</th>
                            <th>Durum</th>
                            <th>İlerleme</th>
                            <th>Fark</th>
                            <th>Kapanış</th>
                            <th>Not</th>
                        </tr>
                    </ng-template>
                    <ng-template #body let-row>
                        <tr [appRowLink]="['/panel/stock-counts', row.id]">
                            <td class="whitespace-nowrap">{{ row.createdText }}</td>
                            <td><app-status-tag [label]="row.statusLabel" [severity]="row.statusSeverity" /></td>
                            <td>{{ row.progressText }}</td>
                            <td>{{ row.differenceText }}</td>
                            <td class="text-sm">{{ row.closedText }}</td>
                            <td class="text-sm text-muted-color max-w-[16rem] break-words">{{ row.note }}</td>
                        </tr>
                    </ng-template>
                </p-table>
                @if (totalItems() > pageSize) {
                    <p-paginator [rows]="pageSize" [totalRecords]="totalItems()" [first]="(page() - 1) * pageSize" (onPageChange)="onPage($event)" />
                }
            }
        </div>
    `
})
export class StockCountsPageComponent implements OnInit {
    private readonly service = inject(StockCountService);
    readonly canCount = inject(AuthService).hasOperationClaim(STOCK_MOVEMENTS_CREATE_CLAIM);

    readonly pageSize = 20;
    readonly page = signal(1);
    readonly items = signal<StockCountSummaryVm[]>([]);
    readonly totalItems = signal(0);
    readonly openCount = signal<StockCountSummaryVm | null>(null);
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service.list({ page: this.page(), pageSize: this.pageSize }).subscribe({
            next: (r) => {
                this.items.set(r.items);
                this.totalItems.set(r.totalItems);
                this.loading.set(false);
            },
            error: (e: Error) => {
                this.error.set(e.message);
                this.loading.set(false);
            }
        });
        // Süren sayım sayfalamadan bağımsız aranır (en çok bir tane).
        this.service.list({ page: 1, pageSize: 1, status: 'Draft' }).subscribe({
            next: (r) => this.openCount.set(r.items[0] ?? null),
            error: () => this.openCount.set(null)
        });
    }

    onPage(event: PaginatorState): void {
        this.page.set(Math.floor((event.first ?? 0) / this.pageSize) + 1);
        this.load();
    }
}
