import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { formatPortalFileSize } from '@portal/app/features/results/portal-result-files.component';
import type { PortalMessageDraft } from './portal-message-draft';

/** Gönderilmeyi bekleyen dosyalar ve dosya hatası. */
@Component({
    selector: 'portal-message-attachments',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (draft().files().length) {
            <ul aria-label="Eklenen dosyalar">
                @for (file of draft().files(); track $index) {
                    <li data-testid="message-attachment">
                        <i class="fa-solid fa-paperclip" aria-hidden="true"></i>
                        <span class="name">{{ file.name }}</span>
                        <span class="portal-field-hint">{{ size(file.size) }}</span>
                        <button type="button" [attr.aria-label]="file.name + ' dosyasını çıkar'" (click)="draft().removeFile($index)"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
                    </li>
                }
            </ul>
        }
        @if (draft().fileError(); as message) {
            <p class="portal-field-error" role="alert">{{ message }}</p>
        }
    `,
    styles: `
        ul {
            display: grid;
            gap: 0.375rem;
            margin: 0 0 0.5rem;
            padding: 0;
            list-style: none;
        }

        li {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            min-width: 0;
            padding-left: 0.75rem;
            border: 1px solid var(--portal-border);
            border-radius: 0.625rem;
            font-size: 0.875rem;
        }

        .name {
            flex: 1;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        button {
            flex: none;
            width: var(--portal-touch);
            height: var(--portal-touch);
            border: 0;
            background: none;
            color: var(--portal-text-muted);
            cursor: pointer;
        }
    `
})
export class PortalMessageAttachments {
    readonly draft = input.required<PortalMessageDraft>();

    protected readonly size = formatPortalFileSize;
}
