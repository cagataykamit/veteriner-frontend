import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, map } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import { CASH_REGISTERS_MANAGE_CLAIM, EXPENSES_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { CashMovementCategoryDto } from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegisterSelectComponent } from '@/app/entities/cash-register/components/cash-register-select.component';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import { EXPENSE_DESCRIPTION_MAX, EXPENSE_DOCUMENT_NUMBER_MAX, EXPENSE_MAX_AMOUNT, EXPENSE_METHOD_OPTIONS, type ExpenseDto, type ExpenseMethod } from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { SupplierSelectComponent } from '@/app/entities/supplier/components/supplier-select.component';
import type { SupplierDto } from '@/app/entities/supplier/models/supplier.model';
import { StoredFileUploadComponent } from '@/app/shared/files/stored-file-upload.component';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { type InlineCreateConfig, InlineCreateDirective } from '@/app/shared/forms/inline-create/inline-create.directive';
import { InlineCreateOptionComponent } from '@/app/shared/forms/inline-create/inline-create-option.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { localDateYyyyMmDd } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

/** Tedarikçi ödemesinde önerilen gider türü (varsayılan tür listesinde var); yoksa kullanıcı seçer. */
const SUPPLIER_PAYMENT_CATEGORY = 'Malzeme ve ilaç alımı';

/** Kayıt sonucu: gider ve yüklenemeyen belge sayısı (gider yine kaydedilmiştir). */
export interface ExpenseSaved {
    readonly expense: ExpenseDto;
    readonly failedFiles: number;
}

/**
 * Yeni gider formu (M1, M3; `EXPENSES_API_CONTRACT.md` §3). Tür kasa ile aynı listedir; gider aynı işlemde yöntemin hesabından çıkış
 * olarak yazılır: nakit kasadan (seçilmezse Ana kasa), kart POS'tan, havale bankadan (seçilmezse varsayılan hesap). Hesap seçimi
 * Profesyonel'de, ortak kasa/hesap alanıyla. Belge kayıttan sonra yüklenir; yüklenemeyen belge gideri geri almaz, ayrıntıdan yeniden eklenir.
 * Tedarikçi seçilirse gider tedarikçiye ödemedir (M5): borcu kapatır, borçtan fazlası sunucuda reddedilir. `supplier` verilirse (tedarikçi
 * kartındaki "Ödeme yap") tedarikçi sabittir, tutar bugünkü borçla, tür malzeme alımıyla önerilir.
 */
