import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXPENSES_CREATE_CLAIM, EXPENSES_VOID_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { EXPENSES_ROUTE, SUPPLIERS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { CashMovementCategoryDto } from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import type { SupplierDto, SupplierStatementDto, SupplierStatementLineDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { type ExpenseSaved, ExpenseFormComponent } from '@/app/features/expenses/components/expense-form.component';
import { SupplierBillFormComponent } from '@/app/features/expenses/components/supplier-bill-form.component';
import { SupplierFormComponent } from '@/app/features/expenses/components/supplier-form.component';
import { SUPPLIER_STATEMENT_KIND_LABELS, supplierBalanceText, supplierPhoneText, supplierStatementPeriodText } from '@/app/features/expenses/utils/supplier.utils';
import { DateRangeInputComponent } from '@/app/shared/forms/date-range-input/date-range-input.component';
import type { DateRange } from '@/app/shared/forms/date-range-input/date-range-presets';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatDateDisplay, localDateYyyyMmDd } from '@/app/shared/utils/date.utils';
import { triggerBlobDownload } from '@/app/shared/utils/file-download.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

/**
 * Tedarikçi kartı (M5, `SUPPLIERS_API_CONTRACT.md`): bugünkü borcumuz, vadesi geçen ve sıradaki vade; dönem ekstresi (açılış, alış,
 * ödeme, yürüyen bakiye) PDF ve Excel; "Ödeme yap" tedarikçi sabit gider formudur (kasa/banka/POS çıkışı gider kuralıyla), "Alış ekle"
 * elle borç yazar. Ödemesi yapılmış alış iptal edilemez (sunucu 409); ödemenin iptali Giderler'dedir. Alış ve ödeme aktif kliniğe yazılır.
 */
@Component({
    selector: 'app-supplier-detail-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, ButtonModule, DialogModule, ToastModule, AppPageHeaderComponent, DateRangeInputComponent, ReasonConfirmDialogComponent, ExpenseFormComponent, SupplierBillFormComponent, SupplierFormComponent],
    providers: [MessageService],
    template: `
        <p-toast position="top-right" />
        <app-page-header [categoryLink]="suppliersRoute" categoryLinkLabel="Tedarikçiler" [title]="supplier()?.name ?? 'Tedarikçi'" [titleNote]="supplier()?.isActive === false ? 'Pasif' : undefined">
            <ng-container actions>
                @if (canCreate() && supplier(); as s) {
                    <button pButton type="button" (click)="paymentOpen.set(true)" [disabled]="!canPay()" [attr.title]="payHint()" data-testid="supplier-pay"><i class="pi pi-wallet"></i>Ödeme yap</button>
                    <button pButton type="button" severity="secondary" [outlined]="true" (click)="billOpen.set(true)" [disabled]="!s.isActive || !clinicId" [attr.title]="clinicId ? null : clinicHint" data-testid="supplier-add-bill">
                        <i class="pi pi-plus"></i>Alış ekle
                    </button>
                    <button pButton type="button" severity="secondary" [text]="true" (click)="editOpen.set(true)" data-testid="supplier-edit"><i class="pi pi-pencil"></i>Düzenle</button>
                }
            </ng-container>
        </app-page-header>

        @if (loadError(); as err) {
            <section class="card">
                <p class="text-danger text-sm m-0" role="alert">{{ err }}</p>
            </section>
        } @else if (supplier(); as s) {
            <section class="card mb-4" aria-label="Tedarikçi özeti" data-testid="supplier-summary">
                <dl class="grid grid-cols-2 lg:grid-cols-4 gap-3 m-0">
                    <div class="rounded-border border border-surface p-3 bg-surface-50 dark:bg-surface-800">
                        <dt class="text-sm text-muted-color">Borcumuz</dt>
                        <dd class="m-0 mt-1 text-xl font-semibold tabular-nums" data-testid="supplier-balance">{{ money(s.balance) }}</dd>
                    </div>
                    <div class="rounded-border border border-surface p-3">
                        <dt class="text-sm text-muted-color">Vadesi geçen</dt>
                        <dd class="m-0 mt-1 text-xl font-semibold tabular-nums" [class]="s.overdueAmount > 0 ? 'text-red-600 dark:text-red-400' : ''">{{ money(s.overdueAmount) }}</dd>
                        @if (s.oldestOverdueDueDate) {
                            <dd class="m-0 text-xs text-muted-color">en eski vade {{ day(s.oldestOverdueDueDate) }}</dd>
                        }
                    </div>
                    <div class="rounded-border border border-surface p-3">
                        <dt class="text-sm text-muted-color">Sıradaki vade</dt>
                        <dd class="m-0 mt-1 text-xl font-semibold">{{ s.nextDueDate ? day(s.nextDueDate) : '—' }}</dd>
                    </div>
                    <div class="rounded-border border border-surface p-3 text-sm">
                        <dt class="text-muted-color">İletişim</dt>
                        <dd class="m-0 mt-1 break-words">{{ phoneText(s.phone) ?? 'Telefon yok' }}</dd>
                        <dd class="m-0 break-words">{{ s.email || '' }}</dd>
                        @if (s.taxIdentity) {
                            <dd class="m-0 text-muted-color">VKN/TCKN {{ s.taxIdentity }}</dd>
                        }
                    </div>
                </dl>
                @if (contactNote(); as note) {
                    <p class="m-0 mt-3 text-sm text-muted-color whitespace-pre-line">{{ note }}</p>
                }
            </section>

            <section class="card" aria-labelledby="supplierStatementTitle" data-testid="supplier-statement">
                <div class="flex flex-wrap items-end justify-between gap-3 mb-4">
                    <div>
                        <h5 id="supplierStatementTitle" class="m-0">Hesap ekstresi</h5>
                        @if (statement(); as st) {
                            <span class="text-sm text-muted-color" data-testid="supplier-statement-period">{{ periodText(st) }}</span>
                        }
                    </div>
                    <div class="flex flex-wrap items-end gap-2">
                        <div class="w-full sm:w-72">
                            <label for="ssPeriod" class="block text-xs font-medium text-muted-color mb-1">Dönem</label>
                            <app-date-range-input inputId="ssPeriod" min="1900-01-01" [from]="from()" [to]="to()" limit="past" placeholder="Tüm hareketler" (rangeChange)="setRange($event)" />
                        </div>
                        <button pButton type="button" severity="secondary" [outlined]="true" (click)="download('pdf')" [disabled]="!statement() || !!busy()" data-testid="supplier-statement-pdf">
                            <i class="p-button-icon" [class]="busy() === 'pdf' ? 'pi pi-spin pi-spinner' : 'pi pi-file-pdf'"></i>PDF
                        </button>
                        <button pButton type="button" severity="secondary" [outlined]="true" (click)="download('xlsx')" [disabled]="!statement() || !!busy()" data-testid="supplier-statement-xlsx">
                            <i class="p-button-icon" [class]="busy() === 'xlsx' ? 'pi pi-spin pi-spinner' : 'pi pi-file-excel'"></i>Excel
                        </button>
                    </div>
                </div>

                @if (statementError(); as err) {
                    <p class="text-danger text-sm m-0" role="alert">{{ err }}</p>
                } @else if (statement(); as st) {
                    <dl class="grid grid-cols-2 lg:grid-cols-4 gap-3 m-0 mb-4 text-sm" [class.opacity-60]="statementLoading()">
                        <div>
                            <dt class="text-muted-color">Açılış</dt>
                            <dd class="m-0 font-semibold tabular-nums">{{ balanceText(st.openingBalance) }}</dd>
                        </div>
                        <div>
                            <dt class="text-muted-color">Alış (dönem)</dt>
                            <dd class="m-0 font-semibold tabular-nums">{{ money(st.purchaseTotal) }}</dd>
                        </div>
                        <div>
                            <dt class="text-muted-color">Ödeme (dönem)</dt>
                            <dd class="m-0 font-semibold tabular-nums">{{ money(st.paymentTotal) }}</dd>
                        </div>
                        <div>
                            <dt class="text-muted-color">Dönem sonu</dt>
                            <dd class="m-0 font-semibold tabular-nums" data-testid="supplier-statement-closing">{{ balanceText(st.closingBalance) }}</dd>
                        </div>
                    </dl>

                    @if (!st.lines.length) {
                        <p class="m-0 text-sm text-muted-color" data-testid="supplier-statement-empty">Bu dönemde hareket yok.</p>
                    } @else {
                        <div class="hidden md:block overflow-x-auto">
                            <table class="w-full text-sm border-collapse">
                                <thead>
                                    <tr class="text-left text-muted-color whitespace-nowrap">
                                        <th class="font-semibold px-2 py-2 border-b border-surface">Tarih</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface">İşlem</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface">Açıklama</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface">Belge no</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface">Vade</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface text-right">Alış</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface text-right">Ödeme</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface text-right">Bakiye</th>
                                        <th class="font-semibold px-2 py-2 border-b border-surface text-right">Kalan</th>
                                        <th class="px-2 py-2 border-b border-surface"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    @if (st.from) {
                                        <tr class="text-muted-color">
                                            <td class="px-2 py-2 border-b border-surface whitespace-nowrap">{{ day(st.from) }}</td>
                                            <td class="px-2 py-2 border-b border-surface" colspan="6">Açılış bakiyesi</td>
                                            <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ balanceText(st.openingBalance) }}</td>
                                            <td class="px-2 py-2 border-b border-surface" colspan="2"></td>
                                        </tr>
                                    }
                                    @for (line of st.lines; track line.referenceId) {
                                        <tr [attr.data-testid]="'supplier-line-' + line.referenceId">
                                            <td class="px-2 py-2 border-b border-surface whitespace-nowrap">{{ day(line.date) }}</td>
                                            <td class="px-2 py-2 border-b border-surface whitespace-nowrap">{{ kindLabel(line) }}</td>
                                            <td class="px-2 py-2 border-b border-surface">{{ line.description }}</td>
                                            <td class="px-2 py-2 border-b border-surface whitespace-nowrap">{{ line.documentNumber || '' }}</td>
                                            <td class="px-2 py-2 border-b border-surface whitespace-nowrap" [class]="isOverdue(line) ? 'text-red-600 dark:text-red-400' : ''">{{ line.dueDate ? day(line.dueDate) : '' }}</td>
                                            <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ line.purchaseAmount ? money(line.purchaseAmount) : '' }}</td>
                                            <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ line.paymentAmount ? money(line.paymentAmount) : '' }}</td>
                                            <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ balanceText(line.balance) }}</td>
                                            <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap text-muted-color">
                                                {{ line.openAmount === null ? '' : line.openAmount > 0 ? money(line.openAmount) : 'Ödendi' }}
                                            </td>
                                            <td class="px-2 py-2 border-b border-surface text-right whitespace-nowrap">
                                                @if (line.kind === 'Purchase' && canVoid()) {
                                                    <button pButton type="button" severity="danger" [text]="true" size="small" (click)="openVoid(line)" [attr.aria-label]="'Alışı iptal et'" data-testid="supplier-line-void">
                                                        <i class="pi pi-ban"></i>
                                                    </button>
                                                } @else if (line.kind === 'Payment') {
                                                    <a [routerLink]="expensesRoute" class="text-primary text-xs no-underline" title="Ödemeyi iptal etmek için Giderler">Giderler</a>
                                                }
                                            </td>
                                        </tr>
                                    }
                                </tbody>
                            </table>
                        </div>

                        <ul class="md:hidden list-none m-0 p-0">
                            @for (line of st.lines; track line.referenceId) {
                                <li class="py-3 border-b border-surface">
                                    <div class="flex items-baseline justify-between gap-3">
                                        <span class="font-medium">{{ kindLabel(line) }}</span>
                                        <span class="tabular-nums font-medium whitespace-nowrap">{{ line.purchaseAmount ? money(line.purchaseAmount) : '−' + money(line.paymentAmount) }}</span>
                                    </div>
                                    <div class="text-sm">
                                        {{ line.description }}
                                        @if (line.dueDate) {
                                            <span class="text-muted-color"> · Vade {{ day(line.dueDate) }}</span>
                                        }
                                    </div>
                                    <div class="flex justify-between gap-3 text-sm text-muted-color">
                                        <span>{{ day(line.date) }}</span>
                                        <span class="tabular-nums whitespace-nowrap">Bakiye {{ balanceText(line.balance) }}</span>
                                    </div>
                                </li>
                            }
                        </ul>
                    }
                    <p class="m-0 mt-4 text-sm text-muted-color">Ödemeler en eski alıştan başlayarak kapatır; "Kalan" alışın bugün ödenmemiş kısmıdır. İptal edilen kayıtlar ekstreye girmez.</p>
                } @else if (statementLoading()) {
                    <p class="text-muted-color m-0" role="status">Yükleniyor…</p>
                }
            </section>
        } @else {
            <section class="card"><p class="text-muted-color m-0" role="status">Yükleniyor…</p></section>
        }

        <p-dialog [visible]="paymentOpen()" (visibleChange)="$event || paymentOpen.set(false)" header="Tedarikçiye ödeme" [modal]="true" [dismissableMask]="false" [draggable]="false" [focusOnShow]="false" [style]="{ width: 'min(44rem, 96vw)' }">
            @if (paymentOpen() && clinicId && supplier(); as s) {
                <app-expense-form [clinicId]="clinicId" [categories]="categories()" [supplier]="s" (saved)="onPaid($event)" (cancelled)="paymentOpen.set(false)" />
            }
        </p-dialog>

        <p-dialog [visible]="billOpen()" (visibleChange)="$event || billOpen.set(false)" header="Alış ekle" [modal]="true" [dismissableMask]="false" [draggable]="false" [focusOnShow]="false" [style]="{ width: 'min(40rem, 96vw)' }">
            @if (billOpen() && clinicId) {
                <app-supplier-bill-form [supplierId]="supplierId" [clinicId]="clinicId" (saved)="onBillSaved()" (cancelled)="billOpen.set(false)" />
            }
        </p-dialog>

        <p-dialog [visible]="editOpen()" (visibleChange)="$event || editOpen.set(false)" header="Tedarikçiyi düzenle" [modal]="true" [dismissableMask]="false" [draggable]="false" [style]="{ width: 'min(40rem, 96vw)' }">
            @if (editOpen() && supplier(); as s) {
                <app-supplier-form [supplier]="s" (saved)="onEdited($event)" (cancelled)="editOpen.set(false)" />
            }
        </p-dialog>

        <app-reason-confirm-dialog
            [(visible)]="voidVisible"
            header="Alışı iptal et"
            [summary]="voidSummary()"
            description="Kayıt silinmez; gerekçeyle iptal edilir ve borçtan düşer. Ödemesi yapılmış alış iptal edilemez: önce ödemeyi Giderler'den iptal edin. Mal kabulden gelen alışta stok girişi değişmez."
            confirmLabel="Alışı iptal et"
            failureFallback="Alış iptal edilemedi."
            [execute]="voidBill"
            (confirmed)="afterChange('Alış iptal edildi.')"
        />
    `
})
export class SupplierDetailPageComponent implements OnInit {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly service = inject(SuppliersService);
    private readonly cashRegisters = inject(CashRegistersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly messages = inject(MessageService);

    protected readonly suppliersRoute = SUPPLIERS_ROUTE;
    protected readonly expensesRoute = EXPENSES_ROUTE;
    protected readonly clinicHint = 'Alış ve ödeme bir kliniğe yazılır; önce klinik seçin.';
    protected readonly money = (amount: number) => formatMoney(amount);
    protected readonly balanceText = (balance: number) => supplierBalanceText(balance);
    protected readonly day = (ymd: string) => formatDateDisplay(ymd);
    protected readonly phoneText = supplierPhoneText;

    readonly supplierId = this.route.snapshot.paramMap.get('id') ?? '';
    readonly clinicId = this.auth.getClinicId()?.trim() || null;

    readonly supplier = signal<SupplierDto | null>(null);
    readonly loadError = signal<string | null>(null);
    readonly categories = signal<CashMovementCategoryDto[]>([]);
    readonly from = signal(`${localDateYyyyMmDd().slice(0, 4)}-01-01`);
    readonly to = signal(localDateYyyyMmDd());
    readonly statement = signal<SupplierStatementDto | null>(null);
    readonly statementLoading = signal(false);
    readonly statementError = signal<string | null>(null);
    readonly busy = signal<'pdf' | 'xlsx' | null>(null);

    readonly paymentOpen = signal(false);
    readonly billOpen = signal(false);
    readonly editOpen = signal(false);
    readonly voidTarget = signal<SupplierStatementLineDto | null>(null);
    voidVisible = false;

    readonly canCreate = computed(() => !this.ro.mutationBlocked() && this.auth.hasOperationClaim(EXPENSES_CREATE_CLAIM));
    readonly canVoid = computed(() => !this.ro.mutationBlocked() && this.auth.hasOperationClaim(EXPENSES_VOID_CLAIM));
    readonly canPay = computed(() => {
        const s = this.supplier();

        return !!s && s.isActive && s.balance > 0 && !!this.clinicId;
    });
    readonly payHint = computed(() => {
        const s = this.supplier();

        if (!s || this.canPay()) {
            return null;
        }

        return !this.clinicId ? this.clinicHint : !s.isActive ? 'Pasif tedarikçiye ödeme yazılmaz.' : 'Bu tedarikçiye borç yok.';
    });
    readonly voidSummary = computed(() => {
        const line = this.voidTarget();

        return line ? `${formatDateDisplay(line.date)} · ${line.description} · ${formatMoney(line.purchaseAmount)}` : null;
    });
    readonly voidBill = (reason: string) => this.service.voidBill(this.voidTarget()!.referenceId, reason);
    readonly contactNote = computed(() => {
        const s = this.supplier();

        return s ? [s.address, s.notes].filter((v): v is string => !!v).join(' · ') || null : null;
    });

    private seq = 0;

    ngOnInit(): void {
        this.loadSupplier();
        this.loadStatement();

        if (this.canCreate()) {
            this.cashRegisters.listCategories(false).subscribe({ next: (rows) => this.categories.set(rows), error: () => this.categories.set([]) });
        }
    }

    setRange(range: DateRange): void {
        this.from.set(range.from || '');
        this.to.set(range.to || '');
        this.loadStatement();
    }

    periodText(st: SupplierStatementDto): string {
        return supplierStatementPeriodText(st.from, st.to);
    }

    kindLabel(line: SupplierStatementLineDto): string {
        return SUPPLIER_STATEMENT_KIND_LABELS[line.kind] ?? line.kind;
    }

    isOverdue(line: SupplierStatementLineDto): boolean {
        return !!line.dueDate && (line.openAmount ?? 0) > 0 && line.dueDate < localDateYyyyMmDd();
    }

    openVoid(line: SupplierStatementLineDto): void {
        this.voidTarget.set(line);
        this.voidVisible = true;
    }

    /** Ekrandaki ekstrenin dönemi indirilir. */
    download(format: 'pdf' | 'xlsx'): void {
        const st = this.statement();

        if (!st || this.busy()) {
            return;
        }

        this.busy.set(format);
        this.service.exportStatement(this.supplierId, format, { from: st.from, to: st.to }).subscribe({
            next: ({ blob, fileName }) => {
                this.busy.set(null);
                triggerBlobDownload(blob, fileName);
            },
            error: (err: unknown) => {
                this.busy.set(null);
                this.toast(panelHttpFailureMessage(err, 'Ekstre indirilemedi.'), 'error');
            }
        });
    }

    onPaid(result: ExpenseSaved): void {
        this.paymentOpen.set(false);
        this.afterChange(result.failedFiles > 0 ? `Ödeme kaydedildi; ${result.failedFiles} belge yüklenemedi. Belgeyi Giderler'den ekleyin.` : 'Ödeme kaydedildi; borçtan düşüldü.');
    }

    onBillSaved(): void {
        this.billOpen.set(false);
        this.afterChange('Alış borç olarak yazıldı.');
    }

    onEdited(supplier: SupplierDto): void {
        this.editOpen.set(false);
        this.supplier.set(supplier);
        this.toast('Tedarikçi kaydedildi.');
    }

    afterChange(message: string): void {
        this.toast(message);
        this.loadSupplier();
        this.loadStatement();
    }

    private loadSupplier(): void {
        this.service.get(this.supplierId).subscribe({
            next: (s) => this.supplier.set(s),
            error: (err: unknown) => this.loadError.set(panelHttpFailureMessage(err, 'Tedarikçi yüklenemedi.'))
        });
    }

    private loadStatement(): void {
        const seq = ++this.seq;

        this.statementLoading.set(true);
        this.statementError.set(null);
        this.service.statement(this.supplierId, { from: this.from() || null, to: this.to() || null }).subscribe({
            next: (st) => {
                if (seq === this.seq) {
                    this.statementLoading.set(false);
                    this.statement.set(st);
                }
            },
            error: (err: unknown) => {
                if (seq === this.seq) {
                    this.statementLoading.set(false);
                    this.statement.set(null);
                    this.statementError.set(panelHttpFailureMessage(err, 'Ekstre yüklenemedi.'));
                }
            }
        });
    }

    private toast(detail: string, severity: 'success' | 'error' = 'success'): void {
        addTracedToast(this.messages, 'SupplierDetailPage', this.router.url, { severity, summary: severity === 'success' ? 'Tamam' : 'Hata', detail });
    }
}
