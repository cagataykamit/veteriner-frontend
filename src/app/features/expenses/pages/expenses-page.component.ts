import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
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
import { EXPENSES_CREATE_CLAIM, EXPENSES_VOID_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { CashMovementCategoryDto } from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import { EXPENSE_METHOD_OPTIONS, type ExpenseDto, expenseMethodLabel, type ExpenseMethod } from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { ExpenseDetailComponent } from '@/app/features/expenses/components/expense-detail.component';
import { type ExpenseSaved, ExpenseFormComponent } from '@/app/features/expenses/components/expense-form.component';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { ListPageState } from '@/app/shared/list/list-page-state';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';
import { AppListEmptyStateComponent } from '@/app/shared/ui/empty-state/app-list-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppListFiltersComponent } from '@/app/shared/ui/list-filters/app-list-filters.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPhoneListComponent, type PhoneListItem } from '@/app/shared/ui/phone-list/app-phone-list.component';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { formatDateDisplay, localDateYyyyMmDd } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

/** İptal edilen giderin satırda nasıl görüneceği; tutar toplama girmez. */
const VOIDED_TAG = { label: 'İptal edildi', severity: 'danger' } as const;

/**
 * Muhasebe › Giderler sekmesi (M1, `EXPENSES_API_CONTRACT.md`): dönemin giderleri, filtre, dönem toplamı, yeni gider (pencere), ayrıntı
 * ve gerekçeli iptal. Her pakette açıktır; nakit gider kasadan çıkış yazar. Gider tek kliniktir; klinik seçilmeden liste açılmaz.
 */