@Component({
    selector: 'app-expense-form',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, InputNumberModule, SelectModule, SelectButtonModule, DateInputComponent, InlineCreateDirective, InlineCreateOptionComponent, StoredFileUploadComponent, CashRegisterSelectComponent, SupplierSelectComponent],
    template: `
        <form (ngSubmit)="submit()" class="grid grid-cols-12 gap-4" data-testid="expense-form">
            <div class="col-span-12 sm:col-span-6">
                <label for="exDate" class="block text-sm font-medium text-muted-color mb-2">Tarih *</label>
                <app-date-input inputId="exDate" name="date" [ngModel]="date()" (ngModelChange)="date.set($event)" limit="past" />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <label for="exCategory" class="block text-sm font-medium text-muted-color mb-2">Gider türü *</label>
                <p-select
                    inputId="exCategory"
                    name="category"
                    [options]="activeCategories()"
                    optionLabel="name"
                    optionValue="id"
                    [ngModel]="categoryId()"
                    (ngModelChange)="categoryId.set($event)"
                    placeholder="Seçin"
                    [filter]="true"
                    filterBy="name"
                    filterPlaceholder="Ara…"
                    [appInlineCreate]="categoryCreate()"
                    appendTo="body"
                    class="w-full"
                >
                    <ng-template #emptyfilter><app-inline-create-option /></ng-template>
                    <ng-template #empty><app-inline-create-option emptyText="Henüz gider türü yok." /></ng-template>
                </p-select>
            </div>
            <div class="col-span-12 sm:col-span-6">
                <label for="exAmount" class="block text-sm font-medium text-muted-color mb-2">Tutar *</label>
                <p-inputnumber inputId="exAmount" name="amount" [ngModel]="amount()" (ngModelChange)="amount.set($event)" mode="decimal" locale="tr-TR" [minFractionDigits]="2" [maxFractionDigits]="2" [min]="0" [max]="maxAmount" [fluid]="true" />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <span id="exMethodLabel" class="block text-sm font-medium text-muted-color mb-2">Ödeme yöntemi *</span>
                <p-selectbutton name="method" [options]="methodOptions" optionLabel="label" optionValue="value" [ngModel]="method()" (ngModelChange)="setMethod($event)" [allowEmpty]="false" ariaLabelledBy="exMethodLabel" />
            </div>
            <app-cash-register-select #account fieldClass="col-span-12 sm:col-span-6" inputId="exRegister" [clinicId]="clinicId()" [method]="method()" [outgoing]="true" [disabled]="saving()" [(value)]="registerId" />
            @if (method() === 'Cash' && !account.visible()) {
                <p class="col-span-12 m-0 text-sm text-muted-color" data-testid="expense-cash-hint">Nakit gider aynı anda Ana kasadan çıkış olarak yazılır.</p>
            }
            @if (supplier(); as fixed) {
                <div class="col-span-12 rounded-border bg-surface-50 dark:bg-surface-800 p-3 text-sm" data-testid="expense-fixed-supplier">
                    <span class="text-muted-color mr-1">Tedarikçi</span><b>{{ fixed.name }}</b>
                    <span class="text-muted-color"> · bugünkü borcumuz {{ money(fixed.balance) }}</span>
                </div>
            } @else {
                <div class="col-span-12 sm:col-span-6">
                    <label for="exSupplier" class="block text-sm font-medium text-muted-color mb-2">Tedarikçi</label>
                    <app-supplier-select inputId="exSupplier" [disabled]="saving()" [(value)]="supplierId" (selected)="chosenSupplier.set($event)" />
                </div>
                <p class="col-span-12 sm:col-span-6 m-0 sm:self-end sm:pb-2 text-sm text-muted-color" data-testid="expense-supplier-hint">
                    {{ supplierHint() }}
                </p>
            }
            <div class="col-span-12 sm:col-span-8">
                <label for="exDescription" class="block text-sm font-medium text-muted-color mb-2">Açıklama</label>
                <input id="exDescription" name="description" type="text" class="w-full p-inputtext p-component" [ngModel]="description()" (ngModelChange)="description.set($event)" [attr.maxlength]="descriptionMax" placeholder="Ör. Aralık kirası" />
            </div>
            <div class="col-span-12 sm:col-span-4">
                <label for="exDocument" class="block text-sm font-medium text-muted-color mb-2">Belge no</label>
                <input
                    id="exDocument"
                    name="documentNumber"
                    type="text"
                    class="w-full p-inputtext p-component"
                    [ngModel]="documentNumber()"
                    (ngModelChange)="documentNumber.set($event)"
                    [attr.maxlength]="documentNumberMax"
                    placeholder="Fatura, fiş no"
                />
            </div>
            <div class="col-span-12">
                <span class="block text-sm font-medium text-muted-color mb-2">Belge (isteğe bağlı)</span>
                <app-stored-file-upload [disabled]="saving()" />
            </div>
            <div class="col-span-12 flex flex-wrap items-center justify-end gap-3">
                @if (error(); as err) {
                    <span class="text-danger text-sm mr-auto" role="alert">{{ err }}</span>
                }
                <button pButton type="button" severity="secondary" [text]="true" (click)="cancelled.emit()">Vazgeç</button>
                <button pButton type="submit" [disabled]="!canSubmit()" data-testid="expense-save"><i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
            </div>
        </form>
    `
})
export class ExpenseFormComponent implements OnInit {
    readonly clinicId = input.required<string>();
    readonly categories = input.required<readonly CashMovementCategoryDto[]>();
    /** Sabit tedarikçi (tedarikçi kartından ödeme); boşsa tedarikçi isteğe bağlı seçilir. */
    readonly supplier = input<SupplierDto | null>(null);
    readonly saved = output<ExpenseSaved>();
    readonly cancelled = output<void>();

