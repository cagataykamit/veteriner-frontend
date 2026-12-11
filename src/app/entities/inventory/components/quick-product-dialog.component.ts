import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { map, type Observable } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { CreateProductWithStockRequest, ProductDto, ProductKindApi } from '@/app/entities/inventory/models/product-api.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { PRODUCT_KIND_OPTIONS } from '@/app/entities/inventory/utils/product-classification.utils';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormFieldComponent } from '@/app/shared/forms/form-field/form-field.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import type { InlineCreateConfig } from '@/app/shared/forms/inline-create/inline-create.directive';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

/**
 * Stoktan düşen uygulama ve aşı akışlarında yerinde ürün eklenmez: yeni ürünün stoğu yoktur, kayıt "yetersiz stok"la düşer (O1).
 * Seçicinin boş durumu kullanıcıyı doğru ekrana yönlendirir. Hızlı satışta ise ürün eldeki adetle birlikte eklenir (`stockClinicId`).
 */
export const STOCKED_PRODUCT_INLINE_CREATE: InlineCreateConfig = {
    canCreate: false,
    unavailableReason: 'Burada yalnız stoktaki ürün seçilir. Yeni ürünü Mal kabul ekranında stoğa girin.'
};

export interface QuickProductCreated {
    readonly id: string;
    readonly name: string;
    readonly kind: ProductKindApi;
    readonly unit: string;
    readonly unitPrice: number;
    /** Yalnız stokla eklemede (`stockClinicId`) dolu. */
    readonly barcode?: string;
    readonly stockQuantity?: number;
}

const BARCODE_MAX = 100;

/**
 * Seçiciden ayrılmadan ürün kartı (O1): yalnız zorunlu alanlar (ad, tür, birim, satış fiyatı).
 * Ayrıntılar (kategori, barkod, KDV…) sonra ürün kartından tamamlanır. `kinds` çağıran akışın kabul ettiği türlerdir
 * (ör. aşı formunda yalnız Aşı; stok akışlarında Hizmet yok).
 * `stockClinicId` verilirse barkod ve eldeki adet de sorulur; ürün ve açılış stoğu o klinikte tek işlemde yazılır
 * (`PRODUCT_WITH_STOCK_API_CONTRACT.md`, yalnız Diğer/İlaç).
 */
