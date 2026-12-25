import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { EXPENSE_MAX_AMOUNT } from '@/app/entities/expense/models/expense.model';
import { SUPPLIER_BILL_DESCRIPTION_MAX, SUPPLIER_BILL_DOCUMENT_NUMBER_MAX, type SupplierBillDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { localDateYyyyMmDd } from '@/app/shared/utils/date.utils';

/**
 * Elle alış (borç) formu (M5, `SUPPLIERS_API_CONTRACT.md` §3): stoğa girmeyen malzeme, hizmet ya da eski programdan devir borcu.
 * Stoklu ürün alışı Mal kabul'den girilir; orada borç aynı işlemde yazılır. Vade isteğe bağlı, alış gününden önce olamaz.
 */
@Component({
    selector: 'app-supplier-bill-form',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, InputNumberModule, DateInputComponent],
    template: `
        <form (ngSubmit)="submit()" class="grid grid-cols-12 gap-4" data-testid="supplier-bill-form">
            <p class="col-span-12 m-0 text-sm text-muted-color">Stoklu ürün alışını Mal kabul'den girin; borç orada da yazılır. Burası hizmet, stoğa girmeyen malzeme ya da devir borcu içindir.</p>
            <div class="col-span-12 sm:col-span-6">
                <label for="sbDate" class="block text-sm font-medium text-muted-color mb-2">Alış tarihi *</label>
                <app-date-input inputId="sbDate" name="billDate" [ngModel]="billDate()" (ngModelChange)="billDate.set($event)" limit="past" />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <label for="sbDue" class="block text-sm font-medium text-muted-color mb-2">Vade</label>
                <app-date-input inputId="sbDue" name="dueDate" [ngModel]="dueDate()" (ngModelChange)="dueDate.set($event || null)" />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <label for="sbAmount" class="block text-sm font-medium text-muted-color mb-2">Tutar (KDV dahil) *</label>
                <p-inputnumber inputId="sbAmount" name="amount" [ngModel]="amount()" (ngModelChange)="amount.set($event)" mode="decimal" locale="tr-TR" [minFractionDigits]="2" [maxFractionDigits]="2" [min]="0" [max]="maxAmount" [fluid]="true" />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <label for="sbDocument" class="block text-sm font-medium text-muted-color mb-2">Belge no</label>
                <input id="sbDocument" name="documentNumber" type="text" class="w-full p-inputtext p-component" [ngModel]="documentNumber()" (ngModelChange)="documentNumber.set($event)" [attr.maxlength]="documentNumberMax" placeholder="Fatura no" />
            </div>
            <div class="col-span-12">
                <label for="sbDescription" class="block text-sm font-medium text-muted-color mb-2">Açıklama</label>
                <input
                    id="sbDescription"
                    name="description"
                    type="text"
                    class="w-full p-inputtext p-component"
                    [ngModel]="description()"
                    (ngModelChange)="description.set($event)"
                    [attr.maxlength]="descriptionMax"
                    placeholder="Ör. Cihaz bakımı, devir borcu"
                />
            </div>
            @if (dueBeforeBill()) {
                <p class="col-span-12 m-0 text-sm text-danger" role="alert">Vade alış tarihinden önce olamaz.</p>
            }
            <div class="col-span-12 flex flex-wrap items-center justify-end gap-3">
                @if (error(); as err) {
                    <span class="text-danger text-sm mr-auto" role="alert">{{ err }}</span>
                }
                <button pButton type="button" severity="secondary" [text]="true" (click)="cancelled.emit()">Vazgeç</button>
                <button pButton type="submit" [disabled]="!canSubmit()" data-testid="supplier-bill-save"><i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Borç yaz</button>
            </div>
        </form>
    `
})
export class SupplierBillFormComponent {
    readonly supplierId = input.required<string>();
    readonly clinicId = input.required<string>();
    readonly saved = output<SupplierBillDto>();
    readonly cancelled = output<void>();

    private readonly service = inject(SuppliersService);
    private requestId = crypto.randomUUID();

    protected readonly maxAmount = EXPENSE_MAX_AMOUNT;
    protected readonly documentNumberMax = SUPPLIER_BILL_DOCUMENT_NUMBER_MAX;
    protected readonly descriptionMax = SUPPLIER_BILL_DESCRIPTION_MAX;

    readonly billDate = signal(localDateYyyyMmDd());
    readonly dueDate = signal<string | null>(null);
    readonly amount = signal<number | null>(null);
    readonly documentNumber = signal('');
    readonly description = signal('');
    readonly saving = signal(false);
    readonly error = signal<string | null>(null);

    readonly dueBeforeBill = computed(() => {
        const due = this.dueDate();

        return !!due && !!this.billDate() && due < this.billDate();
    });
    readonly canSubmit = computed(() => {
        const amount = this.amount();

        return !this.saving() && !!this.billDate() && !this.dueBeforeBill() && amount !== null && amount > 0;
    });

    async submit(): Promise<void> {
        if (!this.canSubmit()) {
            return;
        }

        this.saving.set(true);
        this.error.set(null);

        try {
            const bill = await firstValueFrom(
                this.service.createBill(this.supplierId(), {
                    clinicId: this.clinicId(),
                    billDate: this.billDate(),
                    dueDate: this.dueDate(),
                    amount: this.amount()!,
                    documentNumber: this.documentNumber().trim() || null,
                    description: this.description().trim() || null,
                    requestId: this.requestId
                })
            );

            this.saved.emit(bill);
        } catch (err: unknown) {
            this.error.set(panelHttpFailureMessage(err, 'Alış kaydedilemedi.'));
        } finally {
            this.saving.set(false);
        }
    }
}
