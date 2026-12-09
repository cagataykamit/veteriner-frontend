import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { supportWhatsAppUrl } from '@/app/core/support/vetinity-support.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppReadOnlyBannerComponent } from './app-read-only-banner.component';

describe('AppReadOnlyBannerComponent', () => {
    const create = async (url: string, paymentsComingSoon = false): Promise<ComponentFixture<AppReadOnlyBannerComponent>> => {
        TestBed.configureTestingModule({
            imports: [AppReadOnlyBannerComponent],
            providers: [
                provideRouter([{ path: '**', children: [] }]),
                { provide: AuthService, useValue: { activeClinicLabel: () => 'Merkez Klinik' } },
                {
                    provide: TenantReadOnlyContextService,
                    useValue: {
                        accessState: signal({ isReadOnly: true, message: null }),
                        showReadOnlyBannerSubscriptionActions: signal(true),
                        paymentsComingSoon: signal(paymentsComingSoon)
                    }
                }
            ]
        });
        await TestBed.inject(Router).navigateByUrl(url);
        const fixture = TestBed.createComponent(AppReadOnlyBannerComponent);

        fixture.detectChanges();

        return fixture;
    };

    const subscriptionLinks = (fixture: ComponentFixture<AppReadOnlyBannerComponent>) =>
        (fixture.nativeElement as HTMLElement).querySelectorAll('a[href="/panel/settings/subscription"]').length;

    const navigate = async (fixture: ComponentFixture<AppReadOnlyBannerComponent>, url: string) => {
        await TestBed.inject(Router).navigateByUrl(url);
        fixture.detectChanges();
    };

    it('abonelik sayfası dışında abonelik bağlantılarını gösterir', async () => {
        const fixture = await create('/panel/dashboard');
        const el = fixture.nativeElement as HTMLElement;

        expect(subscriptionLinks(fixture)).toBe(2);
        expect(el.textContent).toContain('Paketinizi yönetin');
        expect(el.querySelector('[data-testid="read-only-coming-soon"]')).toBeNull();
        expect(el.querySelector('[data-testid="read-only-support-link"]')).toBeNull();
    });

    it('abonelik sayfasında açılıp başka sayfaya geçince bağlantılar geri gelir', async () => {
        const fixture = await create('/panel/settings/subscription');

        expect(subscriptionLinks(fixture)).toBe(0);
        await navigate(fixture, '/panel/dashboard');
        expect(subscriptionLinks(fixture)).toBe(2);
    });

    it('abonelik sayfasına geçince bağlantılar gizlenir', async () => {
        const fixture = await create('/panel/dashboard');

        await navigate(fixture, '/panel/settings/subscription');
        expect(subscriptionLinks(fixture)).toBe(0);
    });

    it('ödeme kapalıyken (§7): "yakında" satırı; "Paketinizi yönetin" yerine menüdeki adresle WhatsApp destek', async () => {
        const fixture = await create('/panel/dashboard', true);
        const el = fixture.nativeElement as HTMLElement;
        const support = el.querySelector<HTMLAnchorElement>('[data-testid="read-only-support-link"]');

        expect(el.querySelector('[data-testid="read-only-coming-soon"]')?.textContent).toContain('Ücretli abonelik yakında açılacak');
        expect(el.textContent).not.toContain('Paketinizi yönetin');
        expect(subscriptionLinks(fixture)).toBe(1);
        expect(support?.getAttribute('href')).toBe(supportWhatsAppUrl('Merkez Klinik'));
        expect(support?.getAttribute('target')).toBe('_blank');
    });

    it('ödeme kapalıyken abonelik sayfasında "yakında" satırı yazılmaz (sayfadaki kart söyler)', async () => {
        const fixture = await create('/panel/settings/subscription', true);

        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="read-only-coming-soon"]')).toBeNull();
    });
});
