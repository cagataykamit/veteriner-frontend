import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CardEntry } from '@/app/core/routing/panel-navigation';
import { PLAN_LOCK_HINT, TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { NavigationCardsComponent, type NavigationCardStatus } from './navigation-cards.component';

describe('NavigationCardsComponent', () => {
    const entries: CardEntry[] = [
        { label: 'Ödeme Raporu', icon: 'pi pi-wallet', route: '/panel/reports/payments', description: 'Tahsilatlar.' },
        { label: 'Randevu Raporu', icon: 'pi pi-calendar', route: '/panel/reports/appointments', description: 'Randevular.' }
    ];
    let locked: ReadonlySet<string> = new Set();

    function create(favoriteRoutes: ReadonlySet<string> | null, cardEntries: CardEntry[] = entries, statuses: ReadonlyMap<string, NavigationCardStatus> | null = null) {
        TestBed.configureTestingModule({
            providers: [provideRouter([]), { provide: TenantReadOnlyContextService, useValue: { planLockHint: (f?: string) => (f && locked.has(f) ? PLAN_LOCK_HINT : null) } }]
        });
        const fixture = TestBed.createComponent(NavigationCardsComponent);

        fixture.componentRef.setInput('entries', cardEntries);
        fixture.componentRef.setInput('favoriteRoutes', favoriteRoutes);
        fixture.componentRef.setInput('statuses', statuses);
        fixture.detectChanges();

        return fixture;
    }

    afterEach(() => {
        locked = new Set();
    });

    it('paket dışı kart kilit ve "Üst pakette" ile görünür, açılabilir kalır; paketteki kartta ipucu yok', () => {
        locked = new Set(['CashManagement']);
        const el: HTMLElement = create(null, [{ ...entries[0], planFeature: 'CashManagement' }, { ...entries[1], planFeature: 'Waitlist' }]).nativeElement;
        const [first, second] = Array.from(el.querySelectorAll('a.card'));

        expect(first.querySelector('[data-testid="plan-lock-hint"]')?.textContent?.trim()).toBe('Üst pakette');
        expect(first.getAttribute('href')).toBe('/panel/reports/payments');
        expect(second.querySelector('[data-testid="plan-lock-hint"]')).toBeNull();
    });

    it('durum etiketi ve bağ satırı kartın adresine göre görünür; paket dışı kartta durum yok', () => {
        locked = new Set(['Waitlist']);
        const statuses = new Map<string, NavigationCardStatus>([
            ['/panel/reports/payments', { label: 'Açık', severity: 'success', note: 'Sitenizdeki düğme buradan çalışıyor.' }],
            ['/panel/reports/appointments', { label: 'Kapalı', severity: 'secondary', note: 'Gizli kalmalı.' }]
        ]);
        const el: HTMLElement = create(null, [entries[0], { ...entries[1], planFeature: 'Waitlist' }], statuses).nativeElement;
        const [first, second] = Array.from(el.querySelectorAll('a.card'));

        expect(first.querySelector('[data-testid="card-status"]')?.textContent?.trim()).toBe('Açık');
        expect(first.querySelector('[data-testid="card-status-note"]')?.textContent?.trim()).toBe('Sitenizdeki düğme buradan çalışıyor.');
        expect(second.querySelector('[data-testid="card-status"]')).toBeNull();
        expect(second.querySelector('[data-testid="card-status-note"]')).toBeNull();
        expect(second.querySelector('[data-testid="plan-lock-hint"]')).not.toBeNull();
    });

    it('durumdaki bağlantı kartın altında yeni sekmede açılır, kart bağlantısının içinde değildir; paket dışı kartta yok', () => {
        locked = new Set(['Waitlist']);
        const link = { href: 'https://example.com/k/cagri-vet', label: 'Siteyi aç' };
        const statuses = new Map<string, NavigationCardStatus>([
            ['/panel/reports/payments', { label: 'Yayında', severity: 'success', link }],
            ['/panel/reports/appointments', { label: 'Yayında', severity: 'success', link }]
        ]);
        const el: HTMLElement = create(null, [entries[0], { ...entries[1], planFeature: 'Waitlist' }], statuses).nativeElement;
        const anchors = Array.from(el.querySelectorAll<HTMLAnchorElement>('[data-testid="card-status-link"] a'));

        expect(anchors).toHaveLength(1);
        expect(anchors[0].getAttribute('href')).toBe(link.href);
        expect(anchors[0].target).toBe('_blank');
        expect(anchors[0].parentElement?.closest('a')).toBeNull();
        expect(el.querySelectorAll('a.card')).toHaveLength(2);
    });

    it('favori girdisi yoksa yıldız düğmesi yok (Ayarlar, Tanımlar)', () => {
        const el: HTMLElement = create(null).nativeElement;

        expect(el.querySelectorAll('a.card').length).toBe(2);
        expect(el.querySelector('[data-testid="favorite-toggle"]')).toBeNull();
    });

    it('favori durumu düğmede görünür; tıklama kartın adresini yayar ve bağlantıyı açmaz', () => {
        const fixture = create(new Set(['/panel/reports/payments']));
        const emitted: string[] = [];

        fixture.componentInstance.favoriteToggle.subscribe((r) => emitted.push(r));
        const [first, second] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[data-testid="favorite-toggle"]'));

        expect(first.getAttribute('aria-pressed')).toBe('true');
        expect(first.getAttribute('aria-label')).toBe('Favorilerden çıkar: Ödeme Raporu');
        expect(second.getAttribute('aria-pressed')).toBe('false');
        expect(first.closest('a')).toBeNull();

        second.click();

        expect(emitted).toEqual(['/panel/reports/appointments']);
    });
});
