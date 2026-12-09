import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { supportWhatsAppUrl } from '@/app/core/support/vetinity-support.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppTrialLimitNoticeComponent } from './app-trial-limit-notice.component';

describe('AppTrialLimitNoticeComponent', () => {
    let claims: Set<string>;
    const paymentsComingSoon = signal(false);

    function create(message: string): HTMLElement {
        const fixture = TestBed.createComponent(AppTrialLimitNoticeComponent);

        fixture.componentRef.setInput('message', message);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    }

    beforeEach(() => {
        claims = new Set();
        paymentsComingSoon.set(false);
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c), activeClinicLabel: () => 'Merkez Klinik' } },
                { provide: TenantReadOnlyContextService, useValue: { paymentsComingSoon } }
            ]
        });
    });

    it('mesajı ve abonelik erişimi olan rolde "Aboneliğe geç" bağlantısını gösterir', () => {
        claims.add('Subscriptions.Read');
        const el = create('Deneme sürümünde dışa aktarma en fazla 1000 satır sınırı; abonelikle kalkar.');
        const link = el.querySelector<HTMLAnchorElement>('[data-testid="trial-limit-subscription-link"]');

        expect(el.textContent).toContain('1000 satır');
        expect(link?.textContent).toContain('Aboneliğe geç');
        expect(link?.getAttribute('href')).toBe('/panel/settings/subscription');
        expect(el.querySelector('[data-testid="trial-limit-coming-soon"]')).toBeNull();
    });

    it('abonelik erişimi olmayan rolde bağlantı yerine yöneticiye yönlendirir', () => {
        const el = create('Sınır aşıldı.');

        expect(el.querySelector('[data-testid="trial-limit-subscription-link"]')).toBeNull();
        expect(el.textContent).toContain('kurum yöneticinize');
    });

    it('ödeme kapalıyken (§7): "Aboneliğe geç" yerine "yakında" ve menüdeki WhatsApp destek adresine "Bize yazın"', () => {
        claims.add('Subscriptions.Read');
        paymentsComingSoon.set(true);
        const el = create('Sınır aşıldı.');
        const support = el.querySelector<HTMLAnchorElement>('[data-testid="trial-limit-support-link"]');

        expect(el.querySelector('[data-testid="trial-limit-subscription-link"]')).toBeNull();
        expect(el.querySelector('[data-testid="trial-limit-coming-soon"]')?.textContent).toContain('Ücretli abonelik yakında açılacak.');
        expect(support?.textContent).toContain('Bize yazın');
        expect(support?.getAttribute('href')).toBe(supportWhatsAppUrl('Merkez Klinik'));
        expect(support?.getAttribute('target')).toBe('_blank');
    });
});
