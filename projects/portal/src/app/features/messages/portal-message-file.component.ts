import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { portalErrorMessage } from '@portal/app/core/errors/portal-errors';
import { formatPortalFileSize } from '@portal/app/features/results/portal-result-files.component';
import { savePortalFile } from '@portal/app/shared/data/portal-file';
import { PortalMessageFile, PortalMessagesApi } from './portal-messages.api';
import { PORTAL_MESSAGE_ERRORS } from './portal-messages.format';

/** Mesajdaki ek: fotoğraf baloncukta görünür, dokununca tam boy açılır; PDF ad ve boyutuyla durur. İçerik Bearer ile alınır, adres paylaşılmaz. */
@Component({
    selector: 'portal-message-file',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (url(); as src) {
            <a [href]="src" target="_blank" rel="noopener" [attr.aria-label]="file().fileName + ' tam boy aç'"><img [src]="src" [alt]="file().fileName" (load)="shown.emit()" /></a>
        } @else {
            <button type="button" [disabled]="busy()" (click)="open()" data-testid="message-file">
                <i class="fa-solid" [class]="isImage() ? 'fa-image' : 'fa-file-pdf'" aria-hidden="true"></i>
                <span class="name">{{ file().fileName }}</span>
                <span class="size">{{ size(file().sizeBytes) }}</span>
            </button>
        }
        @if (error(); as message) {
            <p class="portal-field-error" role="alert">{{ message }}</p>
        }
    `,
    styles: `
        :host {
            display: block;
            margin-top: 0.375rem;
        }

        img {
            display: block;
            max-width: 100%;
            max-height: 15rem;
            border-radius: 0.625rem;
        }

        button {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            max-width: 100%;
            min-height: var(--portal-touch);
            padding: 0 0.75rem;
            border: 1px solid var(--portal-border);
            border-radius: 0.625rem;
            background: var(--portal-surface);
            color: var(--portal-text);
            font: inherit;
            font-size: 0.875rem;
            cursor: pointer;
        }

        .name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .size {
            flex: none;
            color: var(--portal-text-muted);
        }
    `
})
export class PortalMessageFileComponent {
    readonly linkId = input.required<string>();
    readonly conversationId = input.required<string>();
    readonly file = input.required<PortalMessageFile>();
    /** Fotoğraf çizildi: baloncuk uzadı. */
    readonly shown = output<void>();

    private readonly api = inject(PortalMessagesApi);

    protected readonly size = formatPortalFileSize;
    /** Fotoğrafın nesne adresi; bileşen kapanınca bırakılır. */
    readonly url = signal<string | null>(null);
    readonly busy = signal(false);
    readonly error = signal<string | null>(null);

    constructor() {
        inject(DestroyRef).onDestroy(() => this.url() && URL.revokeObjectURL(this.url()!));
        effect(() => {
            if (this.isImage()) {
                untracked(() => this.fetch((blob) => this.url.set(URL.createObjectURL(blob))));
            }
        });
    }

    isImage(): boolean {
        return this.file().contentType.startsWith('image/');
    }

    /** Fotoğraf yüklenemediyse yeniden denenir; PDF cihaza indirilir. */
    open(): void {
        this.fetch((blob) => (this.isImage() ? this.url.set(URL.createObjectURL(blob)) : savePortalFile(blob, this.file().fileName)));
    }

    private fetch(done: (blob: Blob) => void): void {
        this.busy.set(true);
        this.error.set(null);
        this.api.file(this.linkId(), this.conversationId(), this.file().id).subscribe({
            next: (blob) => {
                this.busy.set(false);
                done(blob);
            },
            error: (err: unknown) => {
                this.busy.set(false);
                this.error.set(portalErrorMessage(err, PORTAL_MESSAGE_ERRORS));
            }
        });
    }
}
