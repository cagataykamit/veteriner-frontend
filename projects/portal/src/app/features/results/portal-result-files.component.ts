import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { portalErrorMessage } from '@portal/app/core/errors/portal-errors';
import { savePortalFile } from '@portal/app/shared/data/portal-file';
import { PortalResultFile, PortalResultRouteKind, PortalResultsApi } from './portal-results.api';

/** Dosya boyutu: "820 KB", "2,4 MB". */
export function formatPortalFileSize(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }

    return `${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))} MB`;
}

/**
 * Paylaşılmış sonucun dosyaları (PORTAL-012): içerik Bearer ile blob olarak alınır, adres paylaşılmaz. Görüntüler sayfada önizlenir
 * (dokununca tam boy açılır); PDF ve görüntü "Aç" ile yeni sekmede, "İndir" ile cihaza kaydedilir. Nesne adresleri sayfadan çıkınca bırakılır.
 */
@Component({
    selector: 'portal-result-files',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    styles: `
        .result-file-preview {
            display: block;
            width: 100%;
            max-height: 22rem;
            object-fit: contain;
            border-radius: 0.625rem;
            background: #0f172a;
        }
        .result-file-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 0.25rem 1rem;
        }
    `,
    template: `
        <section class="portal-stack portal-section" aria-labelledby="result-files-title" data-testid="result-files">
            <h2 id="result-files-title" class="portal-subtitle">Dosyalar</h2>
            @if (files().length) {
                <ul class="portal-list">
                    @for (file of files(); track file.fileId) {
                        <li class="portal-row" data-testid="result-file">
                            @if (previews()[file.fileId]; as src) {
                                <a [href]="src" target="_blank" rel="noopener" [attr.aria-label]="file.fileName + ' tam boy aç'">
                                    <img class="result-file-preview" [src]="src" [alt]="title() + ': ' + file.fileName" />
                                </a>
                            }
                            <div class="portal-row-head">
                                <p class="portal-row-title">
                                    <i [class]="isImage(file) ? 'fa-solid fa-image' : 'fa-solid fa-file-pdf'" aria-hidden="true"></i>
                                    {{ file.fileName }}
                                </p>
                                <span class="portal-muted">{{ size(file.sizeBytes) }}</span>
                            </div>
                            <div class="result-file-actions">
                                <button type="button" class="portal-link-button" [disabled]="busy() === file.fileId" (click)="open(file)" data-testid="result-file-open">
                                    <i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> Aç
                                </button>
                                <button type="button" class="portal-link-button" [disabled]="busy() === file.fileId" (click)="download(file)" data-testid="result-file-download">
                                    <i class="fa-solid fa-download" aria-hidden="true"></i> İndir
                                </button>
                            </div>
                        </li>
                    }
                </ul>
                @if (error(); as message) {
                    <p class="portal-field-error" role="alert">{{ message }}</p>
                }
            } @else {
                <p class="portal-muted">Bu sonuçla paylaşılan dosya yok.</p>
            }
        </section>
    `
})
export class PortalResultFiles {
    private readonly session = inject(PortalSessionService);
    private readonly api = inject(PortalResultsApi);

    readonly petId = input.required<string>();
    readonly kind = input.required<PortalResultRouteKind>();
    readonly resultId = input.required<string>();
    readonly files = input.required<readonly PortalResultFile[]>();
    /** Görüntü alternatif metninin başı (ör. "Röntgen"). */
    readonly title = input('Sonuç');

    /** Görüntü dosyalarının nesne adresi (önizleme ve "Aç"). */
    readonly previews = signal<Readonly<Record<string, string>>>({});
    readonly busy = signal<string | null>(null);
    readonly error = signal<string | null>(null);

    private readonly urls: string[] = [];

    constructor() {
        inject(DestroyRef).onDestroy(() => this.urls.forEach((u) => URL.revokeObjectURL(u)));
        effect(() => {
            const images = this.files().filter((f) => this.isImage(f));

            untracked(() => images.forEach((f) => this.fetch(f, (blob) => this.previews.update((p) => ({ ...p, [f.fileId]: this.keep(blob) })))));
        });
    }

    isImage(file: PortalResultFile): boolean {
        return file.contentType.startsWith('image/');
    }

    size(bytes: number): string {
        return formatPortalFileSize(bytes);
    }

    /** Görüntüde önizleme adresi kullanılır; PDF'de içerik alınıp yeni sekmede açılır, açılamazsa (engelleyici) indirilir. */
    open(file: PortalResultFile): void {
        const ready = this.previews()[file.fileId];

        if (ready) {
            window.open(ready, '_blank');

            return;
        }

        this.fetch(file, (blob) => {
            if (!window.open(this.keep(blob), '_blank')) {
                savePortalFile(blob, file.fileName);
            }
        });
    }

    download(file: PortalResultFile): void {
        this.fetch(file, (blob) => savePortalFile(blob, file.fileName));
    }

    private fetch(file: PortalResultFile, done: (blob: Blob) => void): void {
        const link = this.session.activeLink();

        if (!link) {
            return;
        }

        this.busy.set(file.fileId);
        this.error.set(null);
        this.api.file(link.linkId, this.petId(), this.kind(), this.resultId(), file.fileId).subscribe({
            next: (blob) => {
                this.busy.set(null);
                done(blob);
            },
            error: (err: unknown) => {
                this.busy.set(null);
                this.error.set(portalErrorMessage(err));
            }
        });
    }

    private keep(blob: Blob): string {
        const url = URL.createObjectURL(blob);

        this.urls.push(url);

        return url;
    }
}