@Component({
    selector: 'app-expenses-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        FormsModule,
        ButtonModule,
        DialogModule,
        Paginator,
        SelectModule,
        TableModule,
        ToastModule,
        ToggleSwitchModule,
        MoneyPipe,
        DateInputComponent,
        FilterFieldComponent,
        AppListHeaderComponent,
        AppListFiltersComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppListEmptyStateComponent,
        AppPhoneListComponent,
        AppRowActionButtonComponent,
        ReasonConfirmDialogComponent,
        ExpenseFormComponent,
        ExpenseDetailComponent
    ],
    providers: [MessageService],
    template: `
        <p-toast position="top-right" />
        <div class="card">
            @if (!clinicId) {
                <app-list-header title="Giderler" />
                <p class="text-sm text-muted-color m-0 mt-4">Gider tek klinik için tutulur. Bir klinik seçerek girin.</p>
            } @else {
                <div class="flex flex-col gap-4">
                    <div class="rounded-lg border border-surface-200 dark:border-surface-700 p-3">
                        <app-list-header title="Giderler" [count]="totalItems()">
                            @if (canCreate()) {
                                <button actions pButton type="button" (click)="formOpen.set(true)" data-testid="expense-new"><i class="pi pi-plus"></i>Yeni gider</button>
                            }
                            <app-list-filters (clear)="resetFilters()">
                                <app-filter-field label="Başlangıç" labelFor="exFrom" [active]="true" width="date">
                                    <app-date-input inputId="exFrom" type="date" min="1900-01-01" [ngModel]="from()" (ngModelChange)="setFrom($event)" limit="past" />
                                </app-filter-field>
                                <app-filter-field label="Bitiş" labelFor="exTo" [active]="true" width="date">
                                    <app-date-input inputId="exTo" type="date" min="1900-01-01" [ngModel]="to()" (ngModelChange)="setTo($event)" limit="past" />
                                </app-filter-field>
                                <app-filter-field label="Tür" labelId="lblExCategory" [active]="!!categoryId()" width="select">
                                    <p-select
                                        ariaLabelledBy="lblExCategory"
                                        inputId="exCategoryFilter"
                                        [options]="categories()"
                                        optionLabel="name"
                                        optionValue="id"
                                        [ngModel]="categoryId()"
                                        (ngModelChange)="setCategory($event)"
                                        [placeholder]="copy.filterPlaceholderAll"
                                        [showClear]="true"
                                        [filter]="true"
                                        filterBy="name"
                                        class="w-full"
                                    />
                                </app-filter-field>
                                <app-filter-field label="Yöntem" labelId="lblExMethod" [active]="!!method()" width="select">
                                    <p-select
                                        ariaLabelledBy="lblExMethod"
                                        inputId="exMethodFilter"
                                        [options]="methodOptions"
                                        optionLabel="label"
                                        optionValue="value"
                                        [ngModel]="method()"
                                        (ngModelChange)="setMethod($event)"
                                        [placeholder]="copy.filterPlaceholderAll"
                                        [showClear]="true"
                                        class="w-full"
                                    />
                                </app-filter-field>
                                <label class="flex items-center gap-2 text-sm pb-2" for="exIncludeVoided">
                                    <p-toggleswitch inputId="exIncludeVoided" [ngModel]="includeVoided()" (ngModelChange)="setIncludeVoided($event)" />
                                    İptal edilenleri göster
                                </label>
                            </app-list-filters>
                        </app-list-header>
                    </div>

                    @if (!loading() && !error()) {
                        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1" data-testid="expense-total">
                            <span class="text-sm text-muted-color">{{ day(from()) }} – {{ day(to()) }} toplam gider</span>
                            <b class="text-2xl font-semibold tabular-nums">{{ totalAmount() | money }}</b>
                            @if (includeVoided()) {
                                <span class="text-xs text-muted-color">İptal edilenler toplama girmez.</span>
                            }
                        </div>
                    }

                    @if (loading()) {
                        <app-loading-state message="Giderler yükleniyor…" />
                    } @else if (error(); as err) {
                        <app-error-state [detail]="err" (retry)="list.reload()" />
                    } @else if (rows().length === 0) {
                        <app-list-empty-state
                            [filtered]="hasExtraFilters()"
                            emptyMessage="Bu dönemde gider yok."
                            emptyHint="Kira, maaş, fatura ve malzeme ödemelerini girin; gelir-gider raporu tahsilattan düşerek neti gösterir."
                            [createLabel]="canCreate() ? 'Gider ekle' : null"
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
                                        <th>Tarih</th>
                                        <th>Tür</th>
                                        <th>Açıklama</th>
                                        <th>Yöntem</th>
                                        <th>Belge</th>
                                        <th class="text-right">Tutar</th>
                                        <th style="width: 8rem">İşlemler</th>
                                    </tr>
                                </ng-template>
                                <ng-template #body let-row>
                                    <tr [class.text-muted-color]="row.isVoided" [attr.data-testid]="'expense-row-' + row.id">
                                        <td class="whitespace-nowrap">{{ day(row.expenseDate) }}</td>
                                        <td>
                                            {{ row.categoryName || '—' }}
                                            @if (row.isVoided) {
                                                <span class="ml-2 rounded px-1.5 text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">İptal edildi</span>
                                            }
                                        </td>
                                        <td><div class="max-w-[18rem] truncate" [title]="row.description ?? ''">{{ row.description || '—' }}</div></td>
                                        <td class="whitespace-nowrap">{{ methodText(row) }}</td>
                                        <td class="whitespace-nowrap">
                                            {{ row.documentNumber || '' }}
                                            @if (row.fileCount > 0) {
                                                <i class="pi pi-paperclip text-muted-color ml-1" [attr.aria-label]="row.fileCount + ' belge'" [attr.title]="row.fileCount + ' belge'"></i>
                                            }
                                        </td>
                                        <td class="text-right whitespace-nowrap font-medium tabular-nums" [class.line-through]="row.isVoided">{{ row.amount | money: row.currency }}</td>
                                        <td class="whitespace-nowrap">
                                            <div class="flex items-center gap-1">
                                                <app-row-action-button action="detail" (pressed)="openDetail(row)" />
                                                @if (canVoid() && !row.isVoided) {
                                                    <app-row-action-button action="void" (pressed)="openVoid(row)" />
                                                }
                                            </div>
                                        </td>
                                    </tr>
                                </ng-template>
                            </p-table>
                        </div>

                        <app-phone-list class="lg:hidden" [items]="phoneItems()" [dayTotals]="true" [continuesBefore]="first() > 0" [continuesAfter]="first() + rows().length < totalItems()" />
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
            }
        </div>

        <p-dialog [visible]="formOpen()" (visibleChange)="$event || formOpen.set(false)" header="Yeni gider" [modal]="true" [dismissableMask]="false" [draggable]="false" [style]="{ width: 'min(44rem, 96vw)' }">
            @if (formOpen() && clinicId) {
                <app-expense-form [clinicId]="clinicId" [categories]="categories()" (saved)="onSaved($event)" (cancelled)="formOpen.set(false)" />
            }
        </p-dialog>

        <p-dialog [visible]="!!detail()" (visibleChange)="$event || detail.set(null)" header="Gider" [modal]="true" [dismissableMask]="true" [draggable]="false" [style]="{ width: 'min(40rem, 96vw)' }">
            @if (detail(); as d) {
                <app-expense-detail [expense]="d" [canAddFiles]="canCreate()" [canVoid]="canVoid()" (voidRequested)="openVoid(d)" (filesChanged)="list.reload()" />
            }
        </p-dialog>

        <app-reason-confirm-dialog
            [(visible)]="voidVisible"
            header="Gideri iptal et"
            [summary]="voidSummary()"
            description="Kayıt silinmez; gerekçeyle iptal edilir, toplama ve gelir-gider raporuna girmez. Nakit giderde kasa çıkışı da iptal edilir. Doğrusu yeni gider olarak girilir."
            confirmLabel="Gideri iptal et"
            failureFallback="Gider iptal edilemedi."
            [execute]="voidExpense"
            (confirmed)="afterVoid()"
        />
    `
})
export class ExpensesPageComponent implements OnInit {
    private readonly service = inject(ExpensesService);
    private readonly cashRegisters = inject(CashRegistersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly router = inject(Router);
    private readonly messages = inject(MessageService);

    readonly copy = PANEL_COPY;
    readonly clinicId = this.auth.getClinicId()?.trim() || null;
    protected readonly methodOptions = EXPENSE_METHOD_OPTIONS;

    readonly from = signal(monthStart());
    readonly to = signal(localDateYyyyMmDd());
    readonly categoryId = signal<string | null>(null);
    readonly method = signal<ExpenseMethod | null>(null);
    readonly includeVoided = signal(false);
    readonly totalAmount = signal(0);
    readonly categories = signal<CashMovementCategoryDto[]>([]);

    readonly list = new ListPageState<ExpenseDto>({
        pageSize: 25,
        fetch: (page, pageSize) =>
            this.service
                .list({
                    clinicId: this.clinicId!,
                    from: this.from(),
                    to: this.to(),
                    categoryId: this.categoryId(),
                    method: this.method(),
                    includeVoided: this.includeVoided(),
                    page,
                    pageSize
                })
                .pipe(
                    map((result) => {
                        this.totalAmount.set(result.totalAmount);

                        return result;
                    })
                ),
        loadKey: (page, pageSize) => `${page}|${pageSize}|${this.from()}|${this.to()}|${this.categoryId()}|${this.method()}|${this.includeVoided()}`
    });

    readonly loading = this.list.loading;
    readonly error = this.list.error;
    readonly rows = this.list.items;
    readonly totalItems = this.list.totalItems;
    readonly pageSize = this.list.pageSize;
    readonly first = this.list.first;
    readonly rowsPerPageOptions = this.list.rowsPerPageOptions;

    readonly canCreate = computed(() => !this.ro.mutationBlocked() && this.auth.hasOperationClaim(EXPENSES_CREATE_CLAIM));
    readonly canVoid = computed(() => !this.ro.mutationBlocked() && this.auth.hasOperationClaim(EXPENSES_VOID_CLAIM));

    readonly formOpen = signal(false);
    readonly detail = signal<ExpenseDto | null>(null);
    readonly voidTarget = signal<ExpenseDto | null>(null);
    voidVisible = false;
    readonly voidSummary = computed(() => {
        const e = this.voidTarget();

        return e ? `${this.day(e.expenseDate)} · ${e.categoryName ?? ''} · ${formatMoney(e.amount, e.currency)}` : null;
    });
    readonly voidExpense = (reason: string) => this.service.void(this.voidTarget()!.id, reason);

    /** Telefon satırları (G-04): gün başlığında günün gider toplamı; iptal edilen satır toplama girmez. */
    readonly phoneItems = computed<PhoneListItem[]>(() =>
        this.rows().map((row) => ({
            id: row.id,
            // Gün başlığı İstanbul gününden kurulur; gider günü saatsizdir, öğlen anı aynı günü verir.
            at: `${row.expenseDate}T09:00:00Z`,
            title: row.categoryName ?? '—',
            sub: [this.methodText(row), row.description].filter(Boolean).join(' · '),
            amount: row.isVoided ? null : row.amount,
            status: row.isVoided ? VOIDED_TAG : null,
            fields: [
                { label: 'Tarih', value: this.day(row.expenseDate) },
                { label: 'Yöntem', value: this.methodText(row) },
                { label: 'Belge no', value: row.documentNumber },
                { label: 'Açıklama', value: row.description },
                { label: 'Tutar', value: formatMoney(row.amount, row.currency) }
            ],
            actions: [
                { label: 'Ayrıntı', icon: 'pi pi-eye', run: () => this.openDetail(row) },
                ...(this.canVoid() && !row.isVoided ? [{ label: 'İptal et', icon: 'pi pi-ban', danger: true, run: () => this.openVoid(row) }] : [])
            ]
        }))
    );

    protected readonly day = (ymd: string) => formatDateDisplay(ymd);

    ngOnInit(): void {
        if (!this.clinicId) {
            return;
        }

        this.cashRegisters.listCategories(false).subscribe({ next: (rows) => this.categories.set(rows), error: () => this.categories.set([]) });
        this.list.startInitialLoad();
    }

    methodText(row: ExpenseDto): string {
        const label = expenseMethodLabel(row.method);

        return row.cashRegisterName ? `${label} · ${row.cashRegisterName}` : label;
    }

    setFrom(value: string): void {
        this.applyRange(value, this.to());
    }

    setTo(value: string): void {
        this.applyRange(this.from(), value);
    }

    setCategory(value: string | null): void {
        this.categoryId.set(value || null);
        this.list.loadFirstPage();
    }

    setMethod(value: ExpenseMethod | null): void {
        this.method.set(value || null);
        this.list.loadFirstPage();
    }

    setIncludeVoided(value: boolean): void {
        this.includeVoided.set(value);
        this.list.loadFirstPage();
    }

    /** Tarih filtre olarak kalıcıdır (dönem zorunlu); temizleme bu ayın başına döner. */
    hasExtraFilters(): boolean {
        return !!this.categoryId() || !!this.method() || this.from() !== monthStart() || this.to() !== localDateYyyyMmDd();
    }

    resetFilters(): void {
        this.from.set(monthStart());
        this.to.set(localDateYyyyMmDd());
        this.categoryId.set(null);
        this.method.set(null);
        this.includeVoided.set(false);
        this.list.resetToFirstPage();
    }

    openDetail(row: ExpenseDto): void {
        this.detail.set(row);
    }

    openVoid(row: ExpenseDto): void {
        this.voidTarget.set(row);
        this.voidVisible = true;
    }

    afterVoid(): void {
        this.detail.set(null);
        this.toast('Gider iptal edildi.');
        this.list.reload();
    }

    onSaved(result: ExpenseSaved): void {
        this.formOpen.set(false);
        this.toast(
            result.failedFiles > 0
                ? `Gider kaydedildi; ${result.failedFiles} belge yüklenemedi. Belgeyi giderin ayrıntısından yeniden ekleyin.`
                : result.expense.method === 'Cash'
                  ? 'Gider kaydedildi; kasadan çıkış yazıldı.'
                  : 'Gider kaydedildi.',
            result.failedFiles > 0 ? 'warn' : 'success'
        );
        this.list.loadFirstPage();
    }

    private applyRange(from: string, to: string): void {
        if (!from || !to) {
            return;
        }

        const [a, b] = from > to ? [to, from] : [from, to];

        this.from.set(a);
        this.to.set(b);
        this.list.loadFirstPage();
    }

    private toast(detail: string, severity: 'success' | 'warn' = 'success'): void {
        addTracedToast(this.messages, 'ExpensesPage', this.router.url, { severity, summary: severity === 'success' ? 'Tamam' : 'Dikkat', detail });
    }
}

function monthStart(): string {
    return `${localDateYyyyMmDd().slice(0, 8)}01`;
}