@Component({
    selector: 'app-quick-product-dialog',
    standalone: true,
    imports: [
        ReactiveFormsModule,
        DialogModule,
        ButtonModule,
        InputTextModule,
        InputNumberModule,
        SelectModule,
        FormFieldComponent,
        FormSubmitDirective,
        FormErrorSummaryComponent,
        DialogFocusReturnDirective,
        DialogUnsavedChangesDirective,
        ReadOnlyReasonDirective
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog header="Yeni ürün" [modal]="true" [dismissableMask]="true" [appUnsavedChanges]="form.dirty" [style]="{ width: 'min(37.1429rem, 95vw)' }" [(visible)]="visible" (onShow)="onShow()">
            <form appFormSubmit id="quick-product-form" [formGroup]="form" (ngSubmit)="onSubmit()">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <app-form-field class="col-span-12" label="Ad" fieldId="qp-name" [error]="message('name')">
                        <input id="qp-name" pInputText class="w-full" formControlName="name" autocomplete="off" />
                    </app-form-field>
                    @if (withStock()) {
                        <app-form-field class="col-span-12" label="Barkod" fieldId="qp-barcode" hint="Okutun ya da yazın; yoksa boş bırakın." [error]="message('barcode')">
                            <input id="qp-barcode" pInputText class="w-full" formControlName="barcode" autocomplete="off" />
                        </app-form-field>
                    }
                    @if (kindOptions().length > 1) {
                        <app-form-field class="col-span-12 md:col-span-6" label="Tür" fieldId="qp-kind">
                            <p-select inputId="qp-kind" formControlName="kind" [options]="kindOptions()" optionLabel="label" optionValue="value" class="w-full" appendTo="body" />
                        </app-form-field>
                    }
                    <app-form-field class="col-span-12 md:col-span-6" label="Birim" fieldId="qp-unit" [error]="message('unit')">
                        <input id="qp-unit" pInputText class="w-full" formControlName="unit" placeholder="örn. Adet, Kutu" />
                    </app-form-field>
                    <app-form-field class="col-span-12 md:col-span-6" label="Satış fiyatı (₺)" fieldId="qp-price" [error]="message('unitPrice')">
                        <p-inputnumber inputId="qp-price" formControlName="unitPrice" mode="decimal" [minFractionDigits]="0" [maxFractionDigits]="2" [min]="0" locale="tr-TR" class="w-full" [fluid]="true" />
                    </app-form-field>
                    @if (withStock()) {
                        <app-form-field class="col-span-12 md:col-span-6" label="Eldeki adet" fieldId="qp-quantity" [error]="message('quantity')">
                            <p-inputnumber inputId="qp-quantity" formControlName="quantity" mode="decimal" [minFractionDigits]="0" [maxFractionDigits]="2" [min]="0" locale="tr-TR" class="w-full" [fluid]="true" />
                        </app-form-field>
                    }
                </div>
                @if (withStock()) {
                    <p class="text-sm text-muted-color mt-3 mb-0">Ürün bu adetle stoğa girer. Kategori, KDV ve alış fiyatı gibi ayrıntıları sonra ürün kartından ekleyebilirsiniz.</p>
                } @else {
                    <p class="text-sm text-muted-color mt-3 mb-0">Kategori, barkod ve KDV gibi ayrıntıları sonra ürün kartından ekleyebilirsiniz.</p>
                }
                @if (submitError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ submitError() }}</p>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="visible.set(false)" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>{{ copy.buttonCancel }}</button>
                <button pButton type="submit" form="quick-product-form" data-testid="quick-product-save" [disabled]="submitting() || ro.mutationBlocked()" appReadOnlyReason><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ copy.buttonSave }}</button>
            </ng-template>
        </p-dialog>
    `
})
export class QuickProductDialogComponent {
    readonly visible = model(false);
    /** Seçicide yazılan ad; aynı bilgi ikinci kez yazılmaz. */
    readonly initialName = input('');
    /** Okutulan/yazılan barkod; yalnız stokla eklemede gösterilir. */
    readonly initialBarcode = input('');
    readonly kinds = input<readonly ProductKindApi[]>(['Other', 'Medicine', 'Vaccine']);
    /** Verilirse eldeki adet bu klinikte açılış stoğu olarak girilir. */
    readonly stockClinicId = input<string | null>(null);
    readonly productCreated = output<QuickProductCreated>();

    readonly copy = PANEL_COPY;
    readonly ro = inject(TenantReadOnlyContextService);
    private readonly productService = inject(ProductService);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly kindOptions = computed(() => PRODUCT_KIND_OPTIONS.filter((o) => this.kinds().includes(o.value)));
    readonly withStock = computed(() => !!this.stockClinicId());

    readonly form = inject(FormBuilder).nonNullable.group({
        name: ['', [Validators.required, Validators.maxLength(256)]],
        barcode: ['', [Validators.maxLength(BARCODE_MAX)]],
        kind: ['Other' as ProductKindApi],
        unit: ['Adet', [Validators.required, Validators.maxLength(64)]],
        unitPrice: [null as number | null, [Validators.required, Validators.min(0)]],
        quantity: [null as number | null]
    });

    /** Diyalog her açılışta bir kez üretilir; hata sonrası yeniden gönderim ikinci ürün açmaz. */
    private requestId = crypto.randomUUID();

    onShow(): void {
        this.submitError.set(null);
        this.requestId = crypto.randomUUID();
        this.form.reset({
            name: this.initialName().trim(),
            barcode: this.withStock() ? this.initialBarcode().trim() : '',
            kind: this.kinds()[0] ?? 'Other',
            unit: 'Adet',
            unitPrice: null,
            quantity: null
        });
        this.form.controls.quantity.setValidators(this.withStock() ? [Validators.required, Validators.min(0.01)] : null);
        this.form.controls.quantity.updateValueAndValidity();

        // Seçiciden taşınan ad/barkod kullanıcı girdisidir; dolu diyalog sorusuz kapanmasın.
        if (this.form.controls.name.value || this.form.controls.barcode.value) {
            this.form.markAsDirty();
        }
    }

    message(field: 'name' | 'barcode' | 'unit' | 'unitPrice' | 'quantity'): string | null {
        const control = this.form.controls[field];

        if (!control.invalid || !control.touched) {
            return null;
        }

        if (control.hasError('required')) {
            switch (field) {
                case 'name':
                    return 'Ürün adını yazın.';
                case 'unit':
                    return 'Birimi yazın (örn. Adet).';
                case 'quantity':
                    return 'Elinizdeki adedi yazın.';
                default:
                    return 'Satış fiyatını yazın; ücretsizse 0.';
            }
        }

        if (field === 'unitPrice') {
            return 'Fiyat 0 ya da daha büyük olmalı.';
        }

        return field === 'quantity' ? 'Adet 0’dan büyük olmalı.' : 'Metin çok uzun.';
    }

    onSubmit(): void {
        if (this.form.invalid || this.submitting() || this.ro.mutationBlocked()) {
            return;
        }

        const v = this.form.getRawValue();
        const name = v.name.trim();
        const unit = v.unit.trim();
        const unitPrice = v.unitPrice ?? 0;
        const clinicId = this.stockClinicId();

        this.submitting.set(true);
        this.submitError.set(null);
        const request: Observable<string | null> = clinicId ? this.createWithStock(clinicId) : this.createCard(name, unit, unitPrice, v.kind);

        request.subscribe({
            next: (id) => {
                this.submitting.set(false);

                if (!id) {
                    this.submitError.set('Ürün oluşturuldu ama seçilemedi; listeden seçin.');

                    return;
                }

                this.form.markAsPristine();
                this.productCreated.emit(
                    clinicId ? { id, name, kind: v.kind, unit, unitPrice, barcode: v.barcode.trim(), stockQuantity: v.quantity ?? 0 } : { id, name, kind: v.kind, unit, unitPrice }
                );
                this.visible.set(false);
            },
            error: (e: unknown) => {
                this.submitting.set(false);
                this.submitError.set(e instanceof Error ? e.message : 'Ürün oluşturulamadı.');
            }
        });
    }

    private createCard(name: string, unit: string, unitPrice: number, kind: ProductKindApi): Observable<string | null> {
        return this.productService.createFromFormValue({
            name,
            productCategoryId: '',
            sku: '',
            barcode: '',
            unit,
            unitPrice,
            currency: 'TRY',
            description: '',
            kind,
            controlledClass: 'None',
            pharmacologicalForm: '',
            presentationForm: '',
            packaging: '',
            manufacturer: '',
            vatRate: null,
            purchasePrice: null
        });
    }

    private createWithStock(clinicId: string): Observable<string | null> {
        const v = this.form.getRawValue();

        return this.productService
            .createWithStock({
                clinicId,
                requestId: this.requestId,
                name: v.name.trim(),
                barcode: v.barcode.trim() || null,
                unit: v.unit.trim(),
                unitPrice: v.unitPrice ?? 0,
                currency: 'TRY',
                quantity: v.quantity ?? 0,
                kind: v.kind as CreateProductWithStockRequest['kind']
            })
            .pipe(map((dto: ProductDto) => dto.id || null));
    }
}
