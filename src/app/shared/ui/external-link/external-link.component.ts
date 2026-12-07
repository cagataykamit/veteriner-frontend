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
            gap: 0.4286rem;
            min-height: 3.1429rem;
            padding: 0 0.5715rem;
            border-radius: 0.5715rem;
            color: inherit;
            font-size: 0.9286rem;
            font-weight: 600;
            text-decoration: underline;
            text-underline-offset: 0.2143rem;
            white-space: nowrap;
        }

        .external-link:hover {
            text-decoration-thickness: 2px;
        }

        .external-link .pi {
            font-size: 0.8572rem;
        }

        @media (max-width: 1279.98px) {
            .is-collapsible {
                justify-content: center;
                min-width: 3.1429rem;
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
                font-size: 1.0715rem;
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
