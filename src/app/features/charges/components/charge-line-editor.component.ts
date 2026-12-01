import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { CHARGE_DESCRIPTION_MAX_LENGTH, CHARGE_QUANTITY_MAX, CHARGE_QUANTITY_MAX_DECIMALS, CHARGE_UNIT_PRICE_MAX, CHARGE_UNIT_PRICE_MAX_DECIMALS, chargeNumberValidator, computeChargeAmount } from '@/app/entities/charge/utils/charge-amount.utils';
import type { ChargeLineKind } from '@/app/entities/charge/utils/charge-tax.utils';
import type { ChargeCatalogItemVm } from '@/app/entities/inventory/models/product-vm.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { ChargeTaxFieldsComponent } from '@/app/features/charges/components/charge-tax-fields.component';
import { formatMoney } from '@/app/shared/utils/money.utils';

/** Açıklama önerisi bu kadar harften sonra aranır. */
const CATALOG_SEARCH_MIN_LENGTH = 2;

export type ChargeLineGroup = FormGroup<{
    description: FormControl<string>;
    quantity: FormControl<number | null>;
    unitPrice: FormControl<number | null>;
    lineKind: FormControl<ChargeLineKind>;
    vatRate: FormControl<number | null>;
}>;

/** Ücret satırının alanları ve doğrulayıcıları (tek yerde): tekli ve çok kalemli ücret aynı kuralları kullanır. */
export function createChargeLineGroup(fb: FormBuilder): ChargeLineGroup {
    return fb.nonNullable.group({
        description: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(CHARGE_DESCRIPTION_MAX_LENGTH)]],
        quantity: [1 as number | null, [Validators.required, chargeNumberValidator(CHARGE_QUANTITY_MAX, CHARGE_QUANTITY_MAX_DECIMALS)]],
        unitPrice: [null as number | null, [Validators.required, chargeNumberValidator(CHARGE_UNIT_PRICE_MAX, CHARGE_UNIT_PRICE_MAX_DECIMALS)]],
        lineKind: ['Service' as ChargeLineKind],
        vatRate: [null as number | null]
    });
}

/** Satır tutarı; alanlar eksikse ya da tutar sıfıra yuvarlanıyorsa `null`. */
export function chargeLineAmount(line: ChargeLineGroup): number | null {
    const { quantity, unitPrice } = line.getRawValue();

    return computeChargeAmount(quantity ?? null, unitPrice ?? null);
}

/**
 * Ücret formunun bir satırı (süreç denetimi 30): açıklama yazdıkça hizmet ve ürün kataloğundan öneri gelir, seçilince fiyat, KDV ve satır
 * türü dolar; miktar, birim fiyat, tutar ve vergi alanları. İlk satırın alan kimlikleri ekler almaz (`chargeDescription` …).
 */
