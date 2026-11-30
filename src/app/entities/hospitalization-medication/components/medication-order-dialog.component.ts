import { Component, computed, effect, inject, input, model, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { startWith } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { ADMINISTRATION_ROUTE_OPTIONS, type AdministrationRouteApi } from '@/app/entities/administration/utils/administration-route.utils';
import { CHARGE_QUANTITY_MAX, CHARGE_QUANTITY_MAX_DECIMALS, chargeNumberValidator } from '@/app/entities/charge/utils/charge-amount.utils';
import type { MedicationOrderDto } from '@/app/entities/hospitalization-medication/models/medication-chart.model';
import { HospitalizationMedicationService } from '@/app/entities/hospitalization-medication/services/hospitalization-medication.service';
import { MEDICATION_INTERVAL_MAX, MEDICATION_INTERVAL_MIN } from '@/app/entities/hospitalization-medication/utils/medication-chart.utils';
import type { ProductListItemVm } from '@/app/entities/inventory/models/product-vm.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { dateTimeYearRangeValidator } from '@/app/shared/utils/date-input-validation.utils';
import { fromIstanbulDateTimeLocalInputToUtcIso, toIstanbulDateTimeLocalInputValue } from '@/app/shared/utils/date.utils';

const NAME_MAX = 200;
const DOSE_TEXT_MAX = 100;
const NOTES_MAX = 1000;

/**
 * Yatışa ilaç/tedavi talimatı (süreç denetimi bulgu 38, sözleşme §12). Stoklu ürün seçilirse doz başına miktar (stok birimi) zorunludur;
 * her uygulanan dozda stok, mevcut uygulama kuralıyla düşer. Ürünsüz talimat (sıvı tedavisi, pansuman) yalnız doz kaydıdır.
 */
@Component({
    selector: 'app-medication-order-dialog',
    standalone: true,
    imports: [ReactiveFormsModule, ButtonModule, DialogModule, SelectModule, DateInputComponent, DialogUnsavedChangesDirective, DialogFocusReturnDirective, FormSubmitDirective, FormErrorSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [appUnsavedChanges]="form.dirty" header="Talimat ekle" [modal]="true" [closable]="!submitting()" [style]="{ width: 'min(36rem, 95vw)' }" [draggable]="false" [(visible)]="visible">
            <p class="mt-0 mb-4 text-sm text-muted-color">Planlı dozlar ilk dozdan itibaren aralıkla hesaplanır. Stoklu ürün seçerseniz her uygulanan dozda stoktan düşer.</p>
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()" id="medication-order-form">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12">
                        <label for="mo-product" class="block text-sm font-medium text-muted-color mb-2">Stoklu ürün</label>
                        <p-select
                            inputId="mo-product"
                            formControlName="productId"
                            [options]="productOptions()"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Ürünsüz (sıvı tedavisi, pansuman…)"
                            [showClear]="true"
                            [filter]="true"
                            filterBy="label"
                            [loading]="loadingProducts()"
                            appendTo="body"
                            class="w-full"
                            data-testid="medication-order-product"
                        />
                        @if (productsError()) {
                            <small class="text-danger block">{{ productsError() }}</small>
                        }
                    </div>
                    <div class="col-span-12">
                        <label for="mo-name" class="block text-sm font-medium text-muted-color mb-2">Talimat adı @if (!hasProduct()) {<span>*</span>}</label>
                        <input id="mo-name" type="text" class="w-full p-inputtext p-component" formControlName="name" [attr.maxlength]="nameMax" [placeholder]="hasProduct() ? 'Boşsa ürün adı' : 'Örn. Ringer laktat'" data-testid="medication-order-name" />
                        @if (form.controls.name.invalid && form.controls.name.touched) {
                            <small class="text-danger">Ürünsüz talimatta ad zorunludur.</small>
                        }
                    </div>
                    @if (hasProduct()) {
                        <div class="col-span-12 sm:col-span-6">
                            <label for="mo-qty" class="block text-sm font-medium text-muted-color mb-2">
                                Doz başına miktar *
                                @if (unit()) {
                                    <span> ({{ unit() }})</span>
                                }
                            </label>
                            <input id="mo-qty" type="number" step="any" min="0" class="w-full p-inputtext p-component" formControlName="doseQuantity" data-testid="medication-order-quantity" />
                            @if (form.controls.doseQuantity.invalid && form.controls.doseQuantity.touched) {
                                <small class="text-danger">0'dan büyük bir miktar girin.</small>
                            }
                        </div>
                    }
                    <div class="col-span-12" [class.sm:col-span-6]="hasProduct()">
                        <label for="mo-dose-text" class="block text-sm font-medium text-muted-color mb-2">Doz açıklaması</label>
                        <input id="mo-dose-text" type="text" class="w-full p-inputtext p-component" formControlName="doseText" [attr.maxlength]="doseTextMax" placeholder="Örn. 2 mg/kg, 50 ml/saat" />
                    </div>
                    <div class="col-span-12 sm:col-span-6">
                        <label for="mo-route" class="block text-sm font-medium text-muted-color mb-2">Uygulama yolu</label>
                        <p-select inputId="mo-route" formControlName="route" [options]="routeOptions" optionLabel="label" optionValue="value" placeholder="Seçin" [showClear]="true" appendTo="body" class="w-full" />
                    </div>
                    <div class="col-span-12 sm:col-span-6">
                        <label for="mo-interval" class="block text-sm font-medium text-muted-color mb-2">Kaç saatte bir *</label>
                        <input id="mo-interval" type="number" step="1" [min]="intervalMin" [max]="intervalMax" class="w-full p-inputtext p-component" formControlName="intervalHours" data-testid="medication-order-interval" />
                        @if (form.controls.intervalHours.invalid && form.controls.intervalHours.touched) {
                            <small class="text-danger">{{ intervalMin }}–{{ intervalMax }} saat arasında tam sayı girin.</small>
                        }
                    </div>
                    <div class="col-span-12 sm:col-span-6">
                        <label for="mo-first" class="block text-sm font-medium text-muted-color mb-2">İlk doz *</label>
                        <app-date-input inputId="mo-first" type="datetime-local" formControlName="firstDoseAtLocal" />
                        @if (form.controls.firstDoseAtLocal.invalid && form.controls.firstDoseAtLocal.touched) {
                            <small class="text-danger">İlk doz zamanı zorunludur.</small>
                        }
                    </div>
                    <div class="col-span-12 sm:col-span-6">
                        <label for="mo-ends" class="block text-sm font-medium text-muted-color mb-2">Bitiş</label>
                        <app-date-input inputId="mo-ends" type="datetime-local" formControlName="endsAtLocal" />
                        <small class="text-muted-color">Boşsa durdurulana ya da taburcuya kadar sürer.</small>
                    </div>
                    <div class="col-span-12">
                        <label for="mo-notes" class="block text-sm font-medium text-muted-color mb-2">Not</label>
                        <textarea id="mo-notes" rows="2" class="w-full p-inputtext p-component" formControlName="notes" [attr.maxlength]="notesMax"></textarea>
                    </div>
                </div>
                @if (submitError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="visible.set(false)" [disabled]="submitting()">Vazgeç</button>
                <button pButton type="submit" form="medication-order-form" [disabled]="submitting()" data-testid="medication-order-save"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
            </ng-template>
        </p-dialog>
    `
})
export class MedicationOrderDialogComponent {
    readonly visible = model(false);
    readonly hospitalizationId = input.required<string>();
    readonly saved = output<MedicationOrderDto>();

    private readonly fb = inject(FormBuilder);
    private readonly medication = inject(HospitalizationMedicationService);
    private readonly productService = inject(ProductService);

    protected readonly routeOptions = [...ADMINISTRATION_ROUTE_OPTIONS];
    protected readonly nameMax = NAME_MAX;
    protected readonly doseTextMax = DOSE_TEXT_MAX;
    protected readonly notesMax = NOTES_MAX;
    protected readonly intervalMin = MEDICATION_INTERVAL_MIN;
    protected readonly intervalMax = MEDICATION_INTERVAL_MAX;

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly loadingProducts = signal(false);
    readonly productsError = signal<string | null>(null);
    private readonly products = signal<ProductListItemVm[]>([]);
    private productsLoaded = false;

    readonly form = this.fb.group({
        productId: this.fb.control<string | null>(null),
        name: this.fb.nonNullable.control('', Validators.maxLength(NAME_MAX)),
        doseQuantity: this.fb.control<number | null>(null),
        doseText: this.fb.nonNullable.control('', Validators.maxLength(DOSE_TEXT_MAX)),
        route: this.fb.control<AdministrationRouteApi | null>(null),
        intervalHours: this.fb.control<number | null>(8, [Validators.required, Validators.min(MEDICATION_INTERVAL_MIN), Validators.max(MEDICATION_INTERVAL_MAX), Validators.pattern(/^\d+$/)]),
        firstDoseAtLocal: this.fb.nonNullable.control('', [Validators.required, dateTimeYearRangeValidator()]),
        endsAtLocal: this.fb.nonNullable.control('', dateTimeYearRangeValidator()),
        notes: this.fb.nonNullable.control('', Validators.maxLength(NOTES_MAX))
    });

    private readonly productId = toSignal(this.form.controls.productId.valueChanges.pipe(startWith(this.form.controls.productId.value)), { initialValue: null });
    readonly hasProduct = computed(() => !!this.productId());
    readonly productOptions = computed(() => this.products().map((p) => ({ value: p.id, label: p.sku && p.sku !== '—' ? `${p.name} (${p.sku})` : p.name })));
    readonly unit = computed(() => this.products().find((p) => p.id === this.productId())?.unit ?? '');

    constructor() {
        // Ürün varsa miktar zorunlu, ad isteğe bağlı (boşsa ürün adı); ürünsüzde tersi.
        this.form.controls.productId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => this.applyProductRules(!!id));
        effect(() => {
            if (this.visible()) {
                untracked(() => {
                    this.submitError.set(null);
                    this.form.reset({ productId: null, name: '', doseQuantity: null, doseText: '', route: null, intervalHours: 8, firstDoseAtLocal: toIstanbulDateTimeLocalInputValue(new Date().toISOString()), endsAtLocal: '', notes: '' });
                    this.applyProductRules(false);
                    this.loadProducts();
                });
            }
        });
    }

    onSubmit(): void {
        if (this.submitting()) {
            return;
        }

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const v = this.form.getRawValue();
        const firstDoseAtUtc = fromIstanbulDateTimeLocalInputToUtcIso(v.firstDoseAtLocal);
        const endsAtUtc = v.endsAtLocal.trim() ? fromIstanbulDateTimeLocalInputToUtcIso(v.endsAtLocal) : null;

        if (!firstDoseAtUtc || (v.endsAtLocal.trim() && !endsAtUtc)) {
            this.submitError.set('Geçerli bir zaman girin.');

            return;
        }

        this.submitting.set(true);
        this.submitError.set(null);
        this.medication
            .createOrder(this.hospitalizationId(), {
                productId: v.productId || null,
                name: v.name.trim() || null,
                doseQuantity: v.productId ? v.doseQuantity : null,
                doseText: v.doseText.trim() || null,
                route: v.route,
                intervalHours: Number(v.intervalHours),
                firstDoseAtUtc,
                endsAtUtc,
                notes: v.notes.trim() || null
            })
            .subscribe({
                next: (order) => {
                    this.submitting.set(false);
                    this.visible.set(false);
                    this.saved.emit(order);
                },
                error: (e: unknown) => {
                    this.submitting.set(false);
                    this.submitError.set(panelHttpFailureMessage(e, 'Talimat kaydedilemedi.'));
                }
            });
    }

    private applyProductRules(hasProduct: boolean): void {
        const { name, doseQuantity } = this.form.controls;

        name.setValidators(hasProduct ? [Validators.maxLength(NAME_MAX)] : [Validators.required, Validators.pattern(/\S/), Validators.maxLength(NAME_MAX)]);
        doseQuantity.setValidators(hasProduct ? [Validators.required, chargeNumberValidator(CHARGE_QUANTITY_MAX, CHARGE_QUANTITY_MAX_DECIMALS)] : null);
        name.updateValueAndValidity({ emitEvent: false });
        doseQuantity.updateValueAndValidity({ emitEvent: false });
    }

    private loadProducts(): void {
        if (this.productsLoaded || this.loadingProducts()) {
            return;
        }

        this.loadingProducts.set(true);
        this.productsError.set(null);
        this.productService.getProducts({ page: 1, pageSize: 200, isActive: true, stockTrackedOnly: true }).subscribe({
            next: (r) => {
                this.products.set(r.items);
                this.productsLoaded = true;
                this.loadingProducts.set(false);
            },
            error: (e: unknown) => {
                this.productsError.set(panelHttpFailureMessage(e, 'Ürün listesi yüklenemedi.'));
                this.loadingProducts.set(false);
            }
        });
    }
}
