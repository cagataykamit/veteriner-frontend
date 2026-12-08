import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { Paginator } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { map } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXPENSES_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { SUPPLIERS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { SupplierDto, SupplierStatusFilter } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { SupplierFormComponent } from '@/app/features/expenses/components/supplier-form.component';
import { supplierDueText, supplierPhoneText } from '@/app/features/expenses/utils/supplier.utils';
import { ListPageState } from '@/app/shared/list/list-page-state';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';
import { AppListEmptyStateComponent } from '@/app/shared/ui/empty-state/app-list-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppListFiltersComponent } from '@/app/shared/ui/list-filters/app-list-filters.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { SearchInputComponent } from '@/app/shared/ui/search-input/search-input.component';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

const STATUS_OPTIONS: { label: string; value: SupplierStatusFilter }[] = [
    { label: 'Aktif', value: 'Active' },
    { label: 'Pasif', value: 'Inactive' },
    { label: 'Tümü', value: 'All' }
];

/**
 * Muhasebe › Tedarikçiler sekmesi (M5, `SUPPLIERS_API_CONTRACT.md`): tedarikçiler, bugünkü borcumuz ve vadesi geçen tutar; karttan
 * ekstre, ödeme ve alış. Borç mal kabulden ya da elle alıştan yazılır, ödeme gider kaydıdır. Her pakette açık, gider izinleriyle.
 */
@Component({
    selector: 'app-suppliers-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        FormsModule,
        RouterLink,
        ButtonModule,
        DialogModule,
        Paginator,
        SelectModule,
        TableModule,
        ToastModule,
        ToggleSwitchModule,
        MoneyPipe,
        SearchInputComponent,
        FilterFieldComponent,
        AppListHeaderComponent,
        AppListFiltersComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppListEmptyStateComponent,
        SupplierFormComponent
    ],
    providers: [MessageService],
    template: `
        <p-toast position="top-right" />
        <div class="card">
            <div class="flex flex-col gap-4">
                <div class="rounded-lg border border-surface-200 dark:border-surface-700 p-3">
                    <app-list-header title="Tedarikçiler" [count]="totalItems()">
                        @if (canCreate()) {
                            <button actions pButton type="button" (click)="formOpen.set(true)" data-testid="supplier-new"><i class="pi pi-plus"></i>Yeni tedarikçi</button>
                        }
                        <div class="flex-1 min-w-0">
                            <label for="spSearch" class="block text-xs font-medium text-muted-color mb-1">Arama</label>
                            <app-search-input inputId="spSearch" hint="Ad, VKN/TCKN ya da telefon" [(value)]="searchDraft" (searchRequested)="applySearch()" />
                        </div>
                        <app-list-filters (clear)="resetFilters()">
                            <app-filter-field label="Durum" labelId="lblSpStatus" [active]="status() !== 'Active'" width="select">
                                <p-select ariaLabelledBy="lblSpStatus" inputId="spStatus" [options]="statusOptions" optionLabel="label" optionValue="value" [ngModel]="status()" (ngModelChange)="setStatus($event)" class="w-full" />
                            </app-filter-field>
                            <label class="flex items-center gap-2 text-sm pb-2" for="spWithBalance">
                                <p-toggleswitch inputId="spWithBalance" [ngModel]="withBalanceOnly()" (ngModelChange)="setWithBalanceOnly($event)" />
                                Yalnız borcumuz olanlar
                            </label>
                        </app-list-filters>
                    </app-list-header>
                </div>

                @if (!loading() && !error()) {
                    <div class="flex flex-wrap items-baseline gap-x-6 gap-y-1" data-testid="supplier-totals">
                        <span class="flex items-baseline gap-2">
                            <span class="text-sm text-muted-color">Toplam borcumuz</span>
                            <b class="text-2xl font-semibold tabular-nums">{{ totalBalance() | money }}</b>
                        </span>
                        @if (totalOverdue() > 0) {
                            <span class="flex items-baseline gap-2">
                                <span class="text-sm text-muted-color">vadesi geçen</span>
                                <b class="text-lg font-semibold tabular-nums text-red-600 dark:text-red-400">{{ totalOverdue() | money }}</b>
                            </span>
                        }
                    </div>
                }

                @if (loading()) {
                    <app-loading-state message="Tedarikçiler yükleniyor…" />
                } @else if (error(); as err) {
                    <app-error-state [detail]="err" (retry)="list.reload()" />
                } @else if (rows().length === 0) {
                    <app-list-empty-state
                        [filtered]="hasFilters()"
                        emptyMessage="Henüz tedarikçi yok."
                        emptyHint="İlaç deposu, mama firması, laboratuvar gibi alış yaptığınız firmaları ekleyin; mal kabulde borç, ödemede kalan borç kendiliğinden izlenir."
                        [createLabel]="canCreate() ? 'Tedarikçi ekle' : null"
                        (create)="formOpen.set(true)"
                        (clear)="resetFilters()"
                    />
                } @else {
                    <div class="hidden lg:block list-table">
                        <p-table
                            [value]="rows()"
                            [paginator]="true"
                            [rows]="pageSize()"
                            [rowsPerPageOptions]="rowsPerPageOptions"
                            [paginatorDropdownAppendTo]="'body'"
                            [totalRecords]="totalItems()"
                            [lazy]="true"
                            [first]="first()"
                            (onLazyLoad)="list.onTableLazyLoad($event)"
                            [tableStyle]="{ 'min-width': '56rem' }"
                            [showCurrentPageReport]="true"
                            currentPageReportTemplate="{first} - {last} / {totalRecords}"
                            dataKey="id"
                        >
                            <ng-template #header>
                                <tr class="whitespace-nowrap">
                                    <th>Tedarikçi</th>
                                    <th>Telefon</th>
                                    <th class="text-right">Borcumuz</th>
                                    <th class="text-right">Vadesi geçen</th>
                                    <th>Vade</th>
                                    <th>Son hareket</th>
                                </tr>
                            </ng-template>
                            <ng-template #body let-row>
                                <tr [class.text-muted-color]="!row.isActive" [attr.data-testid]="'supplier-row-' + row.id">
                                    <td>
                                        <a [routerLink]="[suppliersRoute, row.id]" class="text-primary font-medium no-underline">{{ row.name }}</a>
                                        @if (!row.isActive) {
                                            <span class="ml-2 rounded px-1.5 text-xs font-semibold bg-surface-100 dark:bg-surface-800">Pasif</span>
                                        }
                                    </td>
                                    <td class="whitespace-nowrap">{{ phoneText(row.phone) ?? '—' }}</td>
                                    <td class="text-right whitespace-nowrap font-medium tabular-nums">{{ row.balance | money: row.currency }}</td>
                                    <td class="text-right whitespace-nowrap tabular-nums" [class]="row.overdueAmount > 0 ? 'text-red-600 dark:text-red-400' : ''">
                                        {{ row.overdueAmount > 0 ? (row.overdueAmount | money: row.currency) : '—' }}
                                    </td>
                                    <td class="whitespace-nowrap text-sm">{{ dueText(row) }}</td>
                                    <td class="whitespace-nowrap text-sm">{{ row.lastMovementDate ? day(row.lastMovementDate) : '—' }}</td>
                                </tr>
                            </ng-template>
                        </p-table>
                    </div>

                    <ul class="lg:hidden list-none m-0 p-0 space-y-3" data-testid="supplier-cards">
                        @for (row of rows(); track row.id) {
                            <li class="rounded-border border border-surface-200 dark:border-surface-700 p-4">
                                <div class="flex items-baseline justify-between gap-3">
                                    <a [routerLink]="[suppliersRoute, row.id]" class="text-primary font-medium no-underline break-words min-w-0">{{ row.name }}</a>
                                    <b class="tabular-nums whitespace-nowrap">{{ row.balance | money: row.currency }}</b>
                                </div>
                                <div class="flex justify-between gap-3 text-sm text-muted-color mt-1">
                                    <span>{{ phoneText(row.phone) ?? '—' }}</span>
                                    @if (row.overdueAmount > 0) {
                                        <span class="text-red-600 dark:text-red-400 whitespace-nowrap">Vadesi geçen {{ row.overdueAmount | money: row.currency }}</span>
                                    } @else {
                                        <span class="whitespace-nowrap">{{ dueText(row) }}</span>
                                    }
                                </div>
                            </li>
                        }
                    </ul>
                    <div class="lg:hidden mt-4">
                        <p-paginator
                            [rows]="pageSize()"
                            [totalRecords]="totalItems()"
                            [first]="first()"
                            [showCurrentPageReport]="true"
                            currentPageReportTemplate="{first} - {last} / {totalRecords}"
                            [rowsPerPageOptions]="rowsPerPageOptions"
                            (onPageChange)="list.onMobilePageChange($event)"
                        />
                    </div>
                }
            </div>
        </div>

        <p-dialog [visible]="formOpen()" (visibleChange)="$event || formOpen.set(false)" header="Yeni tedarikçi" [modal]="true" [dismissableMask]="false" [draggable]="false" [style]="{ width: 'min(40rem, 96vw)' }">
            @if (formOpen()) {
                <app-supplier-form (saved)="onSaved($event)" (cancelled)="formOpen.set(false)" />
            }
        </p-dialog>
    `
})
export class SuppliersPageComponent implements OnInit {
    private readonly service = inject(SuppliersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly router = inject(Router);
    private readonly messages = inject(MessageService);

    protected readonly statusOptions = STATUS_OPTIONS;
    protected readonly suppliersRoute = SUPPLIERS_ROUTE;
    protected readonly day = (ymd: string) => formatDateDisplay(ymd);
    protected readonly dueText = supplierDueText;
    protected readonly phoneText = supplierPhoneText;

    searchDraft = '';
    readonly search = signal('');
    readonly status = signal<SupplierStatusFilter>('Active');
    readonly withBalanceOnly = signal(false);
    readonly totalBalance = signal(0);
    readonly totalOverdue = signal(0);
    readonly formOpen = signal(false);

    readonly list = new ListPageState<SupplierDto>({
        pageSize: 25,
        fetch: (page, pageSize) =>
            this.service.list({ search: this.search() || null, status: this.status(), withBalanceOnly: this.withBalanceOnly(), page, pageSize }).pipe(
                map((result) => {
                    this.totalBalance.set(result.totalBalance);
                    this.totalOverdue.set(result.totalOverdueAmount);

                    return result;
                })
            ),
        loadKey: (page, pageSize) => `${page}|${pageSize}|${this.search()}|${this.status()}|${this.withBalanceOnly()}`
    });

    readonly loading = this.list.loading;
    readonly error = this.list.error;
    readonly rows = this.list.items;
    readonly totalItems = this.list.totalItems;
    readonly pageSize = this.list.pageSize;
    readonly first = this.list.first;
    readonly rowsPerPageOptions = this.list.rowsPerPageOptions;

    readonly canCreate = computed(() => !this.ro.mutationBlocked() && this.auth.hasOperationClaim(EXPENSES_CREATE_CLAIM));

    ngOnInit(): void {
        this.list.startInitialLoad();
    }

    applySearch(): void {
        this.search.set(this.searchDraft.trim());
        this.list.loadFirstPage();
    }

    setStatus(value: SupplierStatusFilter): void {
        this.status.set(value ?? 'Active');
        this.list.loadFirstPage();
    }

    setWithBalanceOnly(value: boolean): void {
        this.withBalanceOnly.set(value);
        this.list.loadFirstPage();
    }

    hasFilters(): boolean {
        return !!this.search() || this.status() !== 'Active' || this.withBalanceOnly();
    }

    resetFilters(): void {
        this.searchDraft = '';
        this.search.set('');
        this.status.set('Active');
        this.withBalanceOnly.set(false);
        this.list.resetToFirstPage();
    }

    onSaved(supplier: SupplierDto): void {
        this.formOpen.set(false);
        addTracedToast(this.messages, 'SuppliersPage', this.router.url, { severity: 'success', summary: 'Tamam', detail: `${supplier.name} eklendi.` });
        void this.router.navigate([SUPPLIERS_ROUTE, supplier.id]);
    }
}