@Component({
    selector: 'app-charge-line-editor',
    standalone: true,
    imports: [ReactiveFormsModule, ButtonModule, ChargeTaxFieldsComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'contents' },
    template: `
        <div class="col-span-12 grid grid-cols-12 gap-4" [formGroup]="group()" [attr.data-testid]="'charge-line-' + index()">
            <div class="col-span-12 flex items-end gap-2">
                <div class="grow min-w-0">
                    <label [for]="id('chargeDescription')" class="block text-sm font-medium text-muted-color mb-2">{{ count() > 1 ? index() + 1 + '. kalem — açıklama *' : 'Açıklama *' }}</label>
                    <input
                        [id]="id('chargeDescription')"
                        type="text"
                        class="w-full p-inputtext p-component"
                        formControlName="description"
                        [attr.maxlength]="descriptionMaxLength"
                        autocomplete="off"
                        placeholder="Hizmet ya da ürün adı yazın; örn. Genel muayene"
                    />
                </div>
                @if (count() > 1) {
                    <button pButton type="button" severity="secondary" [text]="true" iconOnly [attr.aria-label]="index() + 1 + '. kalemi kaldır'" (click)="remove.emit()" data-testid="charge-line-remove">
                        <i class="p-button-icon pi pi-trash"></i>
                    </button>
                }
            </div>
            @if (catalogSuggestions().length > 0) {
                <ul class="col-span-12 list-none m-0 -mt-3 p-0 rounded-border border border-surface overflow-hidden" aria-label="Hizmet ve ürün önerileri" data-testid="charge-catalog-suggestions">
                    @for (item of catalogSuggestions(); track item.id) {
                        <li class="border-b border-surface last:border-b-0">
                            <button
                                type="button"
                                class="w-full flex items-center gap-3 px-3 py-2 min-h-(--touch-target) text-left text-color bg-transparent border-0 cursor-pointer hover:bg-emphasis"
                                (click)="pickCatalogItem(item)"
                                data-testid="charge-catalog-item"
                            >
                                <span class="truncate">{{ item.name }}</span>
                                <span class="shrink-0 text-xs text-muted-color">{{ item.kind === 'Service' ? 'Hizmet' : 'Ürün' }}</span>
                                <span class="ml-auto shrink-0 font-medium tabular-nums">{{ item.unitPriceText }}</span>
                            </button>
                        </li>
                    }
                </ul>
                <small class="col-span-12 block text-muted-color -mt-3">Seçince fiyat ve KDV dolar; listede yoksa yazdığınız metin kalır.</small>
            }
            @if (group().controls.description.invalid && group().controls.description.touched) {
                <small class="col-span-12 text-danger -mt-3">Açıklama zorunludur (en fazla {{ descriptionMaxLength }} karakter).</small>
            }
            <div class="col-span-12 md:col-span-4">
                <label [for]="id('chargeQuantity')" class="block text-sm font-medium text-muted-color mb-2">Miktar *</label>
                <input [id]="id('chargeQuantity')" type="number" step="any" min="0" class="w-full p-inputtext p-component" formControlName="quantity" />
                @if (group().controls.quantity.invalid && group().controls.quantity.touched) {
                    <small class="text-danger">0'dan büyük, en fazla {{ quantityDecimals }} ondalıklı ve {{ quantityMax }} üstünde olmayan bir miktar girin.</small>
                }
            </div>
            <div class="col-span-12 md:col-span-4">
                <label [for]="id('chargeUnitPrice')" class="block text-sm font-medium text-muted-color mb-2">Birim fiyat (₺) *</label>
                <input [id]="id('chargeUnitPrice')" type="number" step="any" min="0" class="w-full p-inputtext p-component" formControlName="unitPrice" />
                @if (group().controls.unitPrice.invalid && group().controls.unitPrice.touched) {
                    <small class="text-danger">0'dan büyük, en fazla {{ unitPriceDecimals }} ondalıklı ve {{ unitPriceMax }} üstünde olmayan bir fiyat girin.</small>
                }
            </div>
            <div class="col-span-12 md:col-span-4">
                <span class="block text-sm font-medium text-muted-color mb-2">Tutar</span>
                <div class="p-inputtext p-component w-full font-semibold" aria-live="polite">{{ amountDisplay() }}</div>
                @if (amountRoundsToZero()) {
                    <small class="text-danger">Tutar sıfıra yuvarlanıyor; miktar veya birim fiyatı artırın.</small>
                }
            </div>
            <app-charge-tax-fields [lineKind]="group().controls.lineKind" [vatRate]="group().controls.vatRate" [currentVatRate]="pickedVatRate()" [idPrefix]="id('charge')" />
        </div>
    `
})
export class ChargeLineEditorComponent implements OnInit {
    readonly group = input.required<ChargeLineGroup>();
    readonly index = input(0);
    /** Formdaki satır sayısı: tek satırda başlık sade, kaldırma düğmesi yok. */
    readonly count = input(1);
    readonly remove = output<void>();

