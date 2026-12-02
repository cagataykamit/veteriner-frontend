import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { siteRootUrl } from '@site-engine';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule, type PaginatorState } from 'primeng/paginator';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { ClinicAddressGrantDialogComponent, type ClinicAddressGrantSubmit } from '@/app/features/clinic-addresses/components/clinic-address-grant-dialog.component';
import { CLINIC_ADDRESS_STATE_OPTIONS, isAddressRightExhausted, siteStatus, type ClinicAddressListItemDto, type ClinicAddressState } from '@/app/features/clinic-addresses/models/clinic-address.model';
import { ClinicAddressesService } from '@/app/features/clinic-addresses/services/clinic-addresses.service';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { SearchInputComponent } from '@/app/shared/ui/search-input/search-input.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';
import { environment } from '@/environments/environment';

const PAGE_SIZE = 50;

/**
 * Platform yöneticisi: klinik sitesi olan bütün klinikler, adresleri ve adres değiştirme hakları (ADR-045 K10; sözleşme §4.1). Arama ve
 * filtre sunucuda. Hakkı biten satır vurgulanır; "Ek hak ver" o satırın sitesine hak verir, adres yazılmaz. Liste erişimi ve hak verme
 * denetim kaydına yazılır. Telefonda tablo yerine kart.
 */
