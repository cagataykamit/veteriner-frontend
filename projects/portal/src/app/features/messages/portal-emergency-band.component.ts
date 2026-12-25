import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { telHref } from '@portal/app/shared/format/portal-labels';
import { PortalMessagingState } from './portal-messaging.state';

/** Yazılan her ekranda sabit duran uyarı: acil durumda mesaj değil telefon. Klinik telefonu yoksa yalnız cümle kalır. */
@Component({
    selector: 'portal-emergency-band',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p>Acil durumda yazmayın, arayın.</p>
        @if (phoneHref(); as href) {
            <a [href]="href" aria-label="Kliniği ara" data-testid="emergency-call"><i class="fa-solid fa-phone" aria-hidden="true"></i>Ara</a>
        }
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            min-height: var(--portal-touch);
            padding: 0.125rem 0.125rem 0.125rem 0.75rem;
            border: 1px solid var(--portal-danger-soft-border, #fecaca);
            border-radius: 0.625rem;
            background: var(--portal-danger-soft-bg, #fef2f2);
            color: var(--portal-danger-soft-text, #991b1b);
            font-size: 0.875rem;
            font-weight: 500;
        }

        p {
            margin: 0;
        }

        a {
            display: inline-flex;
            flex: none;
            align-items: center;
            gap: 0.375rem;
            min-height: calc(var(--portal-touch) - 0.25rem);
            padding: 0 0.875rem;
            border-radius: 0.5rem;
            background: #b42318;
            color: #fff;
            font-weight: 600;
            text-decoration: none;
        }
    `
})
export class PortalEmergencyBand {
    private readonly messaging = inject(PortalMessagingState);

    readonly phoneHref = computed(() => telHref(this.messaging.status()?.clinicPhone));
}
