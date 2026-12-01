import { debouncedAction } from '@/app/shared/ui/search-input/debounced-action';
import { SearchInputComponent } from '@/app/shared/ui/search-input/search-input.component';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { Paginator } from 'primeng/paginator';
import { TableModule } from 'primeng/table';
import { ListPageState } from '@/app/shared/list/list-page-state';
import type { TreatmentListItemVm } from '@/app/entities/treatment/models/treatment-vm.model';
import { TreatmentsService } from '@/app/entities/treatment/services/treatments.service';
import { AppContextFilterChipComponent } from '@/app/shared/ui/context-filter-chip/app-context-filter-chip.component';
import { CLEAR_CONTEXT_FILTER_QUERY, readContextFilterParam } from '@/app/shared/utils/context-filter.utils';
import { AppListEmptyStateComponent } from '@/app/shared/ui/empty-state/app-list-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppListFiltersComponent } from '@/app/shared/ui/list-filters/app-list-filters.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { AuthService } from '@/app/core/auth/auth.service';
import { TREATMENTS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { TrDatePipe, TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';

type TreatmentsListState = {
    search: string;
    fromDate: string;
    toDate: string;
    includeCancelled: boolean;
    page: number;
    pageSize: number;
};

const TREATMENTS_LIST_STATE_KEY = 'panel:treatments:listState';

@Component({
    selector: 'app-treatments-list-page',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterLink,
        TableModule,
        Paginator,
        ButtonModule,
        CheckboxModule,
        InputTextModule,
        AppListHeaderComponent,
        AppListFiltersComponent,
        FilterFieldComponent,
        AppLoadingStateComponent,
        AppListEmptyStateComponent,
        AppErrorStateComponent,
        DateInputComponent,
        SearchInputComponent,
        AppContextFilterChipComponent,
        AppRowActionButtonComponent,
        AppStatusTagComponent,
        TrDatePipe,
        TrDateTimePipe
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (contextPetId()) {
            <app-context-filter-chip label="Seçili hastanın kayıtları gösteriliyor" (clear)="clearContextFilter()" />
        }

        <div class="card">
            <div class="flex flex-col gap-4">
                <div class="pb-3 border-b border-surface-200 dark:border-surface-700">
                    <app-list-header title="Tedaviler" [count]="totalItems()">
                        <app-filter-field label="Arama" labelFor="trSearch" [active]="!!searchInput.trim()" width="grow">
                            <app-search-input inputId="trSearch" hint="Başlık, müşteri veya hasta" [(value)]="searchInput" (searchRequested)="applyFilters()" />
                        </app-filter-field>
                        <app-list-filters (clear)="resetFilters()">
                            <app-filter-field label="Başlangıç" labelFor="trFrom" [active]="!!fromDateInput" width="date">
                                <app-date-input inputId="trFrom" type="date" min="1900-01-01" [(ngModel)]="fromDateInput" limit="past" (ngModelChange)="scheduleApply()" />
                            </app-filter-field>
                            <app-filter-field label="Bitiş" labelFor="trTo" [active]="!!toDateInput" width="date">
                                <app-date-input inputId="trTo" type="date" min="1900-01-01" [(ngModel)]="toDateInput" limit="past" (ngModelChange)="scheduleApply()" />
                            </app-filter-field>
                            <app-filter-field label="İptal edilenler" labelFor="trCancelled" [active]="includeCancelled" width="select">
                                <label class="flex items-center gap-2 h-[2.5rem]">
                                    <p-checkbox inputId="trCancelled" [binary]="true" [(ngModel)]="includeCancelled" (ngModelChange)="applyFilters()" data-testid="tr-include-cancelled" />
                                    <span class="text-sm">İptal edilenleri göster</span>
                                </label>
                            </app-filter-field>
                        </app-list-filters>
                    </app-list-header>
                </div>
                @if (loading()) {
                    <app-loading-state message="Tedavi listesi yükleniyor…" />
                } @else if (error()) {
                    <app-error-state [detail]="error()!" (retry)="reload()" />
                } @else {
                    @if (displayedRows().length === 0) {
                        <app-list-empty-state [filtered]="hasActiveFilters()" emptyMessage="Henüz tedavi kaydı yok." emptyHint="Tedaviler muayene içinden eklenir." (clear)="resetFilters()" />
                    } @else {
                        <div class="hidden lg:block list-table">
                            <p-table
                                [value]="displayedRows()"
                                [paginator]="true"
                                [rows]="pageSize()"
                                [rowsPerPageOptions]="rowsPerPageOptions"
                                [paginatorDropdownAppendTo]="'body'"
                                [totalRecords]="totalItems()"
                                [lazy]="true"
                                [first]="first()"
                                (onLazyLoad)="list.onTableLazyLoad($event)"
                                [tableStyle]="{ 'min-width': '60rem' }"
                                [showCurrentPageReport]="true"
                                currentPageReportTemplate="{first} - {last} / {totalRecords}"
                            >
                                <ng-template #header>
                                    <tr>
                                        <th>Tarih</th>
                                        <th>Müşteri</th>
                                        <th>Hasta</th>
                                        <th>Başlık</th>
                                        <th>Takip</th>
                                        <th style="width: 8rem">İşlemler</th>
                                    </tr>
                                </ng-template>
                                <ng-template #body let-row>
                                    <tr [class.opacity-60]="row.isCancelled">
                                        <td>{{ row.treatmentDateUtc | trDateTime }}</td>
                                        <td>
                                            @if (row.clientId) {
                                                <a [routerLink]="['/panel/clients', row.clientId]" class="text-primary font-medium no-underline">{{ row.clientName }}</a>
                                            } @else {
                                                {{ row.clientName }}
                                            }
                                        </td>
                                        <td>
                                            @if (row.petId) {
                                                <a [routerLink]="['/panel/pets', row.petId]" class="text-primary font-medium no-underline">{{ row.petName }}</a>
                                            } @else {
                                                {{ row.petName }}
                                            }
                                        </td>
                                        <td>
                                            {{ row.title }}
                                            @if (row.isCancelled) {
                                                <app-status-tag label="İptal" severity="secondary" class="ml-2" />
                                            }
                                        </td>
                                        <td>{{ row.followUpDateUtc | trDate }}</td>
                                        <td>
                                            <div class="flex items-center gap-1">
                                                <app-row-action-button action="detail" [link]="['/panel/treatments', row.id]" />
                                                @if (row.isCancelled) {
                                                    <!-- İptal edilen tedavi düzenlenmez. -->
                                                } @else if (canUpdateTreatment && !ro.mutationBlocked()) {
                                                    <app-row-action-button action="edit" [link]="['/panel/treatments', row.id, 'edit']" />
                                                } @else if (canUpdateTreatment && ro.mutationBlocked()) {
                                                    <app-row-action-button action="edit" label="Düzenle (salt okunur)" [disabled]="true" />
                                                }
                                            </div>
                                        </td>
                                    </tr>
                                </ng-template>
                            </p-table>
                        </div>

                        <div class="lg:hidden space-y-3">
                            @for (row of displayedRows(); track row.id) {
                                <div class="rounded-border border border-surface-200 dark:border-surface-700 bg-surface-0 dark:bg-surface-900 p-4 shadow-sm">
                                    <div class="text-sm font-medium text-surface-900 dark:text-surface-0 min-w-0 mb-3">
                                        {{ row.treatmentDateUtc | trDateTime }}
                                    </div>
                                    <div class="space-y-2 mb-3 min-w-0">
                                        <div class="text-sm">
                                            <span class="text-muted-color font-medium">Müşteri: </span>
                                            @if (row.clientId) {
                                                <a [routerLink]="['/panel/clients', row.clientId]" class="text-primary font-medium no-underline break-words">{{ row.clientName }}</a>
                                            } @else {
                                                <span class="break-words">{{ row.clientName }}</span>
                                            }
                                        </div>
                                        <div class="text-sm">
                                            <span class="text-muted-color font-medium">Hasta: </span>
                                            @if (row.petId) {
                                                <a [routerLink]="['/panel/pets', row.petId]" class="text-primary font-medium no-underline break-words">{{ row.petName }}</a>
                                            } @else {
                                                <span class="break-words">{{ row.petName }}</span>
                                            }
                                        </div>
                                    </div>
                                    <div class="mb-3 min-w-0" [class.opacity-60]="row.isCancelled">
                                        <div class="text-sm font-medium text-surface-900 dark:text-surface-0 break-words">
                                            {{ row.title }}
                                            @if (row.isCancelled) {
                                                <app-status-tag label="İptal" severity="secondary" class="ml-2" />
                                            }
                                        </div>
                                        @if (row.followUpDateUtc) {
                                            <div class="text-xs text-muted-color mt-1 line-clamp-2">Takip: {{ row.followUpDateUtc | trDate }}</div>
                                        }
                                    </div>
                                    <div class="flex justify-end items-center gap-1 pt-1 border-t border-surface-200 dark:border-surface-700">
                                        <app-row-action-button action="detail" [link]="['/panel/treatments', row.id]" />
                                        @if (row.isCancelled) {
                                            <!-- İptal edilen tedavi düzenlenmez. -->
                                        } @else if (canUpdateTreatment && !ro.mutationBlocked()) {
                                            <app-row-action-button action="edit" [link]="['/panel/treatments', row.id, 'edit']" />
                                        } @else if (canUpdateTreatment && ro.mutationBlocked()) {
                                            <app-row-action-button action="edit" label="Düzenle (salt okunur)" [disabled]="true" />
                                        }
                                    </div>
                                </div>
                            }
                        </div>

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
                }
            </div>
        </div>
    `
})
export class TreatmentsListPageComponent implements OnInit {
    protected readonly scheduleApply = debouncedAction(() => this.applyFilters());
    readonly copy = PANEL_COPY;
    readonly ro = inject(TenantReadOnlyContextService);
    private readonly auth = inject(AuthService);
    readonly canUpdateTreatment = this.auth.hasOperationClaim(TREATMENTS_UPDATE_CLAIM);

    private readonly treatmentsService = inject(TreatmentsService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    readonly contextPetId = signal(readContextFilterParam(this.route, 'petId'));

    readonly list = new ListPageState<TreatmentListItemVm>({
        fetch: (page, pageSize) =>
            this.treatmentsService
                .getTreatments({
                    page,
                    pageSize,
                    petId: this.contextPetId() || undefined,
                    search: this.activeSearch() || undefined,
                    fromDate: this.activeFromDate() || undefined,
                    toDate: this.activeToDate() || undefined,
                    includeCancelled: this.activeIncludeCancelled() || undefined
                }),
        loadKey: (page, pageSize) =>
            `${page}|${pageSize}|${this.activeSearch().trim()}|${this.activeFromDate().trim()}|${this.activeToDate().trim()}|${this.contextPetId()}|${this.activeIncludeCancelled()}`,
        persist: {
            key: TREATMENTS_LIST_STATE_KEY,
            save: (): Omit<TreatmentsListState, 'page' | 'pageSize'> => ({
                search: this.searchInput.trim(),
                fromDate: this.fromDateInput.trim(),
                toDate: this.toDateInput.trim(),
                includeCancelled: this.includeCancelled
            }),
            restore: (state) => {
                const parsed = state as Partial<TreatmentsListState>;

                this.searchInput = typeof parsed.search === 'string' ? parsed.search : '';
                this.fromDateInput = typeof parsed.fromDate === 'string' ? parsed.fromDate : '';
                this.toDateInput = typeof parsed.toDate === 'string' ? parsed.toDate : '';
                this.includeCancelled = parsed.includeCancelled === true;
                this.activeIncludeCancelled.set(this.includeCancelled);
                this.activeSearch.set(this.searchInput.trim());
                this.activeFromDate.set(this.fromDateInput.trim());
                this.activeToDate.set(this.toDateInput.trim());
            }
        }
    });

    readonly loading = this.list.loading;
    readonly error = this.list.error;

    readonly rawItems = this.list.items;
    readonly totalItems = this.list.totalItems;
    readonly rowsPerPageOptions = this.list.rowsPerPageOptions;
    readonly pageSize = this.list.pageSize;
    readonly first = this.list.first;
    readonly currentPage = this.list.currentPage;

    readonly activeSearch = signal('');
    readonly activeFromDate = signal('');
    readonly activeToDate = signal('');
    readonly activeIncludeCancelled = signal(false);

    searchInput = '';
    fromDateInput = '';
    toDateInput = '';
    includeCancelled = false;
    readonly displayedRows = computed(() => this.rawItems());

    ngOnInit(): void {
        if (!this.list.restore()) {
            this.list.goToFirstPage();
        }

        this.list.startInitialLoad();
    }

    applyFilters(): void {
        let from = this.fromDateInput?.trim() ?? '';
        let to = this.toDateInput?.trim() ?? '';

        if (from && to && from > to) {
            const t = from;

            from = to;
            to = t;
            this.fromDateInput = from;
            this.toDateInput = to;
        }

        this.activeSearch.set(this.searchInput.trim());
        this.activeFromDate.set(from);
        this.activeToDate.set(to);
        this.activeIncludeCancelled.set(this.includeCancelled);
        this.list.loadFirstPage();
    }

    /** Boş listede "uyan kayıt yok" mu "henüz yok" mu gösterileceği. */
    hasActiveFilters(): boolean {
        return !!(this.activeSearch().trim() || this.activeFromDate() || this.activeToDate() || this.activeIncludeCancelled());
    }

    resetFilters(): void {
        this.searchInput = '';
        this.fromDateInput = '';
        this.toDateInput = '';
        this.includeCancelled = false;
        this.activeSearch.set('');
        this.activeFromDate.set('');
        this.activeToDate.set('');
        this.activeIncludeCancelled.set(false);
        this.list.resetToFirstPage();
    }

    clearContextFilter(): void {
        this.contextPetId.set('');
        void this.router.navigate([], { queryParams: CLEAR_CONTEXT_FILTER_QUERY, queryParamsHandling: 'merge', replaceUrl: true });
        this.list.loadFirstPage();
    }

    reload(): void {
        this.list.reload();
    }

}
