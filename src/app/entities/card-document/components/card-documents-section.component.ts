import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { catchError, concatMap, EMPTY, finalize, from, tap } from 'rxjs';
import type { CardDocumentCategory, CardDocumentSubject, CardDocumentVm } from '@/app/entities/card-document/models/card-document.model';
import { cardDocumentsPath, CardDocumentsService } from '@/app/entities/card-document/services/card-documents.service';
import { CARD_DOCUMENT_CATEGORIES, CARD_DOCUMENT_DESCRIPTION_MAX, cardDocumentCategoryLabel, groupCardDocumentsByMonth, guessCardDocumentCategory } from '@/app/entities/card-document/utils/card-document.utils';
import { formatFileSize, precheckStoredFile, STORED_FILE_ACCEPT, STORED_FILE_MAX_BYTES } from '@/app/shared/files/stored-file.utils';
import { TrDatePipe } from '@/app/shared/pipes/tr-date.pipe';
import { AppTrialLimitNoticeComponent } from '@/app/shared/ui/trial-limit-notice/app-trial-limit-notice.component';
import { trialLimitMessage } from '@/app/shared/utils/api-error.utils';
import { triggerBlobDownload } from '@/app/shared/utils/file-download.utils';

type CategoryFilter = 'All' | CardDocumentCategory;

interface StagedItem {
    readonly key: number;
    readonly file: File;
    category: CardDocumentCategory;
    description: string;
    status: 'pending' | 'uploading' | 'failed' | 'rejected';
    progress: number;
    error: string | null;
}

/** Açılan PDF sekmesindeki blob adresi bu süre sonra serbest bırakılır. */
const PDF_URL_REVOKE_MS = 60_000;

/** Tür renkleri (rozet ve sol çizgi); ad listesi `CARD_DOCUMENT_CATEGORIES` ile aynı. */
const CATEGORY_TONES: Record<CardDocumentCategory, string> = {
    LabResult: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
    Photo: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
    Consent: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
    PreviousRecord: 'bg-stone-200 text-stone-800 dark:bg-stone-700/50 dark:text-stone-200',
    Report: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
    Other: 'bg-slate-100 text-slate-700 dark:bg-slate-700/50 dark:text-slate-200'
};

let nextKey = 1;

/**
 * Hasta/müşteri kartının belgeleri (`docs/CARD_DOCUMENTS_API_CONTRACT.md`), "dizin" düzeni: solda tür filtresi ve sayılar, sağda aylara
 * bölünmüş satırlar. Kartın tamamı bırakma alanıdır; bırakılan/seçilen dosyalar önce ön kontrolden geçip "yüklenecekler" bloğunda türü
 * (addan tahmin) ve açıklamasıyla bekler, "Yükle" ile sırayla gönderilir. Satıra tıklayınca sağdan önizleme paneli açılır: görüntü kısa
 * ömürlü imzalı URL ile, PDF Bearer ile alınıp yeni sekmede açılır.
 */
