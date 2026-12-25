import { ChangeDetectionStrategy, Component, computed, ElementRef, input, model, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import type { MessageDraft } from '@/app/entities/messaging/models/messaging.model';
import { MESSAGE_FILES_MAX, MESSAGE_TEXT_MAX } from '@/app/entities/messaging/utils/messaging.utils';
import { formatFileSize, precheckStoredFile, STORED_FILE_ACCEPT } from '@/app/shared/files/stored-file.utils';

/** Boş taslak; `requestId` içerik değişmedikçe aynı kalır, böylece "yeniden dene" mesajı ikinci kez yazmaz. */
export function emptyMessageDraft(): MessageDraft {
    return { requestId: crypto.randomUUID(), text: '', files: [] };
}

let nextKey = 1;

/**
 * Hasta sahibine yazma kutusu: metin, ek dosyalar ve Gönder. Taslak dışarıda durur; konuşma değişince ya da gönderim başarısız olunca yazı
 * kaybolmaz. Gönderimi sayfa yapar (`send`), hata kutunun altında gösterilir. Ctrl+Enter gönderir.
 */
@Component({
    selector: 'app-message-composer',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule],
    template: `
        <div class="composer" data-testid="message-composer">
            <textarea
                #field
                rows="2"
                [id]="uid"
                [placeholder]="placeholder()"
                [attr.aria-label]="placeholder()"
                [maxlength]="textMax"
                [ngModel]="draft().text"
                (ngModelChange)="patch({ text: $event })"
                (keydown.control.enter)="submit()"
                (keydown.meta.enter)="submit()"
                data-testid="message-input"
            ></textarea>
            @if (draft().files.length > 0) {
                <ul class="list-none m-0 mb-2 p-0 flex flex-wrap gap-1.5" aria-label="Eklenen dosyalar">
                    @for (file of draft().files; track $index) {
                        <li class="inline-flex items-center gap-1.5 max-w-full rounded-border bg-surface-100 dark:bg-surface-800 pl-2 text-xs">
                            <i class="pi pi-paperclip !text-xs" aria-hidden="true"></i>
                            <span class="truncate">{{ file.name }}</span>
                            <span class="text-muted-color whitespace-nowrap">{{ size(file.size) }}</span>
                            <button type="button" class="composer-remove" [attr.aria-label]="file.name + ' dosyasını çıkar'" (click)="removeFile($index)"><i class="pi pi-times !text-[0.65rem]" aria-hidden="true"></i></button>
                        </li>
                    }
                </ul>
            }
            <div class="flex items-center gap-2">
                <input #picker type="file" class="hidden" multiple [accept]="accept" (change)="addFiles(picker)" data-testid="message-file-input" />
                <button pButton type="button" iconOnly [text]="true" severity="secondary" size="small" aria-label="Dosya ekle" title="Fotoğraf ya da PDF ekle" [disabled]="busy()" (click)="picker.click()">
                    <i class="p-button-icon pi pi-paperclip" aria-hidden="true"></i>
                </button>
                <span class="mr-auto min-w-0 truncate text-xs text-muted-color">{{ signature() }}</span>
                <ng-content />
                <button pButton type="button" [loading]="busy()" [disabled]="!canSend()" (click)="submit()" data-testid="message-send"><i class="p-button-icon pi pi-send" aria-hidden="true"></i>Gönder</button>
            </div>
        </div>
        @if (fileError() ?? error(); as message) {
            <p class="m-0 mt-1.5 text-sm text-danger" role="alert" data-testid="message-error">{{ message }}</p>
        }
    `,
    styles: `
        .composer {
            padding: 0.5714rem 0.5714rem 0.5714rem 0.8572rem;
            border: 1px solid var(--p-content-border-color);
            border-radius: 0.7143rem;
            background: var(--p-content-background);
        }

        .composer:focus-within {
            border-color: var(--p-primary-color);
        }

        textarea {
            display: block;
            width: 100%;
            padding: 0;
            border: 0;
            outline: 0;
            resize: none;
            background: none;
            color: inherit;
            font: inherit;
            line-height: 1.5;
            /* Yazı uzadıkça kutu büyür; konuşma görünür kalsın diye sınırlı. */
            field-sizing: content;
            min-height: 3lh;
            max-height: 9lh;
        }

        textarea::placeholder {
            color: var(--p-text-muted-color);
        }

        .composer-remove {
            display: inline-grid;
            place-items: center;
            width: 1.7143rem;
            height: 1.7143rem;
            border: 0;
            background: none;
            color: var(--p-text-muted-color);
            cursor: pointer;
        }

        @media (max-width: 639px) {
            textarea {
                min-height: 2lh;
                /* 16 px altı yazıda iOS odaklanınca sayfayı büyütür. */
                font-size: 16px;
            }

            .composer-remove {
                width: 2.5rem;
                height: 2.5rem;
            }
        }
    `
})
export class MessageComposerComponent {
    readonly draft = model.required<MessageDraft>();
    readonly placeholder = input.required<string>();
    /** "Elif Kaya olarak yanıtlıyorsunuz". */
    readonly signature = input('');
    readonly busy = input(false);
    readonly error = input<string | null>(null);
    readonly send = output<MessageDraft>();

    protected readonly uid = `message-composer-${nextKey++}`;
    protected readonly accept = STORED_FILE_ACCEPT;
    protected readonly textMax = MESSAGE_TEXT_MAX;
    protected readonly size = formatFileSize;
    private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');

    readonly fileError = signal<string | null>(null);
    readonly canSend = computed(() => !this.busy() && (!!this.draft().text.trim() || this.draft().files.length > 0));

    focus(): void {
        this.field().nativeElement.focus();
    }

    patch(change: Partial<Pick<MessageDraft, 'text' | 'files'>>): void {
        this.fileError.set(null);
        this.draft.update((d) => ({ ...d, ...change, requestId: crypto.randomUUID() }));
    }

    addFiles(picker: HTMLInputElement): void {
        const picked = [...(picker.files ?? [])];
        const accepted = picked.filter((f) => precheckStoredFile(f) === null);
        const room = MESSAGE_FILES_MAX - this.draft().files.length;

        picker.value = '';
        this.patch({ files: [...this.draft().files, ...accepted.slice(0, room)] });

        if (accepted.length > room) {
            this.fileError.set(`Bir mesaja en çok ${MESSAGE_FILES_MAX} dosya eklenebilir.`);
        } else if (accepted.length < picked.length) {
            const rejected = picked.find((f) => !accepted.includes(f))!;

            this.fileError.set(`${rejected.name}: ${precheckStoredFile(rejected)}`);
        }
    }

    removeFile(index: number): void {
        this.patch({ files: this.draft().files.filter((_, i) => i !== index) });
    }

    submit(): void {
        if (this.canSend()) {
            this.fileError.set(null);
            this.send.emit(this.draft());
        }
    }
}
