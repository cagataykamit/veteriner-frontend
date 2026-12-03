import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, map } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { AuthService } from '@/app/core/auth/auth.service';
import { CASH_REGISTERS_MANAGE_CLAIM, CASH_REGISTERS_READ_CLAIM, EXPENSES_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { CashMovementCategoryDto, CashRegisterDto } from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import {
    EXPENSE_DESCRIPTION_MAX,
    EXPENSE_DOCUMENT_NUMBER_MAX,
    EXPENSE_MAX_AMOUNT,
    EXPENSE_METHOD_OPTIONS,
    type ExpenseDto,
    type ExpenseMethod
} from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { StoredFileUploadComponent } from '@/app/shared/files/stored-file-upload.component';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { type InlineCreateConfig, InlineCreateDirective } from '@/app/shared/forms/inline-create/inline-create.directive';
import { InlineCreateOptionComponent } from '@/app/shared/forms/inline-create/inline-create-option.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { localDateYyyyMmDd } from '@/app/shared/utils/date.utils';

/** Kayıt sonucu: gider ve yüklenemeyen belge sayısı (gider yine kaydedilmiştir). */
export interface ExpenseSaved {
    readonly expense: ExpenseDto;
    readonly failedFiles: number;
}

/**
 * Yeni gider formu (M1, `EXPENSES_API_CONTRACT.md` §3). Tür kasa ile aynı listedir; nakit gider aynı işlemde kasadan çıkış olarak
 * yazılır (kasa seçilmezse Ana kasa). Kasa seçimi yalnız birden fazla kasası olan Profesyonel kiracıda görünür. Belge kayıttan sonra
 * yüklenir; yüklenemeyen belge gideri geri almaz, ayrıntıdan yeniden eklenir.
 */
@Component({
    selector: 'app-expense-form',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, InputNumberModule, SelectModule, SelectButtonModule, DateInputComponent, InlineCreateDirective, InlineCreateOptionComponent, StoredFileUploadComponent],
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
                <p-inputnumber
                    inputId="exAmount"
                    name="amount"
                    [ngModel]="amount()"
                    (ngModelChange)="amount.set($event)"
                    mode="decimal"
                    locale="tr-TR"
                    [minFractionDigits]="2"
                    [maxFractionDigits]="2"
                    [min]="0"
                    [max]="maxAmount"
                    [fluid]="true"
                />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <span id="exMethodLabel" class="block text-sm font-medium text-muted-color mb-2">Ödeme yöntemi *</span>
                <p-selectbutton name="method" [options]="methodOptions" optionLabel="label" optionValue="value" [ngModel]="method()" (ngModelChange)="setMethod($event)" [allowEmpty]="false" ariaLabelledBy="exMethodLabel" />
            </div>
            @if (method() === 'Cash') {
                @if (activeRegisters().length > 1) {
                    <div class="col-span-12 sm:col-span-6">
                        <label for="exRegister" class="block text-sm font-medium text-muted-color mb-2">Kasa *</label>
                        <p-select inputId="exRegister" name="register" [options]="activeRegisters()" optionLabel="name" optionValue="id" [ngModel]="effectiveRegisterId()" (ngModelChange)="registerId.set($event)" appendTo="body" class="w-full" />
                    </div>
                }
                <p class="col-span-12 m-0 text-sm text-muted-color" data-testid="expense-cash-hint">Nakit gider aynı anda {{ activeRegisters().length > 1 ? 'seçilen kasadan' : 'Ana kasadan' }} çıkış olarak yazılır.</p>
            }
            <div class="col-span-12 sm:col-span-8">
                <label for="exDescription" class="block text-sm font-medium text-muted-color mb-2">Açıklama</label>
                <input id="exDescription" name="description" type="text" class="w-full p-inputtext p-component" [ngModel]="description()" (ngModelChange)="description.set($event)" [attr.maxlength]="descriptionMax" placeholder="Ör. Aralık kirası" />
            </div>
            <div class="col-span-12 sm:col-span-4">
                <label for="exDocument" class="block text-sm font-medium text-muted-color mb-2">Belge no</label>
                <input id="exDocument" name="documentNumber" type="text" class="w-full p-inputtext p-component" [ngModel]="documentNumber()" (ngModelChange)="documentNumber.set($event)" [attr.maxlength]="documentNumberMax" placeholder="Fatura, fiş no" />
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
                <button pButton type="submit" [disabled]="!canSubmit()" data-testid="expense-save">
                    <i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet
                </button>
            </div>
        </form>
    `
})
export class ExpenseFormComponent implements OnInit {
    readonly clinicId = input.required<string>();
    readonly categories = input.required<readonly CashMovementCategoryDto[]>();
    readonly saved = output<ExpenseSaved>();
    readonly cancelled = output<void>();

    private readonly service = inject(ExpensesService);
    private readonly cashRegisters = inject(CashRegistersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly uploader = viewChild.required(StoredFileUploadComponent);
    /** Yerinde eklenen türler; üst sayfa listeyi yenileyince aynı kayıt bir kez görünür. */
    private readonly createdCategories = signal<CashMovementCategoryDto[]>([]);
    private readonly cashManagementLocked = computed(() => this.ro.lockedPlanFeature('CashManagement') !== null);

    protected readonly maxAmount = EXPENSE_MAX_AMOUNT;
    protected readonly descriptionMax = EXPENSE_DESCRIPTION_MAX;
    protected readonly documentNumberMax = EXPENSE_DOCUMENT_NUMBER_MAX;
    protected readonly methodOptions = EXPENSE_METHOD_OPTIONS;

    readonly date = signal(localDateYyyyMmDd());
    readonly categoryId = signal<string | null>(null);
    readonly amount = signal<number | null>(null);
    // Yöntem açıkça seçilir: nakit kasadan çıkış yazar, varsayılanla yanlış kasa hareketi oluşmasın.
    readonly method = signal<ExpenseMethod | null>(null);
    readonly registers = signal<CashRegisterDto[]>([]);
    readonly registerId = signal<string | null>(null);
    readonly description = signal('');
    readonly documentNumber = signal('');
    readonly saving = signal(false);
    readonly error = signal<string | null>(null);

    readonly activeCategories = computed(() => {
        const given = this.categories();
        const extra = this.createdCategories().filter((c) => !given.some((g) => g.id === c.id));

        return [...given, ...extra].filter((c) => c.isActive);
    });
    /** Tür ekleme gider kaydının parçası (FIN-010): gider giren ya da kasa yöneticisi, her pakette. */
    readonly categoryCreate = computed<InlineCreateConfig>(() => ({
        canCreate:
            (this.auth.hasOperationClaim(EXPENSES_CREATE_CLAIM) || this.auth.hasOperationClaim(CASH_REGISTERS_MANAGE_CLAIM)) && !this.ro.mutationBlocked(),
        create: (name) =>
            this.cashRegisters.createCategory(name.trim()).pipe(
                map((category) => {
                    this.createdCategories.update((c) => [...c, category]);
                    this.categoryId.set(category.id);

                    return category.id;
                })
            )
    }));
    readonly activeRegisters = computed(() => this.registers().filter((r) => r.isActive));
    readonly effectiveRegisterId = computed(() => this.registerId() ?? this.activeRegisters().find((r) => r.isMain)?.id ?? null);

    readonly canSubmit = computed(() => {
        const amount = this.amount();

        return !this.saving() && !!this.date() && !!this.categoryId() && !!this.method() && amount !== null && amount > 0;
    });

    ngOnInit(): void {
        // Ana kasa dışında kasa seçmek Profesyonel'dedir; Temel'de liste istenmez, sunucu Ana kasayı kullanır.
        if (!this.cashManagementLocked() && this.auth.hasOperationClaim(CASH_REGISTERS_READ_CLAIM)) {
            this.cashRegisters.list(this.clinicId()).subscribe({ next: (rows) => this.registers.set(rows), error: () => this.registers.set([]) });
        }
    }

    setMethod(method: ExpenseMethod): void {
        this.method.set(method);
        this.registerId.set(null);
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
                    cashRegisterId: method === 'Cash' && this.activeRegisters().length > 1 ? this.effectiveRegisterId() : null,
                    description: this.description().trim() || null,
                    documentNumber: this.documentNumber().trim() || null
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