@Component({
    selector: 'app-clinic-addresses-page',
    standalone: true,
    imports: [
        NgTemplateOutlet,
        FormsModule,
        ButtonModule,
        PaginatorModule,
        SelectButtonModule,
        TableModule,
        ToastModule,
        AppPageHeaderComponent,
        FilterFieldComponent,
        SearchInputComponent,
        AppStatusTagComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppEmptyStateComponent,
        ClinicAddressGrantDialogComponent
    ],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />
        <app-page-header
            title="Klinik adresleri"
            description="Klinik sitesi olan klinikler, adresleri ve adres değiştirme hakları. Yayınlanmış site adresi en çok 3 kez değiştirilebilir; hakkı biten kliniğe buradan ek hak verilir. Yalnız Vetinity platform yöneticisi görür."
        />

        <div class="card">
            <div class="flex flex-col md:flex-row md:items-end gap-3 mb-4">
                <app-filter-field label="Ara" labelFor="caSearch" [active]="!!appliedSearch()">
                    <app-search-input inputId="caSearch" hint="Kurum, klinik, adres, bağlantı ya da e-posta" placeholder="Kurum, klinik, adres ya da e-posta" [(value)]="searchInput" (searchRequested)="applySearch()" />
                </app-filter-field>
                <div class="shrink-0">
                    <span id="caStateLabel" class="block text-xs font-medium mb-1 text-muted-color">Durum</span>
                    <p-selectbutton
                        [options]="stateOptions"
                        optionLabel="label"
                        optionValue="value"
                        [allowEmpty]="false"
                        ariaLabelledBy="caStateLabel"
                        [ngModel]="state()"
                        (ngModelChange)="setState($event)"
                        styleClass="flex-wrap"
                        data-testid="ca-state"
                    />
                </div>
            </div>

            @if (error(); as message) {
                <app-error-state [detail]="message" (retry)="load()" />
            } @else if (loading() && rows().length === 0) {
                <app-loading-state message="Klinik adresleri yükleniyor…" />
            } @else if (rows().length === 0) {
                <app-empty-state [message]="emptyMessage()" iconClass="pi pi-globe" />
            } @else {
                <p class="mt-0 mb-3 text-sm text-muted-color" data-testid="ca-count">{{ total() }} klinik</p>

                <!-- Masaüstü: tablo -->
                <div class="hidden md:block">
                    <p-table [value]="rows()" dataKey="siteId" [loading]="loading()" [tableStyle]="{ 'min-width': '60rem' }">
                        <ng-template #header>
                            <tr>
                                <th>Klinik / kurum</th>
                                <th>Site adresi</th>
                                <th>Kullanılan hak</th>
                                <th>Ek hak</th>
                                <th>Durum</th>
                                <th>Kurum sahibi</th>
                                <th>Son adres değişikliği</th>
                                <th><span class="sr-only">İşlem</span></th>
                            </tr>
                        </ng-template>
                        <ng-template #body let-row>
                            <tr [class]="isExhausted(row) ? exhaustedRowClass : ''" [attr.data-exhausted]="isExhausted(row)" data-testid="ca-row">
                                <td>
                                    <div class="font-medium">{{ row.clinicName }}</div>
                                    <div class="text-sm text-muted-color">{{ row.tenantName }}</div>
                                </td>
                                <td><ng-container *ngTemplateOutlet="address; context: { $implicit: row }" /></td>
                                <td><ng-container *ngTemplateOutlet="rights; context: { $implicit: row }" /></td>
                                <td class="tabular-nums" data-testid="ca-granted">{{ granted(row) }}</td>
                                <td>
                                    @let s = status(row);
                                    <app-status-tag [label]="s.label" [severity]="s.severity" />
                                </td>
                                <td><ng-container *ngTemplateOutlet="owner; context: { $implicit: row }" /></td>
                                <td class="whitespace-nowrap">{{ lastChange(row) }}</td>
                                <td class="text-right"><ng-container *ngTemplateOutlet="grantButton; context: { $implicit: row }" /></td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>

                <!-- Telefon: her klinik bir kart -->
                <ul class="md:hidden list-none m-0 p-0 flex flex-col gap-3">
                    @for (row of rows(); track row.siteId) {
                        <li class="rounded-border border p-3" [class]="isExhausted(row) ? exhaustedCardClass : 'border-surface'" [attr.data-exhausted]="isExhausted(row)" data-testid="ca-card">
                            <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <div class="font-semibold">{{ row.clinicName }}</div>
                                    <div class="text-sm text-muted-color">{{ row.tenantName }}</div>
                                </div>
                                @let s = status(row);
                                <app-status-tag class="shrink-0" [label]="s.label" [severity]="s.severity" />
                            </div>
                            <div class="mt-2"><ng-container *ngTemplateOutlet="address; context: { $implicit: row }" /></div>
                            <dl class="grid grid-cols-2 gap-x-3 gap-y-2 mt-3 mb-0 text-sm">
                                <div>
                                    <dt class="text-muted-color">Kullanılan hak</dt>
                                    <dd class="m-0"><ng-container *ngTemplateOutlet="rights; context: { $implicit: row }" /></dd>
                                </div>
                                <div>
                                    <dt class="text-muted-color">Ek hak</dt>
                                    <dd class="m-0 tabular-nums">{{ granted(row) }}</dd>
                                </div>
                                <div class="col-span-2">
                                    <dt class="text-muted-color">Kurum sahibi</dt>
                                    <dd class="m-0"><ng-container *ngTemplateOutlet="owner; context: { $implicit: row }" /></dd>
                                </div>
                                <div class="col-span-2">
                                    <dt class="text-muted-color">Son adres değişikliği</dt>
                                    <dd class="m-0">{{ lastChange(row) }}</dd>
                                </div>
                            </dl>
                            <div class="mt-3"><ng-container *ngTemplateOutlet="grantButton; context: { $implicit: row }" /></div>
                        </li>
                    }
                </ul>

                @if (total() > pageSize) {
                    <p-paginator [rows]="pageSize" [totalRecords]="total()" [first]="(page() - 1) * pageSize" (onPageChange)="onPage($event)" />
                }
            }
        </div>

        <ng-template #address let-row>
            <a [href]="siteUrl(row.slug)" target="_blank" rel="noopener" class="font-mono text-sm break-all" data-testid="ca-link"
                >vetinity.com/k/{{ row.slug }}<i class="pi pi-external-link text-xs ml-1" aria-hidden="true"></i><span class="sr-only"> (yeni sekmede açılır)</span></a
            >
            @if (row.previousSlugs.length > 0) {
                <details class="mt-1 text-sm" data-testid="ca-previous">
                    <summary class="cursor-pointer text-muted-color">{{ row.previousSlugs.length }} eski adres</summary>
                    <ul class="list-none m-0 mt-1 p-0 flex flex-col gap-0.5 font-mono text-muted-color">
                        @for (old of row.previousSlugs; track old) {
                            <li class="break-all">{{ old }}</li>
                        }
                    </ul>
                </details>
            }
        </ng-template>

        <ng-template #rights let-row>
            <span class="tabular-nums" data-testid="ca-rights">{{ row.addressChangesUsed }} / {{ row.addressChangesTotal }}</span>
            @if (isExhausted(row)) {
                <app-status-tag class="ml-2" label="Hakkı bitti" severity="warn" />
            }
        </ng-template>

        <ng-template #owner let-row>
            @if (row.owner; as o) {
                @if (o.name) {
                    <div>{{ o.name }}</div>
                }
                <a [href]="'mailto:' + o.email" class="text-sm break-all">{{ o.email }}</a>
            } @else {
                <span class="text-muted-color">Kayıtlı üye yok</span>
            }
        </ng-template>

        <ng-template #grantButton let-row>
            <button pButton type="button" size="small" class="whitespace-nowrap" [outlined]="!isExhausted(row)" (click)="openGrant(row)" [attr.aria-label]="'Ek hak ver: ' + row.clinicName" data-testid="ca-grant"><i class="p-button-icon pi pi-plus"></i>Ek hak ver</button>
        </ng-template>

        <app-clinic-address-grant-dialog [(visible)]="grantOpen" [row]="grantRow()" [busy]="granting()" [error]="grantError()" (submitted)="grant($event)" />
    `
})
export class ClinicAddressesPageComponent implements OnInit {
    private readonly service = inject(ClinicAddressesService);
    private readonly messages = inject(MessageService);

    readonly pageSize = PAGE_SIZE;
    readonly stateOptions = CLINIC_ADDRESS_STATE_OPTIONS;
    /** Hakkı biten satır ve kart: uyarı tonu (amber), yalnız durumu bildirir. */
    readonly exhaustedRowClass = 'bg-amber-50! dark:bg-amber-950/30!';
    readonly exhaustedCardClass = 'border-amber-400 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30';

    readonly searchInput = signal('');
    /** Sunucuya giden arama; yazarken değil, arama istenince değişir. */
    readonly appliedSearch = signal('');
    readonly state = signal<ClinicAddressState>('All');
    readonly page = signal(1);
    readonly rows = signal<ClinicAddressListItemDto[]>([]);
    readonly total = signal(0);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);

    readonly grantOpen = signal(false);
    readonly grantRow = signal<ClinicAddressListItemDto | null>(null);
    readonly granting = signal(false);
    readonly grantError = signal<string | null>(null);

    readonly isExhausted = isAddressRightExhausted;
    readonly status = siteStatus;

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service.list({ search: this.appliedSearch(), state: this.state(), page: this.page(), pageSize: PAGE_SIZE }).subscribe({
            next: (result) => {
                this.rows.set(result.items);
                this.total.set(result.totalItems);
                this.loading.set(false);
            },
            error: (err: unknown) => {
                this.loading.set(false);
                this.error.set(err instanceof Error && err.message ? err.message : 'Klinik adresleri yüklenemedi.');
            }
        });
    }

    applySearch(): void {
        this.appliedSearch.set(this.searchInput().trim());
        this.page.set(1);
        this.load();
    }

    setState(state: ClinicAddressState): void {
        this.state.set(state);
        this.page.set(1);
        this.load();
    }

    onPage(event: PaginatorState): void {
        this.page.set((event.page ?? 0) + 1);
        this.load();
    }

    emptyMessage(): string {
        if (this.appliedSearch()) {
            return 'Aramaya uyan klinik sitesi yok.';
        }

        switch (this.state()) {
            case 'Exhausted':
                return 'Hakkı biten klinik yok.';
            case 'Published':
                return 'Yayında klinik sitesi yok.';
            case 'Draft':
                return 'Taslakta bekleyen klinik sitesi yok.';
            default:
                return 'Henüz klinik sitesi açan klinik yok.';
        }
    }

    siteUrl(slug: string): string {
        return siteRootUrl(environment.siteBaseUrl, slug);
    }

    granted(row: ClinicAddressListItemDto): string {
        return row.addressChangesGranted > 0 ? `+${row.addressChangesGranted}` : '—';
    }

    lastChange(row: ClinicAddressListItemDto): string {
        return row.lastAddressChangeAtUtc ? formatDateDisplay(row.lastAddressChangeAtUtc) : 'Değişmedi';
    }

    openGrant(row: ClinicAddressListItemDto): void {
        this.grantRow.set(row);
        this.grantError.set(null);
        this.grantOpen.set(true);
    }

    grant({ additionalChanges, reason }: ClinicAddressGrantSubmit): void {
        const row = this.grantRow();

        if (!row || this.granting()) {
            return;
        }

        this.granting.set(true);
        this.grantError.set(null);
        this.service.grantAddressChanges(row.slug, additionalChanges, reason).subscribe({
            next: (site) => {
                this.granting.set(false);
                this.grantOpen.set(false);
                this.messages.add({ severity: 'success', summary: 'Ek hak verildi', detail: `${row.clinicName}: kalan değiştirme hakkı ${site.addressChangesRemaining ?? '—'}.` });
                this.load();
            },
            error: (err: unknown) => {
                this.granting.set(false);
                this.grantError.set(err instanceof Error && err.message ? err.message : 'Hak verilemedi.');
            }
        });
    }
}