@Component({
    selector: 'app-card-documents-section',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, DrawerModule, InputTextModule, ProgressBarModule, SelectModule, TrDatePipe, AppTrialLimitNoticeComponent],
    template: `
        <section class="card mb-0 @container relative" [attr.aria-labelledby]="uid + '-title'" data-testid="card-documents-section" (dragenter)="onDragEnter($event)" (dragover)="onDragOver($event)" (dragleave)="onDragLeave()" (drop)="onDrop($event)">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4">
                <h5 class="m-0" [id]="uid + '-title'">Belgeler</h5>
                @if (canWrite()) {
                    <span class="text-sm text-muted-color hidden @2xl:inline">Dosyayı kartın üzerine bırakabilirsiniz</span>
                    <button pButton type="button" size="small" class="ml-auto" [disabled]="uploading()" data-testid="card-documents-add" (click)="picker.click()"><i class="p-button-icon pi pi-plus"></i>Belge ekle</button>
                    <input #picker type="file" class="hidden" multiple [accept]="accept" (change)="onPicked($event)" data-testid="card-documents-input" />
                }
            </div>

            @if (staged().length > 0) {
                <div class="bg-emphasis rounded-border p-3 mb-4" data-testid="card-documents-staged">
                    <div class="text-sm font-medium mb-2">Yüklenecek dosyalar</div>
                    <ul class="list-none m-0 p-0 flex flex-col gap-2">
                        @for (item of staged(); track item.key) {
                            <li class="flex flex-col gap-2 @3xl:flex-row @3xl:items-center rounded-border bg-surface-0 dark:bg-surface-900 p-2" [attr.data-status]="item.status">
                                <div class="flex items-center gap-2 min-w-0 @3xl:w-64 @3xl:shrink-0">
                                    <i [class]="item.file.type.startsWith('image/') ? 'pi pi-image text-muted-color' : 'pi pi-file-pdf text-muted-color'" aria-hidden="true"></i>
                                    <span class="font-medium truncate" [title]="item.file.name">{{ item.file.name }}</span>
                                    <span class="text-xs text-muted-color shrink-0">{{ size(item.file.size) }}</span>
                                </div>
                                @if (item.status === 'rejected') {
                                    <small class="text-danger flex-1" role="alert">{{ item.error }}</small>
                                } @else {
                                    <p-select
                                        [options]="categoryOptions"
                                        optionLabel="label"
                                        optionValue="value"
                                        [ngModel]="item.category"
                                        (ngModelChange)="setCategory(item, $event)"
                                        [disabled]="item.status === 'uploading'"
                                        size="small"
                                        class="@3xl:w-44"
                                        [ariaLabel]="item.file.name + ' türü'"
                                    />
                                    <input
                                        pInputText
                                        pSize="small"
                                        type="text"
                                        class="flex-1 min-w-0"
                                        placeholder="Açıklama (isteğe bağlı)"
                                        [maxlength]="descriptionMax"
                                        [ngModel]="item.description"
                                        (ngModelChange)="setDescription(item, $event)"
                                        [disabled]="item.status === 'uploading'"
                                        [attr.aria-label]="item.file.name + ' açıklaması'"
                                    />
                                }
                                @if (item.status === 'uploading') {
                                    <p-progressbar [value]="item.progress" [showValue]="false" class="@3xl:w-24 h-2" [attr.aria-label]="item.file.name + ' yükleniyor'" />
                                } @else {
                                    <button pButton type="button" size="small" [text]="true" severity="secondary" [disabled]="uploading()" (click)="unstage(item)">Çıkar</button>
                                }
                                @if (item.status === 'failed') {
                                    <small class="text-danger @3xl:basis-full" role="alert">{{ item.error }}</small>
                                }
                            </li>
                        }
                    </ul>
                    <div class="flex justify-end gap-2 mt-3">
                        <button pButton type="button" size="small" [text]="true" severity="secondary" [disabled]="uploading()" (click)="clearStaged()">Vazgeç</button>
                        <button pButton type="button" size="small" [disabled]="uploadableCount() === 0 || uploading()" [loading]="uploading()" data-testid="card-documents-upload" (click)="uploadStaged()">Yükle ({{ uploadableCount() }})</button>
                    </div>
                    @if (trialLimitError(); as message) {
                        <div class="mt-3"><app-trial-limit-notice [message]="message" /></div>
                    }
                </div>
            }

            @if (loadError()) {
                <p class="text-danger text-sm m-0" role="alert">
                    {{ loadError() }}
                    <button pButton type="button" size="small" [text]="true" (click)="load()">Tekrar dene</button>
                </p>
            } @else if (loading() && documents().length === 0) {
                <p class="text-sm text-muted-color m-0">Belgeler yükleniyor…</p>
            } @else if (documents().length === 0) {
                <p class="text-sm text-muted-color m-0" data-testid="card-documents-empty">
                    Bu kartta belge yok.
                    @if (canWrite()) {
                        Tahlil, fotoğraf, onam formu ya da eski kayıt ekleyebilirsiniz.
                    }
                </p>
            } @else {
                <div class="flex flex-col gap-4 @3xl:flex-row @3xl:gap-6">
                    <nav class="@3xl:w-48 @3xl:shrink-0" aria-label="Belge türü filtresi">
                        <ul class="list-none m-0 p-0 flex gap-2 overflow-x-auto @3xl:flex-col @3xl:gap-0.5 @3xl:overflow-visible">
                            @for (f of filters(); track f.value) {
                                <li class="shrink-0">
                                    <button type="button" class="card-docs-filter" [class.card-docs-filter--active]="activeFilter() === f.value" [attr.aria-pressed]="activeFilter() === f.value" (click)="activeFilter.set(f.value)">
                                        <span>{{ f.label }}</span>
                                        <span class="card-docs-filter__count">{{ f.count }}</span>
                                    </button>
                                </li>
                            }
                        </ul>
                    </nav>

                    <div class="flex-1 min-w-0">
                        @for (group of groups(); track group.key) {
                            <div class="text-xs font-semibold tracking-wider uppercase text-muted-color pt-1 pb-1.5 border-b border-surface">{{ group.label }}</div>
                            <ul class="list-none m-0 p-0 mb-3">
                                @for (doc of group.documents; track doc.id) {
                                    <li class="card-docs-row" [class.card-docs-row--selected]="selected()?.id === doc.id" data-testid="card-document-row">
                                        <button type="button" class="card-docs-row__open" [attr.aria-label]="doc.file.fileName + ' — önizle'" (click)="open(doc)">
                                            <span class="inline-flex items-center justify-center shrink-0 w-10 h-10 overflow-hidden rounded-border bg-emphasis">
                                                @if (doc.file.kind === 'Image') {
                                                    @if (urls()[doc.id]; as url) {
                                                        <img [src]="url" alt="" class="w-full h-full object-cover" loading="lazy" decoding="async" (error)="onImageError(doc)" />
                                                    } @else {
                                                        <i class="pi pi-image text-muted-color" aria-hidden="true"></i>
                                                    }
                                                } @else {
                                                    <span class="text-[0.65rem] font-bold tracking-wide text-red-600">PDF</span>
                                                }
                                            </span>
                                            <span class="min-w-0 flex-1 text-left">
                                                <span class="block font-medium truncate">{{ doc.file.fileName }}</span>
                                                <span class="block text-xs text-muted-color truncate">{{ subLine(doc) }}</span>
                                            </span>
                                            <span class="hidden @3xl:inline-flex" [class]="tone(doc.category)">{{ label(doc.category) }}</span>
                                            <span class="hidden @3xl:inline text-sm text-muted-color w-24 text-right tabular-nums">{{ doc.createdAtUtc | trDate }}</span>
                                            <span class="hidden @3xl:inline text-sm text-muted-color w-16 text-right tabular-nums">{{ size(doc.file.sizeBytes) }}</span>
                                        </button>
                                        <div class="flex items-center gap-1 shrink-0">
                                            @if (confirmDeleteId() === doc.id) {
                                                <span class="text-sm">Silinsin mi?</span>
                                                <button pButton type="button" size="small" severity="danger" [text]="true" [disabled]="deletingId() === doc.id" (click)="remove(doc)">Sil</button>
                                                <button pButton type="button" size="small" severity="secondary" [text]="true" (click)="confirmDeleteId.set(null)">Vazgeç</button>
                                            } @else {
                                                <button pButton type="button" iconOnly size="small" [text]="true" severity="secondary" [attr.aria-label]="doc.file.fileName + ' indir'" (click)="download(doc)">
                                                    <i class="p-button-icon pi pi-download"></i>
                                                </button>
                                                @if (canWrite()) {
                                                    <button
                                                        pButton
                                                        type="button"
                                                        iconOnly
                                                        size="small"
                                                        [text]="true"
                                                        severity="secondary"
                                                        [attr.aria-label]="doc.file.fileName + ' sil'"
                                                        data-testid="card-document-delete"
                                                        (click)="confirmDeleteId.set(doc.id)"
                                                    >
                                                        <i class="p-button-icon pi pi-trash"></i>
                                                    </button>
                                                }
                                            }
                                        </div>
                                    </li>
                                }
                            </ul>
                        } @empty {
                            <p class="text-sm text-muted-color m-0">Bu türde belge yok.</p>
                        }
                    </div>
                </div>
            }

            @if (actionError()) {
                <p class="text-danger text-sm mt-2 mb-0" role="alert">{{ actionError() }}</p>
            }

            @if (dragActive()) {
                <div class="card-docs-drop" aria-hidden="true">
                    <i class="pi pi-cloud-upload !text-3xl"></i>
                    <div class="text-lg font-semibold">Bırakın</div>
                    <div class="text-sm">Dosyalar {{ cardName() || 'bu' }} kartına eklenecek · PDF, JPEG, PNG, WebP · en çok {{ maxSizeLabel }}</div>
                </div>
            }
        </section>

        <p-drawer [(visible)]="previewOpen" position="right" [style]="{ width: 'min(36rem, 100vw)' }" (onHide)="selected.set(null)">
            <ng-template #header>
                @if (selected(); as doc) {
                    <div class="flex flex-col gap-1 min-w-0">
                        <span class="p-drawer-title truncate">{{ doc.file.fileName }}</span>
                        <span class="self-start" [class]="tone(doc.category)">{{ label(doc.category) }}</span>
                    </div>
                }
            </ng-template>
            @if (selected(); as doc) {
                <div class="flex flex-col gap-4" data-testid="card-document-preview">
                    @if (doc.file.kind === 'Image') {
                        <div class="flex items-center justify-center min-h-56 rounded-border bg-emphasis overflow-hidden">
                            @if (urls()[doc.id]; as url) {
                                <img [src]="url" [alt]="doc.file.fileName" class="max-w-full max-h-[60vh] object-contain" (error)="onImageError(doc)" />
                            } @else {
                                <i class="pi pi-image !text-4xl text-muted-color" aria-hidden="true"></i>
                            }
                        </div>
                    } @else {
                        <div class="flex flex-col gap-3 items-center justify-center min-h-56 rounded-border bg-emphasis">
                            <span class="text-2xl font-bold text-red-600">PDF</span>
                            <button pButton type="button" size="small" [outlined]="true" (click)="openPdf(doc)"><i class="p-button-icon pi pi-external-link"></i>Yeni sekmede aç</button>
                        </div>
                    }
                    <dl class="grid grid-cols-[6rem_1fr] gap-x-4 gap-y-1.5 text-sm m-0 [&_dt]:text-muted-color [&_dd]:m-0 [&_dd]:wrap-anywhere">
                        <dt>Açıklama</dt>
                        <dd>{{ doc.description || '—' }}</dd>
                        <dt>Yükleyen</dt>
                        <dd>{{ doc.createdByName || '—' }}</dd>
                        <dt>Tarih</dt>
                        <dd>{{ doc.createdAtUtc | trDate }}</dd>
                        <dt>Boyut</dt>
                        <dd>{{ size(doc.file.sizeBytes) }}</dd>
                    </dl>
                    <div class="flex gap-2">
                        <button pButton type="button" size="small" (click)="download(doc)"><i class="p-button-icon pi pi-download"></i>İndir</button>
                    </div>
                </div>
            }
        </p-drawer>
    `,
    styles: `
        .card-docs-filter {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            width: 100%;
            padding: 0.4rem 0.65rem;
            border: 1px solid var(--p-content-border-color);
            border-radius: var(--p-content-border-radius);
            background: transparent;
            color: inherit;
            font-size: 0.875rem;
            white-space: nowrap;
            cursor: pointer;
        }

        @container (min-width: 48rem) {
            .card-docs-filter {
                border-color: transparent;
            }
        }

        .card-docs-filter:hover {
            background: var(--p-content-hover-background);
        }

        .card-docs-filter--active {
            background: var(--p-highlight-background);
            color: var(--p-highlight-color);
            font-weight: 600;
        }

        .card-docs-filter__count {
            font-variant-numeric: tabular-nums;
            color: var(--p-text-muted-color);
            font-size: 0.8rem;
        }

        .card-docs-row {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            border-bottom: 1px solid var(--p-content-border-color);
        }

        .card-docs-row--selected,
        .card-docs-row:hover {
            background: var(--p-content-hover-background);
        }

        .card-docs-row__open {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            flex: 1;
            min-width: 0;
            padding: 0.5rem 0.25rem;
            border: 0;
            background: transparent;
            color: inherit;
            cursor: pointer;
        }

        .card-docs-drop {
            position: absolute;
            inset: 0;
            z-index: 2;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 0.35rem;
            text-align: center;
            padding: 1rem;
            border: 2px dashed var(--p-primary-color);
            border-radius: inherit;
            background: color-mix(in srgb, var(--p-primary-color) 14%, var(--p-content-background));
            color: var(--p-primary-color);
            pointer-events: none;
        }
    `
})
export class CardDocumentsSectionComponent {
    readonly subject = input.required<CardDocumentSubject>();
    readonly subjectId = input.required<string>();
    /** Bırakma katmanında görünen kart adı (hasta ya da müşteri adı). */
    readonly cardName = input<string | null>(null);
    /** Yükleme ve silme (`*.Update` izni, kart silinmemiş, salt okunur kip kapalı). */
    readonly canWrite = input(false);

