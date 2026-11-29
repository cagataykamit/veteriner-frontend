import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { mapProductCategoryListItemVmToSelectOption } from '@/app/features/inventory/data/product-category.mapper';
import { ProductCategoryService } from '@/app/features/inventory/services/product-category.service';
import { StockCountService } from '@/app/features/inventory/services/stock-count.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import type { StockCountSummaryVm } from '@/app/features/inventory/models/stock-count.model';
import type { SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';

type CountScope = 'all' | 'category' | 'countRequired' | 'product';

const NOTE_MAX = 500;

/**
 * Yeni stok sayımı (ADR-056 K7): kapsam seçilir, sunucu o anki parti ve partisiz bakiyeleri beklenen miktar olarak saklar.
 * Stok durumundaki "Say" bağlantısı `?productId=` ile tek ürünlük sayım açar.
 */
@Component({
    selector: 'app-stock-count-new-page',
    standalone: true,
    imports: [FormsModule, RouterLink, ButtonModule, RadioButtonModule, SelectModule, AppPageHeaderComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="card max-w-3xl">
            <app-page-header title="Yeni stok sayımı" categoryLink="/panel/stock-counts" description="Sayım başlayınca o anki bakiyeler beklenen miktar olarak saklanır. Sayım sürerken yapılan uygulama ve girişler kaybolmaz; tamamlarken fark o anki bakiyeye eklenir." />

            @if (openCount(); as open) {
                <div class="mb-4 border border-surface-200 dark:border-surface-700 rounded-border p-3 text-sm" role="status" data-testid="stock-count-open">
                    Bu klinikte süren bir sayım var ({{ open.createdText }}). Yeni sayım için önce onu tamamlayın ya da iptal edin.
                    <a [routerLink]="['/panel/stock-counts', open.id]" class="text-primary font-medium no-underline ml-1">Süren sayıma git →</a>
                </div>
            }

            <fieldset class="border-0 p-0 m-0">
                <legend class="block text-sm font-medium text-muted-color mb-3">Ne sayılacak?</legend>
                <div class="flex flex-col gap-3">
                    @if (productId()) {
                        <label class="flex items-center gap-2">
                            <p-radiobutton name="scope" value="product" [(ngModel)]="scope" inputId="scope-product" />
                            <span>Yalnız bu ürün: <strong>{{ productName() || 'Seçilen ürün' }}</strong></span>
                        </label>
                    }
                    <label class="flex items-center gap-2">
                        <p-radiobutton name="scope" value="all" [(ngModel)]="scope" inputId="scope-all" />
                        <span>Klinikteki tüm stoklu ürünler</span>
                    </label>
                    <label class="flex items-center gap-2">
                        <p-radiobutton name="scope" value="countRequired" [(ngModel)]="scope" inputId="scope-count" />
                        <span>Yalnız "sayım gerekli" ürünler</span>
                    </label>
                    <label class="flex items-center gap-2">
                        <p-radiobutton name="scope" value="category" [(ngModel)]="scope" inputId="scope-category" />
                        <span>Bir kategori</span>
                    </label>
                    @if (scope === 'category') {
                        <div class="ml-7">
                            <p-select inputId="count-category" [options]="categoryOptions()" [(ngModel)]="categoryId" optionLabel="label" optionValue="value" placeholder="Kategori seçin" [filter]="true" filterBy="label" class="w-full max-w-sm" />
                        </div>
                    }
                </div>
            </fieldset>

            <div class="mt-5">
                <label for="count-note" class="block text-sm font-medium text-muted-color mb-2">Not</label>
                <input id="count-note" class="w-full p-inputtext p-component" [(ngModel)]="note" [maxlength]="noteMax" placeholder="ör. Ay sonu sayımı" />
            </div>

            @if (error()) {
                <p class="text-danger mt-4 mb-0" role="alert">{{ error() }}</p>
            }

            <div class="flex flex-wrap gap-2 mt-6">
                <button pButton type="button" (click)="start()" [disabled]="starting() || !canStart()" data-testid="stock-count-start"><i class="p-button-icon" [class]="starting() ? 'pi pi-spin pi-spinner' : 'pi pi-play'"></i>Sayımı başlat</button>
                <a pButton severity="secondary" routerLink="/panel/stock-counts"><i class="p-button-icon pi pi-times"></i>Vazgeç</a>
            </div>
        </div>
    `
})
export class StockCountNewPageComponent implements OnInit {
    private readonly service = inject(StockCountService);
    private readonly categories = inject(ProductCategoryService);
    private readonly products = inject(ProductService);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);

    readonly noteMax = NOTE_MAX;
    scope: CountScope = 'all';
    categoryId: string | null = null;
    note = '';

    readonly productId = signal<string | null>(null);
    readonly productName = signal<string | null>(null);
    readonly categoryOptions = signal<SelectOption[]>([]);
    readonly openCount = signal<StockCountSummaryVm | null>(null);
    readonly starting = signal(false);
    readonly error = signal<string | null>(null);
    readonly canStart = computed(() => !this.openCount());

    ngOnInit(): void {
        const productId = this.route.snapshot.queryParamMap.get('productId')?.trim() || null;

        if (productId) {
            this.productId.set(productId);
            this.scope = 'product';
            this.products.getById(productId).subscribe({ next: (p) => this.productName.set(p.name), error: () => this.productName.set(null) });
        }

        this.categories.list({ page: 1, pageSize: 200, isActive: true }).subscribe({
            next: (r) => this.categoryOptions.set((r.items ?? []).map(mapProductCategoryListItemVmToSelectOption)),
            error: () => this.categoryOptions.set([])
        });
        this.service.list({ page: 1, pageSize: 1, status: 'Draft' }).subscribe({ next: (r) => this.openCount.set(r.items[0] ?? null), error: () => this.openCount.set(null) });
    }

    start(): void {
        if (this.scope === 'category' && !this.categoryId) {
            this.error.set('Sayılacak kategoriyi seçin.');

            return;
        }

        this.error.set(null);
        this.starting.set(true);
        this.service
            .start({
                productIds: this.scope === 'product' && this.productId() ? [this.productId()!] : undefined,
                productCategoryId: this.scope === 'category' ? this.categoryId : null,
                onlyCountRequired: this.scope === 'countRequired',
                note: this.note
            })
            .subscribe({
                next: (count) => void this.router.navigate(['/panel/stock-counts', count.summary.id]),
                error: (e: Error) => {
                    this.starting.set(false);
                    this.error.set(e.message);
                }
            });
    }
}
