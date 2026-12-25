import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DialogModule } from 'primeng/dialog';
import { finalize } from 'rxjs';
import type { ConversationFile } from '@/app/entities/messaging/models/messaging.model';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { formatFileSize } from '@/app/shared/files/stored-file.utils';
import { triggerBlobDownload } from '@/app/shared/utils/file-download.utils';

/**
 * Mesajın eki: küçük resim (PDF'te simge), ad, boyut ve "Belgelere kaydet". Fotoğraf yerinde büyür, PDF iner. Dosya adresi açık değildir;
 * görüntü kısa ömürlü imzalı adresle gelir.
 */
@Component({
    selector: 'app-conversation-file-card',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DialogModule],
    template: `
        <div class="file" data-testid="conversation-file">
            <button type="button" class="file-open" [attr.aria-label]="(isImage() ? 'Fotoğrafı aç: ' : 'PDF indir: ') + file().fileName" (click)="open()">
                @if (url(); as src) {
                    <img [src]="src" alt="" loading="lazy" />
                } @else {
                    <i [class]="isImage() ? 'pi pi-image' : 'pi pi-file-pdf'" aria-hidden="true"></i>
                }
            </button>
            <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-semibold">{{ file().fileName }}</span>
                <span class="block text-xs text-muted-color">{{ isImage() ? 'Fotoğraf' : 'PDF' }} · {{ size() }}</span>
            </span>
            @if (canSave()) {
                @if (saved()) {
                    <span class="file-action text-success" role="status"><i class="pi pi-check !text-xs mr-1" aria-hidden="true"></i>Kaydedildi</span>
                } @else {
                    <button type="button" class="file-action text-primary hover:underline cursor-pointer" [disabled]="saving()" (click)="save()" data-testid="conversation-file-save">{{ saving() ? 'Kaydediliyor…' : 'Belgelere kaydet' }}</button>
                }
            }
        </div>
        @if (error(); as message) {
            <p class="m-0 mt-1 text-xs text-danger" role="alert">{{ message }}</p>
        }
        <p-dialog [(visible)]="previewOpen" [modal]="true" [dismissableMask]="true" [header]="file().fileName" [style]="{ width: 'min(60rem, 96vw)' }">
            @if (url(); as src) {
                <img [src]="src" [alt]="file().fileName" class="block max-w-full max-h-[75vh] mx-auto" />
            }
        </p-dialog>
    `,
    styles: `
        .file {
            display: flex;
            align-items: center;
            gap: 0.7143rem;
            max-width: 25rem;
            margin-top: 0.4286rem;
            padding: 0.4286rem 0.5714rem 0.4286rem 0.4286rem;
            border-radius: 0.5714rem;
            background: var(--p-content-hover-background);
        }

        .file-open {
            flex: none;
            display: grid;
            place-items: center;
            width: 3.1429rem;
            height: 3.1429rem;
            padding: 0;
            overflow: hidden;
            border: 1px solid var(--p-content-border-color);
            border-radius: 0.4286rem;
            background: var(--p-content-background);
            color: var(--p-text-muted-color);
            cursor: pointer;
        }

        .file-open img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        .file-action {
            flex: none;
            padding: 0.4286rem 0;
            border: 0;
            background: none;
            font-size: 0.8572rem;
            font-weight: 600;
        }
    `
})
export class ConversationFileCardComponent implements OnInit {
    readonly conversationId = input.required<string>();
    readonly file = input.required<ConversationFile>();
    /** Hastanın belgelerine ekleyebilir (yanıtlama izni, salt okunur değil). */
    readonly canSave = input(false);

    private readonly service = inject(MessagingService);
    private readonly destroyRef = inject(DestroyRef);

    readonly url = signal<string | null>(null);
    readonly saving = signal(false);
    readonly saved = signal(false);
    readonly error = signal<string | null>(null);
    readonly previewOpen = signal(false);

    readonly isImage = computed(() => this.file().contentType.startsWith('image/'));
    readonly size = computed(() => formatFileSize(this.file().sizeBytes));

    ngOnInit(): void {
        if (this.isImage()) {
            this.loadUrl(() => undefined);
        }
    }

    open(): void {
        this.error.set(null);

        if (this.isImage()) {
            // İmzalı adres kısa ömürlüdür; uzun açık kalan sayfada büyütürken yenilenir.
            this.loadUrl(() => this.previewOpen.set(true));

            return;
        }

        this.service
            .fileContent(this.conversationId(), this.file().id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({ next: ({ blob, fileName }) => triggerBlobDownload(blob, fileName ?? this.file().fileName), error: (e: Error) => this.error.set(e.message) });
    }

    save(): void {
        this.saving.set(true);
        this.error.set(null);
        this.service
            .saveFileToCard(this.conversationId(), this.file().id)
            .pipe(
                finalize(() => this.saving.set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({ next: () => this.saved.set(true), error: (e: Error) => this.error.set(e.message) });
    }

    private loadUrl(done: () => void): void {
        this.service
            .fileUrl(this.conversationId(), this.file().id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (url) => {
                    this.url.set(url);
                    done();
                },
                error: (e: Error) => this.error.set(e.message)
            });
    }
}