    private readonly service = inject(CardDocumentsService);
    private readonly destroyRef = inject(DestroyRef);

    protected readonly uid = `card-docs-${nextKey++}`;
    protected readonly accept = STORED_FILE_ACCEPT;
    protected readonly descriptionMax = CARD_DOCUMENT_DESCRIPTION_MAX;
    protected readonly maxSizeLabel = formatFileSize(STORED_FILE_MAX_BYTES).replace(',0', '');
    protected readonly size = formatFileSize;
    protected readonly label = cardDocumentCategoryLabel;
    protected readonly categoryOptions = CARD_DOCUMENT_CATEGORIES.map((value) => ({ value, label: cardDocumentCategoryLabel(value) }));

    readonly documents = signal<CardDocumentVm[]>([]);
    readonly loading = signal(false);
    readonly loadError = signal<string | null>(null);
    readonly actionError = signal<string | null>(null);
    readonly activeFilter = signal<CategoryFilter>('All');
    readonly staged = signal<StagedItem[]>([]);
    readonly uploading = signal(false);
    readonly trialLimitError = signal<string | null>(null);
    readonly dragActive = signal(false);
    readonly selected = signal<CardDocumentVm | null>(null);
    readonly confirmDeleteId = signal<string | null>(null);
    readonly deletingId = signal<string | null>(null);
    readonly urls = signal<Record<string, string>>({});
    previewOpen = false;

