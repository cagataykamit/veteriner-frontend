import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Yeni sekmede açılan dış bağlantı: ad, ok simgesi ve ekran okuyucuya "(yeni sekmede açılır)". `collapsible` verilirse dar ekranda
 * (1280 px altı) yalnız simge görünür; ad erişilebilir adda kalır. Renk çevreden gelir (sihirbaz üst bandı, Ayarlar kartı).
 */
@Component({
    selector: 'app-external-link',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <a class="external-link" [class.is-collapsible]="collapsible()" [href]="href()" [title]="href()" target="_blank" rel="noopener">
            <span class="label">{{ label() }}</span>
            <i class="pi pi-external-link" aria-hidden="true"></i>
            <span class="sr-only"> (yeni sekmede açılır)</span>
        </a>
    `,
    styles: `
        :host {
            display: inline-flex;
        }

        .external-link {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            min-height: 44px;
            padding: 0 8px;
            border-radius: 8px;
            color: inherit;
            font-size: 13px;
            font-weight: 600;
            text-decoration: underline;
            text-underline-offset: 3px;
            white-space: nowrap;
        }

        .external-link:hover {
            text-decoration-thickness: 2px;
        }

        .external-link .pi {
            font-size: 12px;
        }

        @media (max-width: 1279.98px) {
            .is-collapsible {
                justify-content: center;
                min-width: 44px;
                padding: 0;
            }

            .is-collapsible .label {
                position: absolute;
                width: 1px;
                height: 1px;
                overflow: hidden;
                clip: rect(0 0 0 0);
                white-space: nowrap;
            }

            .is-collapsible .pi {
                font-size: 15px;
            }
        }
    `
})
export class ExternalLinkComponent {
    readonly href = input.required<string>();
    readonly label = input.required<string>();
    /** Dar ekranda yalnız simge (sihirbaz üst bandı). */
    readonly collapsible = input(false);
}
