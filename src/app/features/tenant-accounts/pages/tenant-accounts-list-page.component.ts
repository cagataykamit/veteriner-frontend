import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TENANT_ACCOUNTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { subscriptionPlanLabel } from '@/app/entities/subscription/utils/subscription-plan.utils';
import {
    DEFAULT_TENANT_ACCOUNT_FILTER,
    daysUntilDeletionRequest,
    readTenantAccountFilter,
    TENANT_DELETION_STATUS_LABELS,
    TENANT_DELETION_STATUS_SEVERITIES,
    TENANT_SUBSCRIPTION_STATE_LABELS,
    TENANT_SUBSCRIPTION_STATE_SEVERITIES,
    tenantAccountFilterQuery,
    type TenantAccountFilter,
    type TenantAccountListItemDto,
    type TenantAccountScope,
    type TenantDeletionRequestDto,
    type TenantSubscriptionState
} from '@/app/features/tenant-accounts/models/tenant-account.model';
import { TenantAccountsService } from '@/app/features/tenant-accounts/services/tenant-accounts.service';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppListFiltersComponent } from '@/app/shared/ui/list-filters/app-list-filters.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { SearchInputComponent } from '@/app/shared/ui/search-input/search-input.component';
import { AppStatusTagComponent, type StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatDateDisplay, formatDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { fileNameFromContentDisposition, triggerBlobDownload } from '@/app/shared/utils/file-download.utils';

const CSV_FALLBACK_NAME = 'vetinity-klinik-hesaplari.csv';

/**
 * Platform yöneticisi: klinik hesapları (TENANT_CLOSURE_AND_DELETION_API_CONTRACT.md §9). Ana filtre açık/kapalı/tümü (varsayılan açık,
 * sayılarıyla); ikinci filtre abonelik durumu; iç hesaplar gizlenebilir; arama kurum, sahip adı ve e-postada. Filtre adres çubuğunda
 * durur. Kapalı hesaplarda kapanış tarihi ve kalıcı silme talebine kalan gün görünür. Tamamlanmış kalıcı silmeler altta (ADR-058 K9).
 */
@Component({
    selector: 'app-tenant-accounts-list-page',
    standalone: true,
    imports: [
        FormsModule,
        RouterLink,
        ButtonModule,
        CheckboxModule,
        SelectModule,
        SelectButtonModule,
        TableModule,
        AppListHeaderComponent,
        AppListFiltersComponent,
        FilterFieldComponent,
        SearchInputComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppEmptyStateComponent,
        AppStatusTagComponent,
        AppRowActionButtonComponent
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="card">
            <app-list-header title="Klinik hesapları" [count]="list()?.totalItems">
                <div hint>
                    <span class="block text-sm text-muted-color">Kim deneme açtı, kim ödüyor, hangi hesap kapalı. Yalnız Vetinity platform yöneticisi görür.</span>
                    <app-filter-field class="mt-3 mb-1 sm:!w-auto" label="Hesap" labelId="lblTaScope" width="select">
                        <p-selectbutton [options]="scopeOptions()" [ngModel]="filter().status" (ngModelChange)="setScope($event)" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabelledBy="lblTaScope" data-testid="ta-scope" />
                    </app-filter-field>
                </div>
                <app-filter-field label="Arama" labelFor="taSearch" [active]="!!filter().search" width="grow">
                    <app-search-input inputId="taSearch" hint="Kurum, sahip adı ya da e-posta" [(value)]="searchInput" (searchRequested)="applySearch()" />
                </app-filter-field>
                <button actions pButton type="button" severity="secondary" [disabled]="exporting()" (click)="exportCsv()" data-testid="ta-export"><i [class]="exporting() ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>CSV indir</button>
                <app-list-filters (clear)="resetFilters()">
                    <app-filter-field label="Abonelik" labelId="lblTaState" [active]="!!filter().state" width="select">
                        <p-select
                            ariaLabelledBy="lblTaState"
                            inputId="taState"
                            [options]="stateOptions"
                            [ngModel]="filter().state"
                            (ngModelChange)="setState($event)"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Tümü"
                            class="w-full"
                            [showClear]="true"
                            data-testid="ta-state"
                        />
                    </app-filter-field>
                    <app-filter-field label="İç hesaplar" labelFor="taInternal" [active]="filter().excludeInternal" width="select">
                        <div class="flex items-center gap-2 h-full min-h-10">
                            <p-checkbox inputId="taInternal" [binary]="true" [ngModel]="filter().excludeInternal" (ngModelChange)="setExcludeInternal($event)" data-testid="ta-internal" />
                            <label for="taInternal" class="text-sm">Tanıtım ve test hesaplarını gizle</label>
                        </div>
                    </app-filter-field>
                </app-list-filters>
            </app-list-header>

            @if (exportError(); as message) {
                <p class="mt-3 mb-0 text-sm text-red-600 dark:text-red-400" role="alert">{{ message }}</p>
            }

            <div class="mt-4">
                @if (loading() && !list()) {
                    <app-loading-state message="Klinik hesapları yükleniyor…" />
                } @else if (error()) {
                    <app-error-state [detail]="error()!" (retry)="load()" />
                } @else if (rows().length === 0) {
                    <app-empty-state [message]="emptyMessage()" />
                } @else {
                    <div class="overflow-x-auto">
                        <p-table [value]="rows()" dataKey="id" [tableStyle]="{ 'min-width': '60rem' }">
                            <ng-template #header>
                                <tr>
                                    <th>Kurum</th>
                                    <th>Sahip</th>
                                    <th>İletişim</th>
                                    @if (filter().status === 'Closed') {
                                        <th>Kapanış</th>
                                        <th>Kalıcı silme talebine</th>
                                    } @else {
                                        <th>Abonelik</th>
                                        <th>Son etkinlik</th>
                                    }
                                    <th style="width: 4rem"><span class="sr-only">İşlem</span></th>
                                </tr>
                            </ng-template>
                            <ng-template #body let-row>
                                <tr data-testid="ta-row">
                                    <td>
                                        <a [routerLink]="[base, row.id]" class="font-medium text-color no-underline hover:underline">{{ row.name }}</a>
                                        <div class="flex flex-wrap items-center gap-1 mt-1">
                                            <span class="text-xs text-muted-color">Kayıt {{ date(row.createdAtUtc) }}</span>
                                            @if (row.status === 'Closed' && filter().status !== 'Closed') {
                                                <app-status-tag label="Kapalı" severity="warn" data-testid="ta-row-closed" />
                                            }
                                            @if (row.isInternal) {
                                                <app-status-tag label="İç hesap" severity="contrast" data-testid="ta-row-internal" />
                                            }
                                        </div>
                                    </td>
                                    <td>
                                        @if (row.owner; as o) {
                                            <div>{{ o.name || '—' }}</div>
                                            <div class="text-xs text-muted-color break-all">{{ o.email }}</div>
                                        } @else {
                                            <span class="text-muted-color">—</span>
                                        }
                                    </td>
                                    <td class="text-sm">
                                        <div>{{ row.phone || '—' }}</div>
                                        <div class="text-xs text-muted-color">{{ row.city || '' }}</div>
                                    </td>
                                    @if (filter().status === 'Closed') {
                                        <td class="whitespace-nowrap">{{ row.closedAtUtc ? date(row.closedAtUtc) : '—' }}</td>
                                        <td class="text-sm" data-testid="ta-row-deletion-days">
                                            <div>{{ deletionText(row) }}</div>
                                            @if (row.openDeletionStatus) {
                                                <app-status-tag class="inline-block mt-1" [label]="deletionLabel(row)" [severity]="deletionSeverity(row)" data-testid="ta-row-deletion" />
                                            }
                                        </td>
                                    } @else {
                                        <td>
                                            <div class="flex flex-wrap items-center gap-1">
                                                <app-status-tag [label]="stateLabel(row)" [severity]="stateSeverity(row)" data-testid="ta-row-state" />
                                                <span class="text-sm">{{ plan(row) }}</span>
                                            </div>
                                            <div class="text-xs text-muted-color mt-1">{{ subscriptionNote(row) }}</div>
                                        </td>
                                        <td class="whitespace-nowrap text-sm">{{ row.lastActivityAtUtc ? dateTime(row.lastActivityAtUtc) : 'Yok' }}</td>
                                    }
                                    <td><app-row-action-button action="detail" [link]="[base, row.id]" /></td>
                                </tr>
                            </ng-template>
                        </p-table>
                    </div>
                }
            </div>
        </div>

        @if (deleted().length > 0) {
            <div class="card" data-testid="ta-deleted">
                <h2 class="text-lg font-semibold mt-0 mb-1">Silinen hesaplar</h2>
                <p class="mt-0 mb-3 text-sm text-muted-color">Kalıcı silme izi: kim istedi, kim onayladı, kim yürüttü ve yedeğin yeri. Hesap kaydı artık yok.</p>
                <div class="overflow-x-auto">
                    <p-table [value]="deleted()" dataKey="id" [tableStyle]="{ 'min-width': '52rem' }">
                        <ng-template #header>
                            <tr>
                                <th>Hesap</th>
                                <th>Silinme</th>
                                <th>İsteyen / onaylayan / yürüten</th>
                                <th>Yedek</th>
                            </tr>
                        </ng-template>
                        <ng-template #body let-row>
                            <tr data-testid="ta-deleted-row">
                                <td class="font-medium">{{ row.tenantName }}</td>
                                <td class="whitespace-nowrap">{{ dateTime(row.completion?.completedAtUtc) }}</td>
                                <td class="text-sm">{{ row.requestedByName }} / {{ row.approval?.approvedByName || '—' }} / {{ row.completion?.completedByName || '—' }}</td>
                                <td class="text-sm break-all">{{ row.backup?.directory || '—' }}</td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>
            </div>
        }
    `
})
export class TenantAccountsListPageComponent implements OnInit {
    private readonly service = inject(TenantAccountsService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    readonly base = TENANT_ACCOUNTS_ROUTE;
    readonly stateOptions = (Object.keys(TENANT_SUBSCRIPTION_STATE_LABELS) as TenantSubscriptionState[]).map((value) => ({
        value,
        label: TENANT_SUBSCRIPTION_STATE_LABELS[value]
    }));

    readonly filter = signal<TenantAccountFilter>(DEFAULT_TENANT_ACCOUNT_FILTER);
    readonly list = signal<{ items: TenantAccountListItemDto[]; totalItems: number; counts: { open: number; closed: number } } | null>(null);
    readonly deleted = signal<TenantDeletionRequestDto[]>([]);
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly exporting = signal(false);
    readonly exportError = signal<string | null>(null);
    searchInput = '';

    readonly rows = computed(() => this.list()?.items ?? []);

    /** "Açık 2 · Kapalı 1 · Tümü 3": sayılar abonelik, iç hesap ve arama filtresiyle gelir. */
    readonly scopeOptions = computed(() => {
        const counts = this.list()?.counts;
        const label = (text: string, n: number | undefined): string => (n === undefined ? text : `${text} ${n}`);

        return [
            { value: 'Open' as TenantAccountScope, label: label('Açık', counts?.open) },
            { value: 'Closed' as TenantAccountScope, label: label('Kapalı', counts?.closed) },
            { value: 'All' as TenantAccountScope, label: label('Tümü', counts ? counts.open + counts.closed : undefined) }
        ];
    });

    readonly emptyMessage = computed(() => {
        const f = this.filter();

        if (f.search || f.state || f.excludeInternal) {
            return 'Filtreyle eşleşen hesap yok.';
        }

        return f.status === 'Closed' ? 'Kapalı hesap yok.' : f.status === 'Open' ? 'Açık hesap yok.' : 'Henüz klinik hesabı yok.';
    });

    ngOnInit(): void {
        const initial = readTenantAccountFilter(this.route.snapshot.queryParamMap);

        this.filter.set(initial);
        this.searchInput = initial.search;
        this.load();
        // Silme izi ayrı okunur; yüklenemezse liste yine çalışır.
        this.service.deleted().subscribe({ next: (page) => this.deleted.set(page.items), error: () => this.deleted.set([]) });
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service.list(this.filter()).subscribe({
            next: (page) => {
                this.list.set(page);
                this.loading.set(false);
            },
            error: (e: unknown) => {
                this.error.set(e instanceof Error ? e.message : 'Klinik hesapları yüklenemedi.');
                this.loading.set(false);
            }
        });
    }

    setScope(status: TenantAccountScope): void {
        this.apply({ ...this.filter(), status });
    }

    setState(state: TenantSubscriptionState | null): void {
        this.apply({ ...this.filter(), state: state ?? null });
    }

    setExcludeInternal(excludeInternal: boolean): void {
        this.apply({ ...this.filter(), excludeInternal: !!excludeInternal });
    }

    applySearch(): void {
        this.apply({ ...this.filter(), search: this.searchInput.trim() });
    }

    /** Ana filtre (açık/kapalı) kalır; ikinci filtreler ve arama temizlenir. */
    resetFilters(): void {
        this.searchInput = '';
        this.apply({ ...DEFAULT_TENANT_ACCOUNT_FILTER, status: this.filter().status });
    }

    exportCsv(): void {
        this.exporting.set(true);
        this.exportError.set(null);
        this.service.exportCsv(this.filter()).subscribe({
            next: (res) => {
                if (res.body) {
                    triggerBlobDownload(res.body, fileNameFromContentDisposition(res.headers.get('Content-Disposition')) ?? CSV_FALLBACK_NAME);
                }

                this.exporting.set(false);
            },
            error: (e: unknown) => {
                this.exporting.set(false);
                this.exportError.set(e instanceof Error ? e.message : 'CSV indirilemedi.');
            }
        });
    }

    plan(row: TenantAccountListItemDto): string {
        return row.planCode ? subscriptionPlanLabel(row.planCode, null) : '';
    }

    subscriptionNote(row: TenantAccountListItemDto): string {
        const parts: string[] = [];

        if (row.accountState === 'Trial' && row.trialEndsAtUtc) {
            parts.push(`Deneme bitişi ${formatDateDisplay(row.trialEndsAtUtc)}`);
        }

        if (row.discountCode) {
            parts.push(`Kod ${row.discountCode}`);
        }

        if (row.exampleClinicLoaded) {
            parts.push('Örnek klinikle başladı');
        }

        return parts.join(' · ');
    }

    deletionText(row: TenantAccountListItemDto): string {
        if (!row.deletionRequestableAtUtc) {
            return 'Kapanış tarihi yok';
        }

        // Yalnız kapanış süresi; son 30 günde kullanım gibi diğer koşullar ayrıntı sayfasındadır.
        const days = daysUntilDeletionRequest(row.deletionRequestableAtUtc);

        return days > 0 ? `${days} gün kaldı` : '30 günlük süre doldu';
    }

    stateLabel(row: TenantAccountListItemDto): string {
        return TENANT_SUBSCRIPTION_STATE_LABELS[row.accountState];
    }

    stateSeverity(row: TenantAccountListItemDto): StatusTagSeverity {
        return TENANT_SUBSCRIPTION_STATE_SEVERITIES[row.accountState];
    }

    deletionLabel(row: TenantAccountListItemDto): string {
        return row.openDeletionStatus ? TENANT_DELETION_STATUS_LABELS[row.openDeletionStatus] : '';
    }

    deletionSeverity(row: TenantAccountListItemDto): StatusTagSeverity {
        return row.openDeletionStatus ? TENANT_DELETION_STATUS_SEVERITIES[row.openDeletionStatus] : 'secondary';
    }

    date(value: string): string {
        return formatDateDisplay(value);
    }

    dateTime(value: string | null | undefined): string {
        return value ? formatDateTimeDisplay(value) : '—';
    }

    private apply(filter: TenantAccountFilter): void {
        this.filter.set(filter);
        void this.router.navigate([], { relativeTo: this.route, queryParams: tenantAccountFilterQuery(filter), queryParamsHandling: 'merge', replaceUrl: true });
        this.load();
    }
}