    readonly cardPath = computed(() => cardDocumentsPath(this.subject(), this.subjectId()));
    readonly uploadableCount = computed(() => this.staged().filter((i) => i.status === 'pending' || i.status === 'failed').length);

    /** "Tümü" ve yalnız belgesi olan türler (seçili tür boşalsa da görünür kalır). */
    readonly filters = computed(() => {
        const docs = this.documents();
        const active = this.activeFilter();
        const counts = new Map<CardDocumentCategory, number>();

        docs.forEach((d) => counts.set(d.category, (counts.get(d.category) ?? 0) + 1));

        return [
            { value: 'All' as CategoryFilter, label: 'Tümü', count: docs.length },
            ...CARD_DOCUMENT_CATEGORIES.filter((c) => counts.has(c) || c === active).map((c) => ({ value: c as CategoryFilter, label: cardDocumentCategoryLabel(c), count: counts.get(c) ?? 0 }))
        ];
    });

    readonly visible = computed(() => {
        const filter = this.activeFilter();

        return filter === 'All' ? this.documents() : this.documents().filter((d) => d.category === filter);
    });

    readonly groups = computed(() => groupCardDocumentsByMonth(this.visible()));

    private dragDepth = 0;
    private readonly refreshed = new Set<string>();
    private readonly inflight = new Set<string>();