    protected readonly descriptionMaxLength = CHARGE_DESCRIPTION_MAX_LENGTH;
    protected readonly quantityMax = CHARGE_QUANTITY_MAX;
    protected readonly quantityDecimals = CHARGE_QUANTITY_MAX_DECIMALS;
    protected readonly unitPriceMax = CHARGE_UNIT_PRICE_MAX;
    protected readonly unitPriceDecimals = CHARGE_UNIT_PRICE_MAX_DECIMALS;

    private readonly productService = inject(ProductService);
    private readonly destroyRef = inject(DestroyRef);

    /** Açıklama yazıldıkça hizmet ve ürün önerileri (O10); seçilince ya da metin kısalınca boşalır. */
    readonly catalogSuggestions = signal<ChargeCatalogItemVm[]>([]);
    /** Seçilen kalemin KDV'si listede olmayan bir oransa seçenek olarak eklenir. */
    readonly pickedVatRate = signal<number | null>(null);
    /** Seçilen kalemin adı: aynı metin için yeniden öneri açılmaz. */
    private pickedCatalogName: string | null = null;

    private readonly value = signal<{ quantity: number | null; unitPrice: number | null }>({ quantity: null, unitPrice: null });
    readonly amountPreview = computed(() => computeChargeAmount(this.value().quantity, this.value().unitPrice));
    readonly amountDisplay = computed(() => formatMoney(this.amountPreview(), 'TRY'));
    /** Alanlar tek tek geçerli ama çarpım sıfıra yuvarlanıyor (ör. 0,001 × 1). */
    readonly amountRoundsToZero = computed(() => {
        const { quantity, unitPrice } = this.value();
        const g = this.group();

        return quantity != null && unitPrice != null && g.controls.quantity.valid && g.controls.unitPrice.valid && this.amountPreview() === null;
    });

    ngOnInit(): void {
        const g = this.group();

        g.valueChanges
            .pipe(startWith(g.getRawValue()), takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                const { quantity, unitPrice } = g.getRawValue();

                this.value.set({ quantity: quantity ?? null, unitPrice: unitPrice ?? null });
            });

        g.controls.description.valueChanges
            .pipe(
                debounceTime(250),
                map((v) => v.trim()),
                distinctUntilChanged(),
                switchMap((term) =>
                    term.length < CATALOG_SEARCH_MIN_LENGTH || term === this.pickedCatalogName ? of([]) : this.productService.searchChargeCatalog(term).pipe(catchError(() => of([])))
                ),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe((items) => this.catalogSuggestions.set(items));
    }

    /** Alan kimliği: ilk satırda ek yok, sonrakilerde sıra numarası. */
    id(base: string): string {
        return this.index() === 0 ? base : `${base}${this.index() + 1}`;
    }

    /** Öneriden seçim: açıklama, birim fiyat, KDV ve satır türü dolar; miktar kalır. */
    pickCatalogItem(item: ChargeCatalogItemVm): void {
        const g = this.group();

        this.pickedCatalogName = item.name;
        this.pickedVatRate.set(item.vatRate);
        g.patchValue({
            description: item.name.slice(0, CHARGE_DESCRIPTION_MAX_LENGTH),
            lineKind: item.kind === 'Service' ? 'Service' : 'Product',
            vatRate: item.vatRate,
            ...(item.unitPrice != null ? { unitPrice: item.unitPrice } : {})
        });
        g.markAsDirty();
        this.catalogSuggestions.set([]);
    }
}

/** Toplam: geçerli satır tutarlarının toplamı; bir satırın tutarı yoksa `null`. */
export function chargeLinesTotal(lines: readonly ChargeLineGroup[]): number | null {
    let total = 0;

    for (const line of lines) {
        const amount = chargeLineAmount(line);

        if (amount === null) {
            return null;
        }

        total += amount;
    }

    return Math.round(total * 100) / 100;
}