    private readonly service = inject(ExpensesService);
    private readonly cashRegisters = inject(CashRegistersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly uploader = viewChild.required(StoredFileUploadComponent);
    /** Yerinde eklenen türler; üst sayfa listeyi yenileyince aynı kayıt bir kez görünür. */
    private readonly createdCategories = signal<CashMovementCategoryDto[]>([]);

    protected readonly maxAmount = EXPENSE_MAX_AMOUNT;
    protected readonly descriptionMax = EXPENSE_DESCRIPTION_MAX;
    protected readonly documentNumberMax = EXPENSE_DOCUMENT_NUMBER_MAX;
    protected readonly methodOptions = EXPENSE_METHOD_OPTIONS;

    readonly date = signal(localDateYyyyMmDd());
    readonly categoryId = signal<string | null>(null);
    readonly amount = signal<number | null>(null);
    // Yöntem açıkça seçilir: nakit kasadan çıkış yazar, varsayılanla yanlış kasa hareketi oluşmasın.
    readonly method = signal<ExpenseMethod | null>(null);
    /** Seçilen kasa/hesap; ortak alan yöntemin hesabını önerir, sorulmuyorsa boş (sunucu kuralı). */
    readonly registerId = signal<string | null>(null);
    readonly description = signal('');
    readonly documentNumber = signal('');
    readonly supplierId = signal<string | null>(null);
    readonly chosenSupplier = signal<SupplierDto | null>(null);
    readonly saving = signal(false);
    readonly error = signal<string | null>(null);

    protected readonly money = (amount: number) => formatMoney(amount);

    /** Seçilen tedarikçinin bugünkü borcu; ödeme borcu aşamaz (sunucu kuralı), kullanıcı kaydetmeden görür. */
    readonly supplierHint = computed(() => {
        const s = this.chosenSupplier();

        if (!s) {
            return 'Tedarikçi seçilirse gider o tedarikçiye ödeme olarak borcundan düşülür.';
        }

        return s.balance > 0 ? `Bugünkü borcumuz ${formatMoney(s.balance)}; ödeme bu tutarı aşamaz.` : 'Bu tedarikçiye borç yok; önce alış (mal kabul ya da elle alış) girilmeli.';
    });

    readonly activeCategories = computed(() => {
        const given = this.categories();
        const extra = this.createdCategories().filter((c) => !given.some((g) => g.id === c.id));

        return [...given, ...extra].filter((c) => c.isActive);
    });
    /** Tür ekleme gider kaydının parçası (FIN-010): gider giren ya da kasa yöneticisi, her pakette. */
    readonly categoryCreate = computed<InlineCreateConfig>(() => ({
        canCreate: (this.auth.hasOperationClaim(EXPENSES_CREATE_CLAIM) || this.auth.hasOperationClaim(CASH_REGISTERS_MANAGE_CLAIM)) && !this.ro.mutationBlocked(),
        create: (name) =>
            this.cashRegisters.createCategory(name.trim()).pipe(
                map((category) => {
                    this.createdCategories.update((c) => [...c, category]);
                    this.categoryId.set(category.id);

                    return category.id;
                })
            )
    }));

    readonly canSubmit = computed(() => {
        const amount = this.amount();

        return !this.saving() && !!this.date() && !!this.categoryId() && !!this.method() && amount !== null && amount > 0;
    });

    ngOnInit(): void {
        const fixed = this.supplier();

        if (!fixed) {
            return;
        }

        this.supplierId.set(fixed.id);
        this.amount.set(fixed.balance > 0 ? fixed.balance : null);
        this.categoryId.set(this.activeCategories().find((c) => c.name === SUPPLIER_PAYMENT_CATEGORY)?.id ?? null);
    }

    setMethod(method: ExpenseMethod): void {
        this.method.set(method);
    }

    async submit(): Promise<void> {
        if (!this.canSubmit()) {
            return;
        }

        const method = this.method()!;

        this.saving.set(true);
        this.error.set(null);

        try {
            const expense = await firstValueFrom(
                this.service.create({
                    clinicId: this.clinicId(),
                    expenseDate: this.date(),
                    categoryId: this.categoryId()!,
                    amount: this.amount()!,
                    method,
                    cashRegisterId: this.registerId(),
                    description: this.description().trim() || null,
                    documentNumber: this.documentNumber().trim() || null,
                    supplierId: this.supplierId()
                })
            );
            const uploader = this.uploader();
            const failedFiles = uploader.pendingCount() > 0 ? await uploader.uploadPending(ApiEndpoints.expenses.filesOwner(expense.id)) : 0;

            this.saved.emit({ expense, failedFiles });
        } catch (err: unknown) {
            this.error.set(panelHttpFailureMessage(err, 'Gider kaydedilemedi.'));
        } finally {
            this.saving.set(false);
        }
    }
}
