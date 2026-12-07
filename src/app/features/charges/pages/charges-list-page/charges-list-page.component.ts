import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule } from 'primeng/paginator';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import type { TableLazyLoadEvent } from 'primeng/table';
import { AuthService } from '@/app/core/auth/auth.service';
import { CHARGES_CORRECT_CLAIM, CHARGES_CREATE_CLAIM, EDOCUMENTS_ISSUE_CLAIM, PAYMENTS_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { EDocumentIssueDialogComponent } from '@/app/entities/e-document/components/e-document-issue-dialog.component';
import type { EDocumentSource } from '@/app/entities/e-document/models/e-document.model';
import { consumeEDocumentResume } from '@/app/entities/e-document/utils/e-document-resume';
import { ChargeCorrectionDialogComponent } from '@/app/features/charges/components/charge-correction-dialog.component';
import type { ChargeVm } from '@/app/entities/charge/models/charge-vm.model';
import { ChargeDueDateDialogComponent, type ChargeDueDateTarget } from '@/app/entities/charge/components/charge-due-date-dialog.component';
import { chargeDueStatus, istanbulTodayYmd } from '@/app/entities/charge/utils/charge-due-date.utils';
import { ChargesService } from '@/app/features/charges/services/charges.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { AppPhoneListComponent, type PhoneListAction, type PhoneListItem } from '@/app/shared/ui/phone-list/app-phone-list.component';
import { formatUtcIsoAsLocalTimeDisplay } from '@/app/shared/utils/date.utils';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { addTracedToastOnOpen } from '@/app/shared/utils/toast-trace.utils';

@Component({
    selector: 'app-charges-list-page',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterLink,
        TableModule,
        PaginatorModule,
        ButtonModule,
        ClientSearchComponent,
        ChargeCorrectionDialogComponent,
        ChargeDueDateDialogComponent,
        EDocumentIssueDialogComponent,
        ReasonConfirmDialogComponent,
        AppListHeaderComponent,
        FilterFieldComponent,
        AppLoadingStateComponent,
        AppEmptyStateComponent,
        AppErrorStateComponent,
        AppStatusTagComponent,
        AppRowActionButtonComponent,
        AppPhoneListComponent,
        MoneyPipe,
        TrDateTimePipe,
        ToastModule
    ],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />
        <div class="card">
            <app-list-header class="mb-4" title="Ücretler" [count]="totalItems()">
                <app-filter-field label="Müşteri" labelFor="chargeClientFilter" [active]="!!clientId">
                    <app-client-search inputId="chargeClientFilter" placeholder="Müşteri ara…" [ngModel]="clientId" (ngModelChange)="onClientFilterChange($event)" />
                </app-filter-field>
                @if (canCreate && !ro.mutationBlocked()) {
                    <a actions routerLink="/panel/charges/new" [queryParams]="clientId ? { clientId } : null" pButton type="button" class="p-button-primary"><i class="pi pi-plus"></i>Yeni ücret</a>
                } @else if (canCreate) {
                    <button actions pButton type="button" [disabled]="true" class="p-button-secondary"><i class="pi pi-lock"></i>Yeni ücret (salt okunur)</button>
                }
            </app-list-header>

            @if (error()) {
                <app-error-state [detail]="error()!" (retry)="reload()" />
            } @else if (loading() && rows().length === 0) {
                <app-loading-state message="Ücret listesi yükleniyor…" />
            } @else if (!loading() && rows().length === 0) {
                <app-empty-state message="Ücret kaydı yok." hint="Filtreyi temizleyin veya yeni ücret ekleyin." />
            } @else {
                <!-- Telefonda ortak gün başlıklı satır listesi (G-04); tablo geniş ekranda. -->
                <app-phone-list class="sm:hidden" [items]="phoneItems()" [dayTotals]="true" [continuesBefore]="first() > 0" [continuesAfter]="first() + rows().length < totalItems()" />
                <!-- Kap div: PrimeNG sayfalayıcının kendi görünürlük stili sm:hidden'ı eziyor. -->
                <div class="sm:hidden mt-3">
                    <p-paginator
                        [rows]="pageSize()"
                        [totalRecords]="totalItems()"
                        [first]="first()"
                        [showCurrentPageReport]="true"
                        currentPageReportTemplate="{first} - {last} / {totalRecords}"
                        [rowsPerPageOptions]="[10, 20, 50]"
                        (onPageChange)="onLazyLoad($event)"
                    />
                </div>
                <div class="list-table max-sm:hidden">
                    <p-table
                        size="small"
                        [value]="rows()"
                        [lazy]="true"
                        [paginator]="true"
                        [rows]="pageSize()"
                        [first]="first()"
                        [totalRecords]="totalItems()"
                        [loading]="loading()"
                        [rowsPerPageOptions]="[10, 20, 50]"
                        [paginatorDropdownAppendTo]="'body'"
                        [showCurrentPageReport]="true"
                        currentPageReportTemplate="{first} - {last} / {totalRecords}"
                        (onLazyLoad)="onLazyLoad($event)"
                        [tableStyle]="{ 'min-width': '56rem' }"
                    >
                        <ng-template #header>
                            <tr class="whitespace-nowrap">
                                <th>Tarih</th>
                                <th>Müşteri</th>
                                <th>Hasta</th>
                                <th>Açıklama</th>
                                <th class="text-right">Tutar</th>
                                <th class="text-right">Kalan</th>
                                @if (hasRowActions) {
                                    <th>İşlemler</th>
                                }
                            </tr>
                        </ng-template>
                        <ng-template #body let-row>
                            <tr>
                                <td class="whitespace-nowrap" data-label="Tarih">{{ row.createdAtUtc | trDateTime }}</td>
                                <td data-label="Müşteri">
                                    <a [routerLink]="['/panel/clients', row.clientId]" class="block max-w-[9rem] truncate max-sm:max-w-none max-sm:whitespace-normal max-sm:break-words text-primary font-medium no-underline" [title]="row.clientName">{{ row.clientName }}</a>
                                </td>
                                <td data-label="Hasta">
                                    @if (row.petId) {
                                        <a [routerLink]="['/panel/pets', row.petId]" class="block max-w-[7rem] truncate max-sm:max-w-none max-sm:whitespace-normal max-sm:break-words text-primary font-medium no-underline" [title]="row.petName">{{ row.petName }}</a>
                                    } @else {
                                        —
                                    }
                                </td>
                                <td data-label="Açıklama">
                                    @if (row.isImported) {
                                        <app-status-tag label="Devir" severity="secondary" title="Eski programdan aktarılan açık bakiye; ciroya ve kasaya girmez" data-testid="charge-imported-tag" />
                                    }
                                    <div class="max-w-[11rem] max-sm:max-w-none max-sm:whitespace-normal max-sm:break-words truncate" [title]="row.description">{{ row.description }}</div>
                                    <!-- Miktar ve birim fiyat ayrı sütun yerine açıklamanın altında; tek adetlikte yazılmaz. -->
                                    @if (row.quantity !== 1) {
                                        <div class="text-xs text-muted-color whitespace-nowrap" data-testid="charge-quantity">{{ row.quantity }} × {{ row.unitPrice | money: row.currency || 'TRY' }}</div>
                                    }
                                <td class="text-right whitespace-nowrap font-medium" data-label="Tutar">
                                    {{ row.amount | money: row.currency || 'TRY' }}
                                    @if (row.eDocumentId) {
                                        <a routerLink="/panel/e-documents" [queryParams]="{ clientId: row.clientId }" class="block text-xs font-normal no-underline text-primary" title="Bu ücretin e-belgesi var; düzeltmek için önce belgeyi iptal edin.">Belgeli</a>
                                    }
                                </td>
                                <td class="text-right whitespace-nowrap" data-label="Kalan">
                                    @if (row.outstandingAmount === 0) {
                                        <app-status-tag label="Ödendi" severity="success" />
                                    } @else {
                                        <span class="font-medium">{{ row.outstandingAmount | money: row.currency || 'TRY' }}</span>
                                    }
                                    @if (dueStatus(row); as due) {
                                        <div class="mt-1"><app-status-tag [label]="due.label" [severity]="due.severity" data-testid="charge-due-tag" /></div>
                                    }
                                </td>
                                @if (hasRowActions) {
                                    <td class="whitespace-nowrap">
                                        <div class="flex items-center gap-1 max-sm:justify-end max-sm:pt-2">
                                            @if (ro.mutationBlocked()) {
                                                <span class="text-muted-color text-sm">Salt okunur</span>
                                            } @else {
                                                @if (canCollectPayment && row.outstandingAmount !== 0) {
                                                    <a [routerLink]="['/panel/payments/new']" [queryParams]="paymentQueryParams(row)" pButton size="small" class="p-button-sm mr-1"><i class="pi pi-wallet"></i>Ödeme al</a>
                                                }
                                                @if (canIssueDocument && !row.eDocumentId && !row.isImported) {
                                                    <app-row-action-button action="document" (pressed)="openDocument(row)" [testId]="'charge-edoc-' + row.id" />
                                                }
                                                @if (canCreate && row.outstandingAmount !== 0) {
                                                    <button pButton type="button" size="small" [text]="true" class="p-button-sm" (click)="openDueDate(row)" [attr.data-testid]="'charge-due-' + row.id"><i class="pi pi-calendar"></i>Vade</button>
                                                }
                                                @if (canCorrect && !row.eDocumentId) {
                                                    <app-row-action-button action="edit" label="Düzelt" (pressed)="openCorrection(row)" />
                                                    <app-row-action-button action="void" (pressed)="openVoid(row)" />
                                                }
                                            }
                                        </div>
                                    </td>
                                }
                            </tr>
                        </ng-template>
                    </p-table>
                </div>
            }
        </div>

        <app-e-document-issue-dialog [(visible)]="documentVisible" [source]="documentSource()" (changed)="reload()" />
        <app-charge-correction-dialog [(visible)]="correctionVisible" [charge]="actionTarget()" (corrected)="reload()" />
        <app-charge-due-date-dialog [(visible)]="dueDateVisible" [charges]="dueDateTargets()" (saved)="reload()" />
        <app-reason-confirm-dialog
            [(visible)]="voidVisible"
            header="Ücreti iptal et"
            [summary]="voidSummary()"
            description="İptal edilen ücret listelerden, bakiyeden ve Bugün tutarlarından düşer; geri alınamaz. Yanlışsa yeni ücret yazılır. Ödemesi olan ücret önce ödeme iptal edilmeden iptal edilemez."
            confirmLabel="Ücreti iptal et"
            failureFallback="Ücret iptal edilemedi."
            [execute]="voidCharge"
            (confirmed)="reload()"
        />
    `
})
export class ChargesListPageComponent implements OnInit {
    private readonly chargesService = inject(ChargesService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly messages = inject(MessageService);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly canCreate = this.auth.hasOperationClaim(CHARGES_CREATE_CLAIM);
    readonly canCorrect = this.auth.hasOperationClaim(CHARGES_CORRECT_CLAIM);
    readonly canCollectPayment = this.auth.hasOperationClaim(PAYMENTS_CREATE_CLAIM);
    readonly canIssueDocument = this.auth.hasOperationClaim(EDOCUMENTS_ISSUE_CLAIM);
    readonly hasRowActions = this.canCorrect || this.canCollectPayment || this.canIssueDocument || this.canCreate;

    documentVisible = false;
    readonly documentSource = signal<EDocumentSource | null>(null);

    /** Düzeltme veya iptal diyaloğunun açık olduğu satır. */
    readonly actionTarget = signal<ChargeVm | null>(null);
    correctionVisible = false;
    voidVisible = false;
    dueDateVisible = false;

    private readonly today = istanbulTodayYmd();
    readonly dueStatus = (row: ChargeVm) => chargeDueStatus(row.dueDate, row.outstandingAmount, this.today);
    readonly dueDateTargets = computed<ChargeDueDateTarget[]>(() => {
        const c = this.actionTarget();

        return c ? [{ id: c.id, description: c.description, petName: c.petName, outstandingAmount: c.outstandingAmount ?? c.amount, dueDate: c.dueDate }] : [];
    });

    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly rows = signal<ChargeVm[]>([]);
    readonly totalItems = signal(0);
    readonly pageSize = signal(20);
    readonly first = signal(0);

    clientId: string | null = null;

    readonly voidSummary = computed(() => {
        const c = this.actionTarget();

        return c ? `${c.clientName} · ${c.description} · ${formatMoney(c.amount, c.currency || 'TRY')}` : null;
    });
    readonly voidCharge = (reason: string) => this.chargesService.voidCharge(this.actionTarget()!.id, reason);

    /** Telefon satırları (G-04): tablodaki sütun ve eylemlerin aynısı; boş alan yazılmaz. */
    readonly phoneItems = computed<PhoneListItem[]>(() => this.rows().map((row) => this.phoneItem(row)));

    private phoneItem(row: ChargeVm): PhoneListItem {
        const currency = row.currency || 'TRY';
        const quantity = row.quantity !== 1 ? `${row.quantity} × ${formatMoney(row.unitPrice, currency)}` : null;
        const actions: PhoneListAction[] = [];

        if (this.hasRowActions && !this.ro.mutationBlocked()) {
            if (this.canCollectPayment && row.outstandingAmount !== 0) {
                actions.push({ label: 'Ödeme al', icon: 'pi pi-wallet', link: ['/panel/payments/new'], queryParams: this.paymentQueryParams(row) });
            }

            if (this.canIssueDocument && !row.eDocumentId && !row.isImported) {
                actions.push({ label: 'Belge kes', icon: 'pi pi-file', run: () => this.openDocument(row) });
            }

            if (this.canCreate && row.outstandingAmount !== 0) {
                actions.push({ label: 'Vade', icon: 'pi pi-calendar', run: () => this.openDueDate(row) });
            }

            if (this.canCorrect && !row.eDocumentId) {
                actions.push({ label: 'Düzelt', icon: 'pi pi-pencil', run: () => this.openCorrection(row) });
                actions.push({ label: 'İptal et', icon: 'pi pi-ban', danger: true, run: () => this.openVoid(row) });
            }
        }

        actions.push({ label: 'Müşteri kartı', link: ['/panel/clients', row.clientId] });

        return {
            id: row.id,
            at: row.createdAtUtc,
            lead: formatUtcIsoAsLocalTimeDisplay(row.createdAtUtc),
            title: row.clientName,
            titleNote: row.petName || null,
            sub: [row.description, quantity].filter(Boolean).join(' · '),
            amount: row.amount,
            status: row.outstandingAmount === 0 ? { label: 'Ödendi', severity: 'success' } : row.outstandingAmount ? { label: `Kalan ${formatMoney(row.outstandingAmount, currency)}`, severity: 'warn' } : null,
            fields: [
                { label: 'Hasta', value: row.petName },
                { label: 'Açıklama', value: row.description },
                { label: 'Miktar', value: quantity },
                { label: 'Tutar', value: formatMoney(row.amount, currency) },
                { label: 'Kalan', value: row.outstandingAmount ? formatMoney(row.outstandingAmount, currency) : null },
                { label: 'Vade', value: this.dueStatus(row)?.label ?? null },
                { label: 'e-Belge', value: row.eDocumentId ? 'Belgeli' : null },
                { label: 'Devir', value: row.isImported ? 'Eski programdan aktarılan açık bakiye' : null }
            ],
            actions
        };
    }
    ngOnInit(): void {
        this.clientId = this.route.snapshot.queryParamMap.get('clientId')?.trim() || null;

        // Yeni ücret sonrası kısa onay (query `saved=1`, H13).
        if (this.route.snapshot.queryParamMap.get('saved') === '1') {
            addTracedToastOnOpen(this.messages, 'ChargesListPage', this.router.url, {
                severity: 'success',
                summary: 'Tamam',
                detail: 'Ücret kaydedildi.'
            });
            void this.router.navigate([], { relativeTo: this.route, queryParams: { saved: null }, queryParamsHandling: 'merge', replaceUrl: true });
        }

        this.resumeEDocument();
        this.load(1, this.pageSize());
    }

    /** Ödeme formu müşteri ve ücret bağlamıyla açılır; o ücret tam kalan tutarla dolu gelir. */
    paymentQueryParams(row: ChargeVm): Record<string, string> {
        return { clientId: row.clientId, chargeId: row.id, ...(row.visitId ? { visitId: row.visitId } : {}) };
    }

    /** Belgesiz ücrete e-belge (ADR-036 AK-4 elle "Belge kes"). */
    openDocument(row: ChargeVm): void {
        this.documentSource.set({ chargeIds: [row.id] });
        this.documentVisible = true;
    }

    /** Eksik ayarı tamamlayıp ayar sayfasından dönüldüyse aynı seçimle pencere yeniden açılır. */
    private resumeEDocument(): void {
        const source = consumeEDocumentResume(this.route, this.router);

        if (source) {
            this.documentSource.set(source);
            this.documentVisible = true;
        }
    }

    openCorrection(row: ChargeVm): void {
        this.actionTarget.set(row);
        this.correctionVisible = true;
    }

    openDueDate(row: ChargeVm): void {
        this.actionTarget.set(row);
        this.dueDateVisible = true;
    }

    openVoid(row: ChargeVm): void {
        this.actionTarget.set(row);
        this.voidVisible = true;
    }

    reload(): void {
        this.load(Math.floor(this.first() / this.pageSize()) + 1, this.pageSize());
    }

    onClientFilterChange(clientId: string | null): void {
        this.clientId = clientId || null;
        this.load(1, this.pageSize());
    }

    onLazyLoad(event: TableLazyLoadEvent): void {
        const rows = event.rows ?? this.pageSize();
        const page = Math.floor((event.first ?? 0) / rows) + 1;

        if (page === Math.floor(this.first() / this.pageSize()) + 1 && rows === this.pageSize()) {
            return;
        }

        this.load(page, rows);
    }

    private load(page: number, pageSize: number): void {
        this.loading.set(true);
        this.error.set(null);
        this.chargesService.getCharges({ page, pageSize, clientId: this.clientId ?? undefined }).subscribe({
            next: (r) => {
                // Son sayfadaki son kayıt iptal edilince boş sayfa yerine bir önceki sayfaya dön.
                if (r.items.length === 0 && page > 1) {
                    this.load(page - 1, pageSize);

                    return;
                }

                this.rows.set(r.items);
                this.totalItems.set(r.totalItems);
                this.pageSize.set(r.pageSize);
                this.first.set((r.page - 1) * r.pageSize);
                this.loading.set(false);
            },
            error: (e: Error) => {
                this.error.set(panelHttpFailureMessage(e, 'Yükleme hatası'));
                this.loading.set(false);
            }
        });
    }
}