    constructor() {
        effect(() => {
            this.cardPath();
            untracked(() => this.load());
        });

        effect(() => {
            const path = this.cardPath();
            const images = this.visible().filter((d) => d.file.kind === 'Image');

            untracked(() => images.filter((d) => !this.urls()[d.id]).forEach((d) => this.loadUrl(path, d.id)));
        });
    }

    load(): void {
        this.loading.set(true);
        this.loadError.set(null);
        this.service
            .list(this.cardPath())
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.loading.set(false))
            )
            .subscribe({
                next: (docs) => this.documents.set(docs),
                error: (e: Error) => this.loadError.set(e.message)
            });
    }

    tone(category: CardDocumentCategory): string {
        return `items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${CATEGORY_TONES[category]}`;
    }

    subLine(doc: CardDocumentVm): string {
        return [doc.description, doc.createdByName].filter(Boolean).join(' · ') || cardDocumentCategoryLabel(doc.category);
    }

    // ── Sürükle-bırak ve seçim ──────────────────────────────────────────

    onDragEnter(event: DragEvent): void {
        if (!this.acceptsDrag(event)) {
            return;
        }

        event.preventDefault();
        this.dragDepth++;
        this.dragActive.set(true);
    }

    onDragOver(event: DragEvent): void {
        if (this.acceptsDrag(event)) {
            event.preventDefault();
        }
    }

    onDragLeave(): void {
        this.dragDepth = Math.max(0, this.dragDepth - 1);

        if (this.dragDepth === 0) {
            this.dragActive.set(false);
        }
    }

    onDrop(event: DragEvent): void {
        this.dragDepth = 0;
        this.dragActive.set(false);

        if (!this.acceptsDrag(event)) {
            return;
        }

        event.preventDefault();
        this.stage(Array.from(event.dataTransfer?.files ?? []));
    }

    onPicked(event: Event): void {
        const input = event.target as HTMLInputElement;

        this.stage(Array.from(input.files ?? []));
        input.value = '';
    }

    stage(files: File[]): void {
        if (!this.canWrite() || files.length === 0) {
            return;
        }

        this.trialLimitError.set(null);
        this.staged.update((items) => [
            ...items,
            ...files.map((file): StagedItem => {
                const problem = precheckStoredFile(file);

                return {
                    key: nextKey++,
                    file,
                    category: guessCardDocumentCategory(file),
                    description: '',
                    status: problem ? 'rejected' : 'pending',
                    progress: 0,
                    error: problem
                };
            })
        ]);
    }

    setCategory(item: StagedItem, category: CardDocumentCategory): void {
        this.patchStaged(item.key, { category });
    }

    setDescription(item: StagedItem, description: string): void {
        this.patchStaged(item.key, { description });
    }

    unstage(item: StagedItem): void {
        this.staged.update((items) => items.filter((i) => i.key !== item.key));
    }

    clearStaged(): void {
        this.staged.set([]);
        this.trialLimitError.set(null);
    }

    /** Bekleyen ve başarısız dosyalar sırayla yüklenir; başaran listeye eklenip bloktan çıkar, başarısız kalır. */
    uploadStaged(): void {
        const queue = this.staged().filter((i) => i.status === 'pending' || i.status === 'failed');

        if (queue.length === 0 || this.uploading()) {
            return;
        }

        const path = this.cardPath();

        this.uploading.set(true);
        this.trialLimitError.set(null);
        from(queue)
            .pipe(
                concatMap((item) => {
                    this.patchStaged(item.key, { status: 'uploading', progress: 0, error: null });

                    return this.service.upload(path, { file: item.file, category: item.category, description: item.description.trim() || null }).pipe(
                        tap({
                            next: (e) => {
                                if (e.type === 'progress') {
                                    this.patchStaged(item.key, { progress: e.percent });
                                } else {
                                    this.documents.update((docs) => [e.document, ...docs]);
                                    this.unstage(item);
                                }
                            },
                            error: (err: Error) => {
                                const trial = trialLimitMessage(err);

                                if (trial) {
                                    this.trialLimitError.set(trial);
                                }

                                this.patchStaged(item.key, { status: 'failed', error: trial ? 'Yüklenemedi.' : err.message });
                            }
                        }),
                        // Bir dosyanın hatası sıradakileri durdurmaz.
                        catchError(() => EMPTY)
                    );
                }),
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.uploading.set(false))
            )
            .subscribe();
    }

    // ── Önizleme, indirme, silme ─────────────────────────────────────────

    open(doc: CardDocumentVm): void {
        this.selected.set(doc);
        this.previewOpen = true;

        if (doc.file.kind === 'Image' && !this.urls()[doc.id]) {
            this.loadUrl(this.cardPath(), doc.id);
        }
    }

    openPdf(doc: CardDocumentVm): void {
        // Açılır pencere engelleyicisine takılmamak için sekme tıklama anında açılır, içerik gelince yönlendirilir.
        const tab = window.open('', '_blank');

        this.actionError.set(null);
        this.service
            .content(this.cardPath(), doc.id, false)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ blob }) => {
                    const url = URL.createObjectURL(blob);

                    if (tab) {
                        tab.location.href = url;
                    } else {
                        triggerBlobDownload(blob, doc.file.fileName);
                    }

                    setTimeout(() => URL.revokeObjectURL(url), PDF_URL_REVOKE_MS);
                },
                error: (e: Error) => {
                    tab?.close();
                    this.actionError.set(e.message);
                }
            });
    }

    download(doc: CardDocumentVm): void {
        this.actionError.set(null);
        this.service
            .content(this.cardPath(), doc.id, true)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ blob, fileName }) => triggerBlobDownload(blob, fileName ?? doc.file.fileName),
                error: (e: Error) => this.actionError.set(e.message)
            });
    }

    remove(doc: CardDocumentVm): void {
        this.actionError.set(null);
        this.deletingId.set(doc.id);
        this.service
            .delete(this.cardPath(), doc.id)
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.deletingId.set(null))
            )
            .subscribe({
                next: () => {
                    this.documents.update((docs) => docs.filter((d) => d.id !== doc.id));
                    this.confirmDeleteId.set(null);

                    if (this.selected()?.id === doc.id) {
                        this.previewOpen = false;
                        this.selected.set(null);
                    }
                },
                error: (e: Error) => this.actionError.set(e.message)
            });
    }

    /** Süresi dolmuş imzalı URL: bir kez yenilenir, yine olmazsa simge kalır. */
    onImageError(doc: CardDocumentVm): void {
        if (this.refreshed.has(doc.id)) {
            return;
        }

        this.refreshed.add(doc.id);
        this.urls.update((u) => {
            const copy = { ...u };

            delete copy[doc.id];

            return copy;
        });
        this.loadUrl(this.cardPath(), doc.id);
    }

    private loadUrl(path: string, documentId: string): void {
        if (this.inflight.has(documentId)) {
            return;
        }

        this.inflight.add(documentId);
        this.service
            .accessUrl(path, documentId)
            .pipe(
                takeUntilDestroyed(this.destroyRef),
                finalize(() => this.inflight.delete(documentId))
            )
            .subscribe({
                next: (url) => this.urls.update((u) => ({ ...u, [documentId]: url })),
                // Küçük resim alınamazsa simge kalır; satır ve indirme çalışmaya devam eder.
                error: () => undefined
            });
    }

    private acceptsDrag(event: DragEvent): boolean {
        return this.canWrite() && !this.uploading() && Array.from(event.dataTransfer?.types ?? []).includes('Files');
    }

    private patchStaged(key: number, patch: Partial<StagedItem>): void {
        this.staged.update((items) => items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
    }
}
