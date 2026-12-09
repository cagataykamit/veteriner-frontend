import { ChangeDetectionStrategy, Component, computed, inject, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import type { ProductKindApi } from '@/app/entities/inventory/models/product-api.model';
import type { BulkPriceOperationApi, BulkPricePreviewDto, BulkPricePreviewItemDto, PriceRoundingApi } from '@/app/entities/inventory/models/product-bulk-price.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { PRODUCT_KIND_OPTIONS, productKindLabel } from '@/app/entities/inventory/utils/product-classification.utils';
import { mapProductCategoryListItemVmToSelectOption } from '@/app/features/inventory/data/product-category.mapper';
import { ProductCategoryService } from '@/app/features/inventory/services/product-category.service';
import { formatMoney } from '@/app/shared/utils/money.utils';

const OPERATION_OPTIONS: readonly { label: string; value: BulkPriceOperationApi }[] = [
    { label: '% artır', value: 'PercentIncrease' },
    { label: '% azalt', value: 'PercentDecrease' },
    { label: 'TL artır', value: 'AmountIncrease' },
    { label: 'TL azalt', value: 'AmountDecrease' }
];

const ROUNDING_OPTIONS: readonly { label: string; value: PriceRoundingApi }[] = [
    { label: 'Yuvarlama yok', value: 'None' },
    { label: "1 TL'ye yuvarla", value: 'One' },
    { label: "5 TL'ye yuvarla", value: 'Five' },
    { label: "10 TL'ye yuvarla", value: 'Ten' }
];

const STATUS_OPTIONS = [
    { label: 'Aktif', value: 'true' },
    { label: 'Pasif', value: 'false' }
];

/**
 * Toplu fiyat güncelleme penceresi (P4-9, PRODUCT_BULK_PRICE_API_CONTRACT.md). Filtre ve kural seçilir, önizleme alınır; kullanıcı
 * istemediği satırların işaretini kaldırır ve tek "Uygula" ile seçili ürünlerin satış fiyatı yazılır. Hesap sunucudadır; filtre ya da
 * kural değişince önizleme düşer (eski önizlemeyle uygulanamaz). Açma yetkisi (ürün güncelleme, salt okunur değil) sayfadadır.
 */
@Component({
    selector: 'app-product-bulk-price-dialog',
    standalone: true,
    imports: [FormsModule, ButtonModule, CheckboxModule, DialogModule, InputNumberModule, InputTextModule, MultiSelectModule, SelectModule, SelectButtonModule, TableModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog
            header="Toplu fiyat güncelle"
            [modal]="true"
            [visible]="visible()"
            (visibleChange)="onVisibleChange($event)"
            [style]="{ width: 'min(68rem, 96vw)' }"
            [draggable]="false"
            [focusOnShow]="false"
            [dismissableMask]="false"
            data-testid="bulk-price-dialog"
        >
            <div class="flex flex-col gap-5">
                <section class="flex flex-col gap-3" aria-labelledby="bpFilterTitle">
                    <div>
                        <h3 id="bpFilterTitle" class="text-base font-semibold m-0">1. Hangi ürünler?</h3>
                        <p class="text-sm text-muted-color m-0 mt-1">Filtre seçmezseniz tüm ürün ve hizmetler gelir.</p>
                    </div>
                    <div class="grid grid-cols-12 gap-3">
                        <div class="col-span-12 md:col-span-4 flex flex-col gap-1">
                            <label id="bpCategoryLabel" class="block text-sm font-medium text-muted-color">Kategori</label>
                            <p-multiselect
                                ariaLabelledBy="bpCategoryLabel"
                                inputId="bpCategory"
                                [options]="categoryOptions()"
                                [ngModel]="categoryIds()"
                                (ngModelChange)="categoryIds.set($event ?? []); invalidate()"
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Tüm kategoriler"
                                [filter]="true"
                                filterPlaceholder="Ara…"
                                [maxSelectedLabels]="2"
                                selectedItemsLabel="{0} kategori"
                                [showClear]="true"
                                appendTo="body"
                                class="w-full"
                            />
                        </div>
                        <div class="col-span-12 sm:col-span-6 md:col-span-3 flex flex-col gap-1">
                            <label id="bpKindLabel" class="block text-sm font-medium text-muted-color">Ürün sınıfı</label>
                            <p-select
                                ariaLabelledBy="bpKindLabel"
                                inputId="bpKind"
                                [options]="kindOptions"
                                [ngModel]="kind()"
                                (ngModelChange)="kind.set($event ?? null); invalidate()"
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Tüm sınıflar"
                                [showClear]="true"
                                appendTo="body"
                                class="w-full"
                            />
                        </div>
                        <div class="col-span-12 sm:col-span-6 md:col-span-2 flex flex-col gap-1">
                            <label id="bpStatusLabel" class="block text-sm font-medium text-muted-color">Durum</label>
                            <p-select
                                ariaLabelledBy="bpStatusLabel"
                                inputId="bpStatus"
                                [options]="statusOptions"
                                [ngModel]="status()"
                                (ngModelChange)="status.set($event ?? ''); invalidate()"
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Tüm durumlar"
                                [showClear]="true"
                                appendTo="body"
                                class="w-full"
                            />
                        </div>
                        <div class="col-span-12 md:col-span-3 flex flex-col gap-1">
                            <label for="bpSearch" class="block text-sm font-medium text-muted-color">Ad</label>
                            <input pInputText id="bpSearch" type="search" class="w-full" placeholder="Ad, SKU veya barkod" [ngModel]="search()" (ngModelChange)="search.set($event); invalidate()" (keydown.enter)="runPreview()" />
                        </div>
                    </div>
                </section>

                <section class="flex flex-col gap-3" aria-labelledby="bpRuleTitle">
                    <h3 id="bpRuleTitle" class="text-base font-semibold m-0">2. Satış fiyatı nasıl değişsin?</h3>
                    <div class="flex flex-wrap items-end gap-3">
                        <div class="flex flex-col gap-1">
                            <span id="bpOperationLabel" class="block text-sm font-medium text-muted-color">İşlem</span>
                            <p-selectbutton [options]="operationOptions" [ngModel]="operation()" (ngModelChange)="operation.set($event); invalidate()" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabelledBy="bpOperationLabel" />
                        </div>
                        <div class="flex flex-col gap-1 w-40">
                            <label for="bpValue" class="block text-sm font-medium text-muted-color">{{ isPercent() ? 'Oran (%)' : 'Tutar (TL)' }}</label>
                            <p-inputnumber
                                inputId="bpValue"
                                [ngModel]="value()"
                                (ngModelChange)="value.set($event); invalidate()"
                                mode="decimal"
                                locale="tr-TR"
                                [minFractionDigits]="0"
                                [maxFractionDigits]="2"
                                [min]="0"
                                [prefix]="isPercent() ? '%' : ''"
                                [suffix]="isPercent() ? '' : ' ₺'"
                                [fluid]="true"
                            />
                        </div>
                        <div class="flex flex-col gap-1 w-48">
                            <label id="bpRoundingLabel" class="block text-sm font-medium text-muted-color">Yuvarlama</label>
                            <p-select
                                ariaLabelledBy="bpRoundingLabel"
                                inputId="bpRounding"
                                [options]="roundingOptions"
                                [ngModel]="rounding()"
                                (ngModelChange)="rounding.set($event); invalidate()"
                                optionLabel="label"
                                optionValue="value"
                                appendTo="body"
                                class="w-full"
                            />
                        </div>
                        <button pButton type="button" [outlined]="!!preview()" [disabled]="!!ruleError() || previewing() || applying()" (click)="runPreview()" data-testid="bulk-price-preview">
                            <i [class]="previewing() ? 'pi pi-spin pi-spinner' : 'pi pi-eye'"></i>{{ preview() ? 'Önizlemeyi yenile' : 'Önizle' }}
                        </button>
                    </div>
                    @if (ruleError(); as message) {
                        <small class="text-danger">{{ message }}</small>
                    }
                    <p class="text-sm text-muted-color m-0">Yalnız ürün kartındaki satış fiyatı değişir. Alış fiyatı ile daha önce kesilmiş ücret, satış ve reçeteler değişmez.</p>
                </section>

                @if (preview(); as p) {
                    <section class="flex flex-col gap-3" aria-labelledby="bpPreviewTitle" data-testid="bulk-price-preview-table">
                        <div class="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 id="bpPreviewTitle" class="text-base font-semibold m-0">3. Önizleme</h3>
                            <span class="text-sm text-muted-color" data-testid="bulk-price-summary"
                                >{{ p.totalCount }} ürün bulundu · <strong class="text-color">{{ selectedCount() }} seçili</strong></span
                            >
                        </div>
                        @if (p.totalCount - p.applicableCount > 0) {
                            <p class="text-sm m-0 text-amber-700 dark:text-amber-300" role="status">{{ p.totalCount - p.applicableCount }} ürünün yeni fiyatı sıfırın altına düştüğü için seçilemez.</p>
                        }
                        @if (p.totalCount === 0) {
                            <p class="text-sm text-muted-color m-0">Filtreye uyan ürün yok.</p>
                        } @else {
                            <p-table [value]="p.items" dataKey="productId" [scrollable]="true" scrollHeight="22rem" [virtualScroll]="p.items.length > 100" [virtualScrollItemSize]="46" size="small">
                                <ng-template #header>
                                    <tr>
                                        <th style="width: 3rem">
                                            <p-checkbox inputId="bpAll" [binary]="true" [ngModel]="allSelected()" (ngModelChange)="toggleAll($event)" ariaLabel="Tümünü seç" />
                                        </th>
                                        <th>Ürün</th>
                                        <th class="hidden md:table-cell">Kategori</th>
                                        <th class="hidden md:table-cell">Sınıf</th>
                                        <th class="text-right">Eski fiyat</th>
                                        <th class="text-right">Yeni fiyat</th>
                                        <th class="hidden sm:table-cell text-right">Fark</th>
                                    </tr>
                                </ng-template>
                                <ng-template #body let-row>
                                    <tr style="height: 46px" [class.opacity-60]="!isSelected(row)">
                                        <td>
                                            <p-checkbox [inputId]="'bp-' + row.productId" [binary]="true" [ngModel]="isSelected(row)" [disabled]="row.newUnitPrice === null" (ngModelChange)="toggle(row.productId, $event)" [ariaLabel]="row.name" />
                                        </td>
                                        <td class="font-medium">
                                            {{ row.name }}
                                            @if (!row.isActive) {
                                                <span class="ml-1 text-xs text-muted-color">(pasif)</span>
                                            }
                                        </td>
                                        <td class="hidden md:table-cell">{{ row.productCategoryName ?? '—' }}</td>
                                        <td class="hidden md:table-cell">{{ kindLabel(row.kind) }}</td>
                                        <td class="text-right tabular-nums">{{ money(row.currentUnitPrice, row.currency) }}</td>
                                        <td class="text-right tabular-nums font-semibold">
                                            @if (row.newUnitPrice === null) {
                                                <span class="text-danger font-normal">Sıfırın altında</span>
                                            } @else {
                                                {{ money(row.newUnitPrice, row.currency) }}
                                            }
                                        </td>
                                        <td class="hidden sm:table-cell text-right tabular-nums" [class]="diffClass(row)">
                                            {{ diffText(row) }}
                                        </td>
                                    </tr>
                                </ng-template>
                            </p-table>
                        }
                    </section>
                }

                @if (error(); as message) {
                    <p class="text-danger text-sm m-0" role="alert">{{ message }}</p>
                }
            </div>

            <ng-template #footer>
                <button pButton type="button" severity="secondary" [outlined]="true" [disabled]="applying()" (click)="close()">Vazgeç</button>
                <button pButton type="button" [disabled]="selectedCount() === 0 || applying() || previewing()" (click)="apply()" data-testid="bulk-price-apply">
                    <i [class]="applying() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ selectedCount() > 0 ? 'Uygula (' + selectedCount() + ' ürün)' : 'Uygula' }}
                </button>
            </ng-template>
        </p-dialog>
    `
})
export class ProductBulkPriceDialogComponent {
    readonly visible = model(false);
    /** Uygulama sonrası: fiyatı değişen ürün sayısı. */
    readonly applied = output<number>();

    private readonly products = inject(ProductService);
    private readonly categories = inject(ProductCategoryService);

    readonly operationOptions = [...OPERATION_OPTIONS];
    readonly roundingOptions = [...ROUNDING_OPTIONS];
    readonly statusOptions = STATUS_OPTIONS;
    readonly kindOptions = [...PRODUCT_KIND_OPTIONS];

    readonly categoryOptions = signal<{ label: string; value: string }[]>([]);
    readonly categoryIds = signal<string[]>([]);
    readonly kind = signal<ProductKindApi | null>(null);
    /** '', 'true', 'false'; varsayılan yalnız aktif ürünler. */
    readonly status = signal('true');
    readonly search = signal('');

    readonly operation = signal<BulkPriceOperationApi>('PercentIncrease');
    readonly value = signal<number | null>(null);
    readonly rounding = signal<PriceRoundingApi>('None');

    readonly preview = signal<BulkPricePreviewDto | null>(null);
    /** Önizlemede işareti kaldırılan ürünler; varsayılan tüm uygulanabilir satırlar seçilidir. */
    readonly excluded = signal<ReadonlySet<string>>(new Set());
    readonly previewing = signal(false);
    readonly applying = signal(false);
    readonly error = signal<string | null>(null);

    readonly isPercent = computed(() => this.operation() === 'PercentIncrease' || this.operation() === 'PercentDecrease');

    /** İstemci tarafı ilk denetim; kural sunucuda da denetlenir (§2). */
    readonly ruleError = computed<string | null>(() => {
        const v = this.value();

        if (v === null || v === undefined) {
            return null;
        }

        if (v <= 0) {
            return 'Değer sıfırdan büyük olmalıdır.';
        }

        return this.operation() === 'PercentDecrease' && v > 100 ? 'Yüzde azalış en çok 100 olabilir.' : null;
    });

    readonly selectedRows = computed(() => {
        const p = this.preview();
        const excluded = this.excluded();

        return p ? p.items.filter((x) => x.newUnitPrice !== null && !excluded.has(x.productId)) : [];
    });

    readonly selectedCount = computed(() => this.selectedRows().length);
    readonly allSelected = computed(() => {
        const p = this.preview();

        return !!p && p.applicableCount > 0 && this.selectedCount() === p.applicableCount;
    });

    private categoriesLoaded = false;

    /** Sayfa açar; kategoriler ilk açılışta yüklenir, önceki seçimler korunur, önizleme her açılışta yeniden alınır. */
    open(): void {
        this.preview.set(null);
        this.error.set(null);
        this.visible.set(true);

        if (!this.categoriesLoaded) {
            this.categoriesLoaded = true;
            this.categories.list({ page: 1, pageSize: 200, isActive: true }).subscribe({
                next: (r) => this.categoryOptions.set((r.items ?? []).map(mapProductCategoryListItemVmToSelectOption).map((o) => ({ label: o.label, value: String(o.value) }))),
                error: () => (this.categoriesLoaded = false)
            });
        }
    }

    close(): void {
        this.visible.set(false);
    }

    onVisibleChange(open: boolean): void {
        if (!open && !this.applying()) {
            this.close();
        }
    }

    /** Filtre ya da kural değişti: eski önizlemeyle uygulanamaz. */
    invalidate(): void {
        this.preview.set(null);
        this.error.set(null);
    }

    runPreview(): void {
        const value = this.value();

        if (value === null || value === undefined || this.ruleError()) {
            this.error.set(value === null || value === undefined ? (this.isPercent() ? 'Oranı girin.' : 'Tutarı girin.') : null);

            return;
        }

        this.previewing.set(true);
        this.error.set(null);
        this.products
            .previewBulkPrice({
                operation: this.operation(),
                value,
                rounding: this.rounding(),
                productCategoryIds: this.categoryIds().length > 0 ? this.categoryIds() : undefined,
                kind: this.kind() ?? undefined,
                isActive: this.status() === '' ? undefined : this.status() === 'true',
                search: this.search().trim() || undefined
            })
            .subscribe({
                next: (p) => {
                    this.previewing.set(false);
                    this.excluded.set(new Set());
                    this.preview.set(p);
                },
                error: (e: Error) => {
                    this.previewing.set(false);
                    this.preview.set(null);
                    this.error.set(e.message);
                }
            });
    }

    apply(): void {
        const rows = this.selectedRows();
        const value = this.value();

        if (rows.length === 0 || value === null || value === undefined) {
            return;
        }

        this.applying.set(true);
        this.error.set(null);
        this.products
            .applyBulkPrice({
                operation: this.operation(),
                value,
                rounding: this.rounding(),
                items: rows.map((x) => ({ productId: x.productId, expectedUnitPrice: x.currentUnitPrice }))
            })
            .subscribe({
                next: (r) => {
                    this.applying.set(false);
                    this.preview.set(null);
                    this.close();
                    this.applied.emit(r.updatedCount);
                },
                error: (e: Error) => {
                    this.applying.set(false);
                    this.error.set(e.message);
                }
            });
    }

    isSelected(row: BulkPricePreviewItemDto): boolean {
        return row.newUnitPrice !== null && !this.excluded().has(row.productId);
    }

    toggle(productId: string, selected: boolean): void {
        const next = new Set(this.excluded());

        if (selected) {
            next.delete(productId);
        } else {
            next.add(productId);
        }

        this.excluded.set(next);
    }

    toggleAll(selected: boolean): void {
        const p = this.preview();

        this.excluded.set(selected || !p ? new Set() : new Set(p.items.map((x) => x.productId)));
    }

    kindLabel(kind: ProductKindApi): string {
        return productKindLabel(kind);
    }

    money(amount: number, currency: string): string {
        return formatMoney(amount, currency);
    }

    diff(row: BulkPricePreviewItemDto): number {
        return row.newUnitPrice === null ? 0 : row.newUnitPrice - row.currentUnitPrice;
    }

    diffClass(row: BulkPricePreviewItemDto): string {
        const d = this.diff(row);

        if (d > 0) {
            return 'text-green-700 dark:text-green-400';
        }

        return d < 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-color';
    }

    diffText(row: BulkPricePreviewItemDto): string {
        if (row.newUnitPrice === null) {
            return '—';
        }

        const d = Math.round(this.diff(row) * 100) / 100;

        return d === 0 ? 'Değişmez' : `${d > 0 ? '+' : '−'}${formatMoney(Math.abs(d), row.currency)}`;
    }
}
