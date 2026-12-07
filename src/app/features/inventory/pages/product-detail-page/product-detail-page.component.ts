import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ToastModule } from 'primeng/toast';
import { ProductClinicStocksComponent } from '@/app/features/inventory/components/product-clinic-stocks/product-clinic-stocks.component';
import { ProductStockOperationDialogComponent } from '@/app/features/inventory/components/product-stock-operation-dialog/product-stock-operation-dialog.component';
import type { ProductDetailVm } from '@/app/entities/inventory/models/product-vm.model';
import { isStockTrackedKind } from '@/app/entities/inventory/utils/product-classification.utils';
import type { ProductStockVm } from '@/app/entities/inventory/models/product-stock-vm.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AuthService } from '@/app/core/auth/auth.service';
import { DRUG_GUIDE_READ_CLAIM, PRODUCTS_DEACTIVATE_CLAIM, PRODUCTS_UPDATE_CLAIM, STOCK_MOVEMENTS_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { ProductDrugGuideLinkComponent } from '@/app/entities/drug-guide/components/product-drug-guide-link.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppDetailActionBarComponent } from '@/app/shared/ui/detail-action-bar/app-detail-action-bar.component';
import { AppDetailIdentityCardComponent } from '@/app/shared/ui/detail-identity-card/app-detail-identity-card.component';
import { DETAIL_TILE_GRID_CLASS } from '@/app/shared/ui/detail.classes';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { RouteEntityLoader } from '@/app/shared/panel/route-entity-loader';
import { ConfirmationService, MessageService } from 'primeng/api';
import { joinPresent } from '@/app/shared/utils/labels.utils';
import { addTracedToastOnOpen } from '@/app/shared/utils/toast-trace.utils';

interface ProductInfoField {
    readonly label: string;
    readonly value: string;
    readonly numeric?: boolean;
    readonly testId?: string;
    readonly title?: string;
}

@Component({
    selector: 'app-product-detail-page',
    standalone: true,
    imports: [
        CommonModule,
        RouterLink,
        ButtonModule,
        ConfirmDialogModule,
        AppPageHeaderComponent,
        AppDetailIdentityCardComponent,
        AppDetailActionBarComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppStatusTagComponent,
        ProductClinicStocksComponent,
        ProductStockOperationDialogComponent,
        ProductDrugGuideLinkComponent,
        ToastModule
    ],
    providers: [ConfirmationService, MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />
        @if (loading()) {
            <app-loading-state message="Ürün yükleniyor…" />
        } @else if (error()) {
            <div class="card">
                <app-error-state [detail]="error()!" (retry)="reload()" />
            </div>
        } @else if (product(); as p) {
            <app-page-header categoryLink="/panel/products" categoryLinkLabel="Ürün listesine dön" />

            <!-- Kimlik kartı: ürün adı + durum rozeti, SKU, kategori/üretici satırı; sağda Düzenle; gösterge şeridi (fiyat, birim, tür, kontrollü sınıf). -->
            <app-detail-identity-card icon="pi pi-box" [title]="p.name" [subtitle]="labelled([['SKU', p.sku]])" [meta]="labelled([['Kategori', p.categoryName], ['Üretici', p.manufacturer], ['Barkod', p.barcode]])" ariaLabel="Ürün kimliği" testId="product-identity-card">
                <app-status-tag badges [label]="p.statusLabel" [severity]="p.statusSeverity" />
                <ng-container actions>
                    @if (canUpdateProduct && !ro.mutationBlocked()) {
                        <a [routerLink]="['/panel/products', p.id, 'edit']" pButton type="button" class="p-button-outlined p-button-secondary"><i class="pi pi-pencil"></i>Düzenle</a>
                    } @else if (canUpdateProduct && ro.mutationBlocked()) {
                        <button pButton type="button" [disabled]="true" class="p-button-outlined p-button-secondary"><i class="pi pi-lock"></i>Düzenle (salt okunur)</button>
                    }
                </ng-container>
                <div stat>
                    <dt>Birim fiyat</dt>
                    <dd class="font-semibold text-surface-900 dark:text-surface-0 tabular-nums">{{ p.unitPriceText }} <span class="text-muted-color text-sm font-normal">{{ p.currency }}</span></dd>
                </div>
                <div stat>
                    <dt>Birim</dt>
                    <dd class="font-semibold text-surface-900 dark:text-surface-0">{{ p.unit }}</dd>
                </div>
                <div stat>
                    <dt>Ürün türü</dt>
                    <dd class="font-semibold text-surface-900 dark:text-surface-0">{{ p.kindLabel }}</dd>
                </div>
                <div stat>
                    <dt>Kontrollü sınıf</dt>
                    <dd class="font-semibold text-surface-900 dark:text-surface-0">{{ p.controlledClassLabel }}</dd>
                </div>
            </app-detail-identity-card>

            @if (mutationError()) {
                <p class="text-danger text-sm mb-4 m-0" role="alert">{{ mutationError() }}</p>
            }

            <!-- Eylem şeridi: stok işlemi, pasifleştir/aktifleştir (salt okunurda gösterilmez; mevcut davranış). -->
            @if ((canOpenStockOperation() && isStockTracked(p)) || (canDeactivateProduct && !ro.mutationBlocked() && p.isActive) || (canUpdateProduct && !ro.mutationBlocked() && !p.isActive)) {
                <app-detail-action-bar ariaLabel="Ürün eylemleri">
                    @if (canOpenStockOperation() && isStockTracked(p)) {
                        <button pButton type="button" severity="primary" class="whitespace-nowrap" [disabled]="isHeaderStockOperationDisabled()" [title]="headerStockOperationTitle()" (click)="openStockOperationFromHeader()"><i class="pi pi-sync"></i>Stok işlemi</button>
                    }
                    @if (canDeactivateProduct && !ro.mutationBlocked() && p.isActive) {
                        <button pButton type="button" severity="danger" [outlined]="true" [disabled]="mutationBusy()" (click)="onDeactivateClick()"><i [class]="mutationBusy() ? 'pi pi-spin pi-spinner' : 'pi pi-ban'"></i>Pasife al</button>
                    }
                    @if (canUpdateProduct && !ro.mutationBlocked() && !p.isActive) {
                        <button pButton type="button" class="p-button-outlined p-button-secondary" [disabled]="mutationBusy()" (click)="onActivateClick()"><i [class]="mutationBusy() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Aktifleştir</button>
                    }
                </app-detail-action-bar>
            }

            <!-- Satır ızgarası: ürün bilgileri kutucukları | açıklama (8/4, eşit yükseklik); klinik stokları tam genişlik. -->
            <div class="@container flex flex-col gap-4">
                <div class="grid grid-cols-12 gap-4">
                    <div class="card mb-0 h-full min-w-0 col-span-12 @4xl:col-span-8 @container">
                        <h5 class="mt-0 mb-3">Ürün bilgileri</h5>
                        <!-- Hasta kartındaki desen (G-05): dolu alanlar görünür, boşlar "Boş alanları göster" ile açılır. -->
                        @let fields = infoFields(p);
                        <dl [class]="tileGridClass">
                            @for (f of fields.filled; track f.label) {
                                <div>
                                    <dt [attr.title]="f.title ?? null">{{ f.label }}</dt>
                                    <dd class="font-medium" [class.tabular-nums]="f.numeric" [attr.data-testid]="f.testId ?? null">{{ f.value }}</dd>
                                </div>
                            }
                            @if (showEmptyFields()) {
                                @for (f of fields.empty; track f.label) {
                                    <div>
                                        <dt [attr.title]="f.title ?? null">{{ f.label }}</dt>
                                        <dd class="field-empty" [attr.data-testid]="f.testId ?? null">{{ f.value }}</dd>
                                    </div>
                                }
                            }
                        </dl>
                        @if (fields.empty.length > 0) {
                            <button type="button" class="mt-3 p-0 border-0 bg-transparent text-primary text-sm font-medium cursor-pointer" data-testid="toggle-empty-fields" (click)="showEmptyFields.set(!showEmptyFields())">
                                {{ showEmptyFields() ? 'Boş alanları gizle' : 'Boş alanları göster (' + fields.empty.length + ')' }}
                            </button>
                        }
                    </div>
                    <div class="card mb-0 h-full min-w-0 col-span-12 @4xl:col-span-4">
                        <h5 class="mt-0 mb-3">Açıklama</h5>
                        @if (p.description === emptyMark) {
                            <p class="m-0 field-empty">Açıklama yok</p>
                        } @else {
                            <p class="m-0 whitespace-pre-wrap">{{ p.description }}</p>
                        }
                    </div>
                </div>

                <!-- İlaç rehberi bağı (REF-001 Dilim 2): hizmet dışındaki ürünlerde, rehberi okuyabilene. -->
                @if (canReadDrugGuide && p.kind !== 'Service') {
                    <app-product-drug-guide-link [productId]="p.id" [productName]="p.name" [licensedProductId]="p.licensedProductId" [canEdit]="canUpdateProduct && !ro.mutationBlocked()" />
                }

                @if (isStockTracked(p)) {
                    <app-product-clinic-stocks
                        [productId]="p.id"
                        [rows]="stocksRows()"
                        [loading]="stocksLoading()"
                        [error]="stocksError()"
                        [reloadKey]="batchesReloadKey()"
                        [canOperate]="canOpenStockOperation()"
                        (retry)="reloadStocks()"
                        (operate)="openStockOperationDialog($event)"
                    />
                }
            </div>
        }

        <app-product-stock-operation-dialog [product]="product()" [stocks]="stocksRows()" (saved)="reloadStocks()" />

        <p-confirmdialog [style]="{ width: 'min(32.1429rem, 95vw)' }" />
    `
})
export class ProductDetailPageComponent implements OnInit {
    /** Kimlik kartı satırı: yalnız dolu alanlar "Ad: değer" olarak yazılır ("SKU: —" gürültüsü yok, G-05). */
    protected labelled(fields: readonly (readonly [string, string | null | undefined])[]): string {
        return joinPresent(
            fields.map(([label, value]) => (value && value.trim() !== '—' ? `${label}: ${value}` : '')),
            ' · '
        );
    }

    private readonly productService = inject(ProductService);
    private readonly confirmationService = inject(ConfirmationService);
    private readonly messages = inject(MessageService);
    private readonly auth = inject(AuthService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly canUpdateProduct = this.auth.hasOperationClaim(PRODUCTS_UPDATE_CLAIM);
    readonly canDeactivateProduct = this.auth.hasOperationClaim(PRODUCTS_DEACTIVATE_CLAIM);
    readonly canCreateStockMovement = this.auth.hasOperationClaim(STOCK_MOVEMENTS_CREATE_CLAIM);
    readonly canReadDrugGuide = this.auth.hasOperationClaim(DRUG_GUIDE_READ_CLAIM);

    readonly emptyMark = '—';
    protected readonly tileGridClass = DETAIL_TILE_GRID_CLASS;
    readonly showEmptyFields = signal(false);

    /** "Ürün bilgileri" kutuları: dolu olanlar ve boşlar (`—`) ayrı; boşlar istenince gösterilir. */
    protected infoFields(p: ProductDetailVm): { filled: ProductInfoField[]; empty: ProductInfoField[] } {
        const fields: ProductInfoField[] = [
            { label: 'Farmakolojik şekil', value: p.pharmacologicalForm },
            { label: 'Takdim şekli', value: p.presentationForm },
            { label: 'Ambalaj', value: p.packaging },
            { label: 'Üretici', value: p.manufacturer },
            { label: 'Barkod', value: p.barcode, numeric: true },
            { label: 'Kategori', value: p.categoryName },
            { label: 'KDV oranı', value: p.vatRateLabel, testId: 'product-vat-rate' },
            { label: 'Alış fiyatı (bilgi amaçlı)', value: p.purchasePriceText, numeric: true, testId: 'product-purchase-price', title: 'Bilgi amaçlıdır; stok değeri ve ücret hesabında kullanılmaz.' }
        ];
        const isEmpty = (f: ProductInfoField) => !f.value?.trim() || f.value.trim() === this.emptyMark;

        return { filled: fields.filter((f) => !isEmpty(f)), empty: fields.filter(isEmpty) };
    }
    /** Hizmetin stoğu, partisi ve stok işlemi yoktur (ADR-018). */
    readonly isStockTracked = (p: Pick<ProductDetailVm, 'kind'>) => isStockTrackedKind(p.kind);

    private readonly loader = new RouteEntityLoader<ProductDetailVm>({
        fetch: (id) => this.productService.getById(id),
        invalidIdMessage: 'Geçersiz ürün.',
        errorMessage: (e) => panelHttpFailureMessage(e, 'Ürün yüklenemedi.'),
        onRouteChange: (id) => {
            if (id) {
                this.mutationError.set(null);
                this.stocksRows.set([]);
                this.stocksError.set(null);
            }
        },
        onLoaded: (_, id) => this.loadStocks(id)
    });

    readonly loading = this.loader.loading;
    readonly error = this.loader.error;
    readonly product = this.loader.value;

    readonly mutationBusy = signal(false);
    readonly mutationError = signal<string | null>(null);

    readonly stocksLoading = signal(false);
    readonly stocksError = signal<string | null>(null);
    readonly stocksRows = signal<ProductStockVm[]>([]);
    /** Stok yeniden yüklenince parti listeleri de yenilensin. */
    readonly batchesReloadKey = signal(0);

    private readonly stockOperationDialog = viewChild.required(ProductStockOperationDialogComponent);

    /** Salt okunur değil ve en az bir işlem hakkı (stok hareketi veya ürün güncelleme). */
    canOpenStockOperation(): boolean {
        return !this.ro.mutationBlocked() && (this.canCreateStockMovement || this.canUpdateProduct);
    }

    /** Üst başlık Stok işlemi — stok listesi ve aktif klinik durumuna göre */
    isHeaderStockOperationDisabled(): boolean {
        if (!this.canOpenStockOperation()) {
            return true;
        }

        if (this.stocksLoading()) {
            return true;
        }

        const rows = this.stocksRows();

        if (rows.length === 0) {
            if (!this.auth.getClinicId()?.trim()) {
                return true;
            }

            if (!this.canCreateStockMovement) {
                return true;
            }
        }

        return false;
    }

    headerStockOperationTitle(): string {
        if (this.isHeaderStockOperationDisabled() && this.stocksRows().length === 0 && !this.auth.getClinicId()?.trim()) {
            return 'Bu ürün için henüz klinik stok kaydı yok. İlk stok kaydı oluşturmak için klinik bilgisi gereklidir.';
        }

        if (this.isHeaderStockOperationDisabled() && this.stocksRows().length === 0 && !this.canCreateStockMovement) {
            return 'Stok girişi/çıkışı için yetki veya klinik bağlamı gerekli.';
        }

        return 'Stok girişi, çıkışı veya minimum stok';
    }

    openStockOperationFromHeader(): void {
        if (!this.canOpenStockOperation() || this.isHeaderStockOperationDisabled()) {
            return;
        }

        this.stockOperationDialog().openFromHeader();
    }

    openStockOperationDialog(row: ProductStockVm): void {
        if (!this.canOpenStockOperation()) {
            return;
        }

        this.stockOperationDialog().openForRow(row);
    }

    ngOnInit(): void {
        // Oluşturma ve düzenleme sonrası kısa onay (query `saved=1`, H13).
        if (this.route.snapshot.queryParamMap.get('saved') === '1') {
            addTracedToastOnOpen(this.messages, 'ProductDetailPage', this.router.url, {
                severity: 'success',
                summary: 'Tamam',
                detail: 'Ürün kaydedildi.'
            });
            void this.router.navigate([], { relativeTo: this.route, queryParams: { saved: null }, queryParamsHandling: 'merge', replaceUrl: true });
        }

        this.loader.init();
    }

    reload(): void {
        this.loader.reload();
    }

    reloadStocks(): void {
        if (this.loader.id) {
            this.loadStocks(this.loader.id);
        }
    }

    private loadStocks(productId: string): void {
        this.stocksLoading.set(true);
        this.stocksError.set(null);
        this.productService.getStocksByProductId(productId).subscribe({
            next: (rows) => {
                this.stocksRows.set(rows);
                this.batchesReloadKey.update((k) => k + 1);
                this.stocksLoading.set(false);
            },
            error: (e: Error) => {
                this.stocksError.set(panelHttpFailureMessage(e, 'Stok bilgileri yüklenemedi.'));
                this.stocksLoading.set(false);
            }
        });
    }

    onDeactivateClick(): void {
        const id = this.loader.id;
        const p = this.product();

        if (!id || !p?.isActive || this.ro.mutationBlocked() || !this.canDeactivateProduct) {
            return;
        }

        this.confirmationService.confirm({
            header: 'Ürünü pasifleştir',
            message: 'Bu ürünü pasifleştirmek istediğinize emin misiniz?',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Pasife al',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-danger',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () => {
                this.mutationBusy.set(true);
                this.mutationError.set(null);
                this.productService.deactivate(id).subscribe({
                    next: () => {
                        this.mutationBusy.set(false);
                        this.reload();
                    },
                    error: (e: Error) => {
                        this.mutationBusy.set(false);
                        this.mutationError.set(panelHttpFailureMessage(e, 'Pasife alınamadı.'));
                    }
                });
            }
        });
    }

    onActivateClick(): void {
        const id = this.loader.id;
        const p = this.product();

        if (!id || !p || p.isActive || this.ro.mutationBlocked() || !this.canUpdateProduct) {
            return;
        }

        this.confirmationService.confirm({
            header: 'Ürünü aktifleştir',
            message: 'Bu ürünü tekrar aktif hale getirmek istediğinize emin misiniz?',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Aktifleştir',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-primary',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () => {
                this.mutationBusy.set(true);
                this.mutationError.set(null);
                this.productService.activate(id).subscribe({
                    next: () => {
                        this.mutationBusy.set(false);
                        this.reload();
                    },
                    error: (e: Error) => {
                        this.mutationBusy.set(false);
                        this.mutationError.set(panelHttpFailureMessage(e, 'Aktifleştirme başarısız.'));
                    }
                });
            }
        });
    }
}
