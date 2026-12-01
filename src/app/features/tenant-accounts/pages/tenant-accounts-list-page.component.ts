import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TENANT_ACCOUNTS_ROUTE } from '@/app/core/routing/panel-navigation';
import {
    TENANT_DELETION_STATUS_LABELS,
    TENANT_DELETION_STATUS_SEVERITIES,
    TENANT_STATUS_LABELS,
    TENANT_STATUS_SEVERITIES,
    type TenantAccountListItemDto,
    type TenantDeletionRequestDto
} from '@/app/features/tenant-accounts/models/tenant-account.model';
import { TenantAccountsService } from '@/app/features/tenant-accounts/services/tenant-accounts.service';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { AppStatusTagComponent, type StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatDateDisplay, formatDateTimeDisplay } from '@/app/shared/utils/date.utils';

/** Platform yöneticisi: klinik hesapları, durumları ve tamamlanmış kalıcı silmeler (ADR-058 K9). */
@Component({
    selector: 'app-tenant-accounts-list-page',
    standalone: true,
    imports: [
        FormsModule,
        RouterLink,
        IconFieldModule,
        InputIconModule,
        InputTextModule,
        TableModule,
        AppPageHeaderComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppEmptyStateComponent,
        AppStatusTagComponent,
        AppRowActionButtonComponent
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header title="Klinik hesapları" description="Hesabı kapatma, yeniden açma ve kalıcı silme talebi. Kalıcı silme kapanıştan 30 gün sonra, iki onayla ve önce yedek alınarak yapılır. Yalnız Vetinity platform yöneticisi görür." />

        <div class="card">
            @if (loading() && rows().length === 0) {
                <app-loading-state message="Klinik hesapları yükleniyor…" />
            } @else if (error()) {
                <app-error-state [detail]="error()!" (retry)="load()" />
            } @else {
                <p-iconfield class="block mb-3 max-w-md">
                    <p-inputicon class="pi pi-search" />
                    <input pInputText type="search" class="w-full" placeholder="Hesap adıyla ara" aria-label="Hesap adıyla ara" [ngModel]="search()" (ngModelChange)="search.set($event)" data-testid="ta-search" />
                </p-iconfield>
                @if (filtered().length === 0) {
                    <app-empty-state [message]="rows().length === 0 ? 'Henüz klinik hesabı yok.' : 'Aramayla eşleşen hesap yok.'" />
                } @else {
                    <div class="overflow-x-auto">
                        <p-table [value]="filtered()" dataKey="id" [tableStyle]="{ 'min-width': '44rem' }">
                            <ng-template #header>
                                <tr>
                                    <th>Hesap</th>
                                    <th>Durum</th>
                                    <th>Açılış</th>
                                    <th>Kapanış</th>
                                    <th style="width: 4rem"><span class="sr-only">İşlem</span></th>
                                </tr>
                            </ng-template>
                            <ng-template #body let-row>
                                <tr data-testid="ta-row">
                                    <td>
                                        <a [routerLink]="[base, row.id]" class="font-medium text-color no-underline hover:underline">{{ row.name }}</a>
                                    </td>
                                    <td>
                                        <div class="flex flex-wrap gap-1">
                                            <app-status-tag [label]="statusLabel(row)" [severity]="statusSeverity(row)" />
                                            @if (row.openDeletionStatus) {
                                                <app-status-tag [label]="deletionLabel(row)" [severity]="deletionSeverity(row)" data-testid="ta-row-deletion" />
                                            }
                                        </div>
                                    </td>
                                    <td class="whitespace-nowrap">{{ date(row.createdAtUtc) }}</td>
                                    <td class="whitespace-nowrap">{{ row.closedAtUtc ? date(row.closedAtUtc) : '—' }}</td>
                                    <td><app-row-action-button action="detail" [link]="[base, row.id]" /></td>
                                </tr>
                            </ng-template>
                        </p-table>
                    </div>
                }
            }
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

    readonly base = TENANT_ACCOUNTS_ROUTE;

    readonly rows = signal<TenantAccountListItemDto[]>([]);
    readonly deleted = signal<TenantDeletionRequestDto[]>([]);
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly search = signal('');

    readonly filtered = computed(() => {
        const q = this.search().trim().toLocaleLowerCase('tr-TR');
        return q ? this.rows().filter((r) => r.name.toLocaleLowerCase('tr-TR').includes(q)) : this.rows();
    });

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service.list().subscribe({
            next: (page) => {
                this.rows.set(page.items);
                this.loading.set(false);
            },
            error: (e: unknown) => {
                this.error.set(e instanceof Error ? e.message : 'Klinik hesapları yüklenemedi.');
                this.loading.set(false);
            }
        });
        // Silme izi ayrı okunur; yüklenemezse liste yine çalışır.
        this.service.deleted().subscribe({ next: (page) => this.deleted.set(page.items), error: () => this.deleted.set([]) });
    }

    statusLabel(row: TenantAccountListItemDto): string {
        return TENANT_STATUS_LABELS[row.status];
    }

    statusSeverity(row: TenantAccountListItemDto): StatusTagSeverity {
        return TENANT_STATUS_SEVERITIES[row.status];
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
}
