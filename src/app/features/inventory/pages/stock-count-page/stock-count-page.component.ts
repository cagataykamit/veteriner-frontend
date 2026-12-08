import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { map, type Observable, of, switchMap, tap } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { STOCK_MOVEMENTS_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { stockCountDifferenceText } from '@/app/features/inventory/data/stock-count.mapper';
import type { StockCountLineVm, StockCountVm } from '@/app/features/inventory/models/stock-count.model';
import { StockCountService } from '@/app/features/inventory/services/stock-count.service';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import type { HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';

/** Türkçe ve aksan duyarsız arama anahtarı ("karabas" → Karabaş). */
function searchKey(value: string): string {
    return value.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

/** Girişte kabul edilen en büyük sayım miktarı (sunucu sınırıyla aynı). */
const MAX_COUNTED = 1_000_000;

/**
 * Stok sayım tablosu (ADR-056 K7): sayılan miktar satır satır girilir, "Kaydet" kısmi kaydeder. "Sayımı tamamla" farkları
 * tek işlemde düzeltme hareketi olarak yazar; sayılmayan satırlar değişmez. Sayımda bulunan, sistemde olmayan parti
 * "Bulunan parti" olarak eklenir ve tamamlamada stoğa girer.
 */
@Component({
    selector: 'app-stock-count-page',
    standalone: true,
    imports: [FormsModule, RouterLink, ButtonModule, ConfirmDialogModule, SelectModule, TableModule, DateInputComponent, AppPageHeaderComponent, AppLoadingStateComponent, AppErrorStateComponent, AppStatusTagComponent, ReasonConfirmDialogComponent],
    providers: [ConfirmationService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="card">
            @if (loading()) {
                <app-loading-state message="Sayım yükleniyor…" />
            } @else if (loadError()) {
                <app-error-state [detail]="loadError()!" (retry)="load()" />
            } @else if (count(); as c) {
                <app-page-header title="Stok sayımı" categoryLink="/panel/stock-counts" [titleNote]="c.summary.createdText">
                    <app-status-tag actions [label]="c.summary.statusLabel" [severity]="c.summary.statusSeverity" />
                </app-page-header>

                <div class="flex flex-wrap gap-x-6 gap-y-1 text-sm mb-4" data-testid="stock-count-progress">
                    <span>{{ countedCount() }} / {{ c.lines.length }} satır sayıldı</span>
                    <span>{{ differenceCount() }} satırda fark</span>
                    @if (c.summary.note !== '—') {
                        <span class="text-muted-color">Not: {{ c.summary.note }}</span>
                    }
                    @if (!c.isDraft) {
                        <span class="text-muted-color">Kapanış: {{ c.summary.closedText }}</span>
                    }
                </div>

                <div class="flex flex-wrap gap-3 items-end mb-3">
                    <div class="grow max-w-md">
                        <label for="count-search" class="block text-sm font-medium text-muted-color mb-2">Ürün ara</label>
                        <input id="count-search" class="w-full p-inputtext p-component" [ngModel]="search()" (ngModelChange)="search.set($event)" placeholder="Ürün adı, SKU, seri no" />
                    </div>
                    @if (c.isDraft && canEdit) {
                        <button pButton type="button" severity="secondary" (click)="foundOpen.set(!foundOpen())" data-testid="found-batch-toggle"><i class="p-button-icon pi pi-plus"></i>Bulunan parti ekle</button>
                    }
                </div>

                @if (foundOpen() && c.isDraft) {
                    <div class="border border-surface-200 dark:border-surface-700 rounded-border p-3 mb-4" data-testid="found-batch-form">
                        <p class="mt-0 mb-3 text-sm text-muted-color">Sistemde olmayan, rafta bulunan bir seri/lot. Tamamlayınca yeni parti olarak stoğa girer.</p>
                        <div class="grid grid-cols-12 gap-3">
                            <div class="col-span-12 md:col-span-4">
                                <label for="found-product" class="block text-sm font-medium text-muted-color mb-2">Ürün *</label>
                                <p-select inputId="found-product" [options]="c.products" optionLabel="label" optionValue="value" [(ngModel)]="foundProductId" placeholder="Ürün seçin" [filter]="true" filterBy="label" appendTo="body" class="w-full" />
                            </div>
                            <div class="col-span-6 md:col-span-3">
                                <label for="found-lot" class="block text-sm font-medium text-muted-color mb-2">Seri/lot no *</label>
                                <input id="found-lot" class="w-full p-inputtext p-component" [(ngModel)]="foundLot" maxlength="100" />
                            </div>
                            <div class="col-span-6 md:col-span-3">
                                <label for="found-expiry" class="block text-sm font-medium text-muted-color mb-2">SKT{{ foundRequiresExpiry() ? ' *' : '' }}</label>
                                <app-date-input inputId="found-expiry" type="date" [(ngModel)]="foundExpiry" />
                            </div>
                            <div class="col-span-6 md:col-span-2">
                                <label for="found-qty" class="block text-sm font-medium text-muted-color mb-2">Sayılan *</label>
                                <input id="found-qty" type="number" step="any" min="0" class="w-full p-inputtext p-component" [(ngModel)]="foundQuantity" />
                            </div>
                        </div>
                        <div class="flex gap-2 mt-3">
                            <button pButton type="button" (click)="addFoundBatch()" [disabled]="busy()" data-testid="found-batch-add"><i class="p-button-icon pi pi-check"></i>Ekle</button>
                            <button pButton type="button" severity="secondary" (click)="foundOpen.set(false)"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                        </div>
                    </div>
                }

                <p-table [value]="visibleLines()" dataKey="id" styleClass="p-datatable-sm" [tableStyle]="{ 'min-width': '52rem' }">
                    <ng-template #header>
                        <tr>
                            <th>Ürün</th>
                            <th>Parti</th>
                            <th class="text-right">Beklenen</th>
                            <th class="text-right" style="width: 10rem">Sayılan</th>
                            <th class="text-right">Fark</th>
                        </tr>
                    </ng-template>
                    <ng-template #body let-line>
                        <tr [attr.data-testid]="'count-line-' + line.id">
                            <td class="max-w-[16rem] break-words">
                                <span class="font-medium">{{ line.productName }}</span>
                                @if (line.productSku !== '—') {
                                    <span class="text-muted-color text-sm"> · {{ line.productSku }}</span>
                                }
                                @if (line.countRequired && c.isDraft) {
                                    <app-status-tag class="ml-2" label="Sayım gerekli" severity="danger" />
                                }
                            </td>
                            <td class="text-sm">
                                {{ line.batchText }}
                                @if (line.isFoundBatch && c.isDraft && canEdit) {
                                    <button type="button" class="ml-2 text-primary bg-transparent border-0 cursor-pointer p-0 text-sm" (click)="removeFoundBatch(line)">Kaldır</button>
                                }
                            </td>
                            <td class="text-right whitespace-nowrap">{{ line.isFoundBatch ? '—' : line.expectedText + ' ' + line.unit }}</td>
                            <td class="text-right">
                                @if (c.isDraft && canEdit) {
                                    <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        class="w-full p-inputtext p-component text-right"
                                        [attr.aria-label]="line.productName + ' ' + line.batchText + ' sayılan'"
                                        [value]="countedValue(line) ?? ''"
                                        (input)="setCounted(line, $any($event.target).value)"
                                    />
                                } @else {
                                    {{ countedValue(line) ?? '—' }}
                                }
                            </td>
                            <td class="text-right whitespace-nowrap font-medium" [class.text-danger]="differenceOf(line) < 0" [class.text-green-700]="differenceOf(line) > 0">{{ differenceText(line) }}</td>
                        </tr>
                    </ng-template>
                    <ng-template #emptymessage>
                        <tr><td colspan="5" class="text-muted-color">Aramaya uyan satır yok.</td></tr>
                    </ng-template>
                </p-table>

                @if (actionError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ actionError() }}</p>
                }
                @if (invalidCount() > 0) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ invalidCount() }} satırda geçersiz miktar var (0 ile 1.000.000 arası olmalı).</p>
                }

                @if (c.isDraft && canEdit) {
                    <div class="flex flex-wrap gap-2 mt-5">
                        <button pButton type="button" severity="secondary" (click)="save()" [disabled]="busy() || !dirty() || invalidCount() > 0" data-testid="stock-count-save"><i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-save'"></i>Kaydet</button>
                        <button pButton type="button" (click)="confirmComplete()" [disabled]="busy() || countedCount() === 0 || invalidCount() > 0" data-testid="stock-count-complete"><i class="p-button-icon" [class]="completing() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Sayımı tamamla</button>
                        <button pButton type="button" severity="secondary" [text]="true" (click)="cancelOpen.set(true)" [disabled]="busy()" data-testid="stock-count-cancel"><i class="p-button-icon pi pi-ban"></i>Sayımı iptal et</button>
                    </div>
                } @else if (!c.isDraft) {
                    <p class="mt-5 mb-0 text-sm"><a routerLink="/panel/stock-movements" class="text-primary font-medium no-underline">Sayım farklarını stok hareketlerinde görün →</a></p>
                }
            }
        </div>

        <app-reason-confirm-dialog
            [(visible)]="cancelOpen"
            header="Sayımı iptal et"
            description="Stok değişmez; sayım iptal edildi olarak kayıtlarda kalır."
            confirmLabel="Sayımı iptal et"
            failureFallback="Sayım iptal edilemedi."
            [execute]="cancelCount"
            (confirmed)="load()"
        />
        <p-confirmdialog [style]="{ width: 'min(34.2858rem, 95vw)' }" />
    `
})
export class StockCountPageComponent implements OnInit, HasUnsavedChanges {
    private readonly service = inject(StockCountService);
    private readonly route = inject(ActivatedRoute);
    private readonly confirmation = inject(ConfirmationService);
    readonly canEdit = inject(AuthService).hasOperationClaim(STOCK_MOVEMENTS_CREATE_CLAIM);

    readonly count = signal<StockCountVm | null>(null);
    readonly loading = signal(true);
    readonly loadError = signal<string | null>(null);
    readonly actionError = signal<string | null>(null);
    readonly saving = signal(false);
    readonly completing = signal(false);
    readonly busy = computed(() => this.saving() || this.completing());
    readonly search = signal('');
    readonly cancelOpen = signal(false);
    readonly foundOpen = signal(false);

    /** Kaydedilmemiş girişler: satır → sayılan (boş = sayılmadı); geçersiz girişte `NaN`. */
    private readonly edits = signal<Record<string, number | null>>({});
    /** Tamamlama ekran başına bir kez üretilir; yeniden denemede aynı kalır (ikinci düzeltme yazılmaz). */
    private readonly completeRequestId = crypto.randomUUID();

    readonly foundProduct = signal<string | null>(null);
    /** Seçilen ürün aşı/kontrollü ise SKT de zorunludur. */
    readonly foundRequiresExpiry = computed(() => this.count()?.products.find((p) => p.value === this.foundProduct())?.requiresLotAndExpiry ?? false);

    get foundProductId(): string | null {
        return this.foundProduct();
    }

    set foundProductId(value: string | null) {
        this.foundProduct.set(value);
    }

    foundLot = '';
    foundExpiry = '';
    foundQuantity: number | null = null;

    readonly dirty = computed(() => Object.keys(this.edits()).length > 0);
    readonly invalidCount = computed(() => Object.values(this.edits()).filter((v) => v != null && (Number.isNaN(v) || v < 0 || v > MAX_COUNTED)).length);
    readonly countedCount = computed(() => (this.count()?.lines ?? []).filter((l) => this.countedValue(l) != null).length);
    readonly differenceCount = computed(() => (this.count()?.lines ?? []).filter((l) => this.differenceOf(l) !== 0).length);

    readonly visibleLines = computed(() => {
        const lines = this.count()?.lines ?? [];
        const q = searchKey(this.search().trim());

        return q ? lines.filter((l) => searchKey(`${l.productName} ${l.productSku} ${l.batchText}`).includes(q)) : lines;
    });

    ngOnInit(): void {
        this.load();
    }

    hasUnsavedChanges(): boolean {
        return this.dirty();
    }

    load(): void {
        const id = this.route.snapshot.paramMap.get('id') ?? '';

        this.loading.set(true);
        this.loadError.set(null);
        this.service.get(id).subscribe({
            next: (c) => this.apply(c),
            error: (e: Error) => {
                this.loadError.set(e.message);
                this.loading.set(false);
            }
        });
    }

    countedValue(line: StockCountLineVm): number | null {
        const edits = this.edits();

        return line.id in edits ? edits[line.id] : line.countedQuantity;
    }

    differenceOf(line: StockCountLineVm): number {
        const counted = this.countedValue(line);

        return counted == null || Number.isNaN(counted) ? 0 : counted - line.expectedQuantity;
    }

    differenceText(line: StockCountLineVm): string {
        const counted = this.countedValue(line);

        return counted == null || Number.isNaN(counted) ? '' : `${stockCountDifferenceText(counted, line.expectedQuantity)} ${line.unit}`.trim();
    }

    setCounted(line: StockCountLineVm, raw: string): void {
        const text = (raw ?? '').trim().replace(',', '.');
        const value = text === '' ? null : Number(text);
        const next = { ...this.edits() };

        if (value === line.countedQuantity) {
            delete next[line.id];
        } else {
            next[line.id] = value;
        }

        this.edits.set(next);
        this.actionError.set(null);
    }

    save(): void {
        // Hata `persist` içinde ekrana yazılır.
        this.persist().subscribe({ error: () => undefined });
    }

    confirmComplete(): void {
        const c = this.count();

        if (!c) {
            return;
        }

        const uncounted = c.lines.length - this.countedCount();
        const diff = this.differenceCount();

        this.confirmation.confirm({
            header: 'Sayımı tamamla',
            message:
                (diff > 0 ? `${diff} satırdaki fark stok düzeltmesi olarak yazılacak.` : 'Fark yok; stok değişmeyecek.') +
                (uncounted > 0 ? ` Sayılmayan ${uncounted} satır değişmez.` : '') +
                ' Tamamlanan sayım değiştirilemez.',
            acceptLabel: 'Sayımı tamamla',
            rejectLabel: 'Vazgeç',
            accept: () => this.complete()
        });
    }

    addFoundBatch(): void {
        const c = this.count();
        const product = c?.products.find((p) => p.value === this.foundProductId);

        if (!c || !product || !this.foundLot.trim() || !(this.foundQuantity != null && this.foundQuantity > 0)) {
            this.actionError.set('Bulunan parti için ürün, seri/lot no ve sıfırdan büyük sayılan miktar girin.');

            return;
        }

        if (product.requiresLotAndExpiry && !this.foundExpiry) {
            this.actionError.set('Aşı ve kontrollü ürünlerde son kullanma tarihi zorunludur.');

            return;
        }

        this.saving.set(true);
        this.persistIfDirty()
            .pipe(
                switchMap((rowVersion) =>
                    this.service.addFoundBatch(c.summary.id, rowVersion, {
                        productId: product.value,
                        lotNumber: this.foundLot,
                        expiryDate: this.foundExpiry || null,
                        countedQuantity: this.foundQuantity!
                    })
                )
            )
            .subscribe({
                next: (updated) => {
                    this.apply(updated);
                    this.foundOpen.set(false);
                    this.foundProductId = null;
                    this.foundLot = '';
                    this.foundExpiry = '';
                    this.foundQuantity = null;
                },
                error: (e: Error) => this.fail(e)
            });
    }

    removeFoundBatch(line: StockCountLineVm): void {
        const c = this.count();

        if (!c) {
            return;
        }

        this.saving.set(true);
        this.persistIfDirty()
            .pipe(switchMap((rowVersion) => this.service.removeFoundBatch(c.summary.id, line.id, rowVersion)))
            .subscribe({ next: (updated) => this.apply(updated), error: (e: Error) => this.fail(e) });
    }

    readonly cancelCount = (reason: string): Observable<unknown> => {
        const c = this.count()!;

        this.edits.set({});

        return this.service.cancel(c.summary.id, c.rowVersion, reason);
    };

    private complete(): void {
        const c = this.count();

        if (!c) {
            return;
        }

        this.completing.set(true);
        this.persistIfDirty()
            .pipe(switchMap((rowVersion) => this.service.complete(c.summary.id, rowVersion, this.completeRequestId)))
            .subscribe({
                next: (updated) => {
                    this.completing.set(false);
                    this.apply(updated);
                },
                error: (e: Error) => {
                    this.completing.set(false);
                    this.fail(e);
                }
            });
    }

    /** Kaydedilmemiş girişleri yazar; güncel sürümü döner. */
    private persistIfDirty(): Observable<string> {
        return this.dirty() ? this.persist() : of(this.count()!.rowVersion);
    }

    private persist(): Observable<string> {
        const c = this.count()!;
        const lines = Object.entries(this.edits()).map(([lineId, countedQuantity]) => ({ lineId, countedQuantity }));

        this.saving.set(true);

        return this.service.record(c.summary.id, c.rowVersion, lines).pipe(
            tap({ next: (updated) => this.apply(updated), error: (e: Error) => this.fail(e) }),
            map((updated) => updated.rowVersion)
        );
    }

    private apply(c: StockCountVm): void {
        this.count.set(c);
        this.edits.set({});
        this.loading.set(false);
        this.saving.set(false);
        this.actionError.set(null);
    }

    private fail(e: Error): void {
        this.saving.set(false);
        this.actionError.set(e.message);
    }
}
