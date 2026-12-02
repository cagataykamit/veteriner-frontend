import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, type TestRequest } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { MENU_GROUPS, visibleGroups } from '@/app/core/routing/panel-navigation';
import { ClinicAddressGrantDialogComponent } from '@/app/features/clinic-addresses/components/clinic-address-grant-dialog.component';
import type { ClinicAddressListItemDto, ClinicAddressPage } from '@/app/features/clinic-addresses/models/clinic-address.model';
import { ClinicAddressesPageComponent } from '@/app/features/clinic-addresses/pages/clinic-addresses-page.component';

const LIST_URL = '/api/v1/admin/clinic-sites';
const GRANT_URL = '/api/v1/admin/clinic-sites/cagri-vet/address-change-grants';

function row(overrides: Partial<ClinicAddressListItemDto> = {}): ClinicAddressListItemDto {
    return {
        siteId: 's1',
        tenantId: 't1',
        tenantName: 'Çağrı Hayvan Sağlığı',
        clinicId: 'c1',
        clinicName: 'Çağrı Veteriner',
        slug: 'cagri-vet',
        previousSlugs: ['cagri-veteriner', 'cagri'],
        addressChangesUsed: 3,
        addressChangesTotal: 3,
        addressChangesGranted: 0,
        addressChangesRemaining: 0,
        isPublished: true,
        isTemporarilyClosed: false,
        owner: { name: 'Ayşe Yılmaz', email: 'ayse@example.com' },
        lastAddressChangeAtUtc: '2026-11-20T09:00:00Z',
        updatedAtUtc: '2026-11-20T09:00:00Z',
        ...overrides
    };
}

function page(items: ClinicAddressListItemDto[], totalItems = items.length): ClinicAddressPage {
    return { items, page: 1, pageSize: 50, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / 50)) };
}

describe('ClinicAddressesPageComponent', () => {
    let fixture: ComponentFixture<ClinicAddressesPageComponent>;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [ClinicAddressesPageComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: '' }]
        });
        fixture = TestBed.createComponent(ClinicAddressesPageComponent);
        http = TestBed.inject(HttpTestingController);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const text = (): string => el().textContent ?? '';
    const expectList = (): TestRequest => http.expectOne((r) => r.url === LIST_URL && r.method === 'GET');

    async function render(): Promise<void> {
        await fixture.whenStable();
        fixture.detectChanges();
    }

    async function loadWith(items: ClinicAddressListItemDto[], totalItems?: number): Promise<TestRequest> {
        const request = expectList();

        request.flush(page(items, totalItems));
        await render();

        return request;
    }

    it('açılışta tüm siteleri ister; arama boşken gönderilmez', async () => {
        const request = await loadWith([row()]);

        expect(request.request.params.get('state')).toBe('All');
        expect(request.request.params.get('page')).toBe('1');
        expect(request.request.params.get('pageSize')).toBe('50');
        expect(request.request.params.has('search')).toBe(false);
    });

    it('satırda kurum, klinik, adres bağlantısı, eski adresler, hak, sahip ve son değişiklik görünür', async () => {
        await loadWith([row()]);

        const tableRow = el().querySelector<HTMLElement>('[data-testid="ca-row"]')!;
        const rowText = tableRow.textContent ?? '';

        expect(rowText).toContain('Çağrı Hayvan Sağlığı');
        expect(rowText).toContain('Çağrı Veteriner');
        expect(tableRow.querySelector<HTMLAnchorElement>('[data-testid="ca-link"]')!.href).toBe('https://vetinity.com/k/cagri-vet');
        expect(tableRow.querySelector('[data-testid="ca-previous"]')!.textContent).toContain('2 eski adres');
        expect(tableRow.querySelector('[data-testid="ca-rights"]')!.textContent!.trim()).toBe('3 / 3');
        expect(rowText).toContain('Ayşe Yılmaz');
        expect(rowText).toContain('ayse@example.com');
        expect(rowText).toContain('20.11.2026');
        expect(text()).toContain('1 klinik');
    });

    it('hakkı biten satır vurgulanır; hakkı olan ve taslak vurgulanmaz', async () => {
        await loadWith([
            row(),
            row({ siteId: 's2', slug: 'bol-hak', addressChangesUsed: 1, addressChangesRemaining: 2, previousSlugs: ['eski'] }),
            row({ siteId: 's3', slug: 'taslak', isPublished: false, addressChangesUsed: 0, addressChangesRemaining: 3, previousSlugs: [], lastAddressChangeAtUtc: null })
        ]);

        const rows = Array.from(el().querySelectorAll<HTMLElement>('[data-testid="ca-row"]'));

        expect(rows.map((r) => r.dataset['exhausted'])).toEqual(['true', 'false', 'false']);
        expect(rows[0].textContent).toContain('Hakkı bitti');
        expect(rows[1].textContent).not.toContain('Hakkı bitti');
        expect(rows[2].textContent).toContain('Taslak');
        expect(rows[2].textContent).toContain('Değişmedi');
        expect(rows[2].querySelector('[data-testid="ca-previous"]')).toBeNull();
    });

    it('ek hak sütunu verilen hakkı gösterir; sahibi olmayan kurum belirtilir', async () => {
        await loadWith([row({ addressChangesGranted: 2, addressChangesTotal: 5, addressChangesRemaining: 2, owner: null })]);

        const tableRow = el().querySelector<HTMLElement>('[data-testid="ca-row"]')!;

        expect(tableRow.querySelector('[data-testid="ca-granted"]')!.textContent!.trim()).toBe('+2');
        expect(tableRow.querySelector('[data-testid="ca-rights"]')!.textContent!.trim()).toBe('3 / 5');
        expect(tableRow.textContent).toContain('Kayıtlı üye yok');
    });

    it('arama ve durum filtresi sunucuya gider, birinci sayfaya döner', async () => {
        await loadWith([row()]);
        const component = fixture.componentInstance;

        component.searchInput.set('  ayse@example.com ');
        component.applySearch();
        const searched = expectList();

        expect(searched.request.params.get('search')).toBe('ayse@example.com');
        searched.flush(page([row()]));

        component.setState('Exhausted');
        const filtered = expectList();

        expect(filtered.request.params.get('state')).toBe('Exhausted');
        expect(filtered.request.params.get('search')).toBe('ayse@example.com');
        expect(filtered.request.params.get('page')).toBe('1');
        filtered.flush(page([]));
        await render();

        expect(text()).toContain('Aramaya uyan klinik sitesi yok.');
    });

    it('filtre boş dönerse filtreye uygun boş mesajı gösterir', async () => {
        await loadWith([row()]);
        fixture.componentInstance.setState('Exhausted');
        expectList().flush(page([]));
        await render();

        expect(text()).toContain('Hakkı biten klinik yok.');
    });

    it('yükleme hatası anlaşılır gösterilir ve yeniden denenebilir', async () => {
        expectList().flush({ code: 'Auth.PermissionDenied' }, { status: 403, statusText: 'Forbidden' });
        await render();

        expect(text()).toContain('yalnız Vetinity platform yöneticisi');
        fixture.componentInstance.load();
        await loadWith([row()]);
        expect(el().querySelectorAll('[data-testid="ca-row"]').length).toBe(1);
    });

    it('çok sayfalı listede sayfa değişimi sunucudan ister', async () => {
        await loadWith([row()], 120);
        fixture.componentInstance.onPage({ page: 2, first: 100, rows: 50 });

        const request = expectList();

        expect(request.request.params.get('page')).toBe('3');
        request.flush(page([row()], 120));
    });

    it('ek hak: satırın güncel adresine sayı ve nedenle gönderir, başarıda listeyi yeniler', async () => {
        await loadWith([row()]);
        const component = fixture.componentInstance;

        el().querySelector<HTMLButtonElement>('[data-testid="ca-row"] [data-testid="ca-grant"]')!.click();
        await render();
        expect(component.grantOpen()).toBe(true);
        expect(component.grantRow()?.slug).toBe('cagri-vet');

        component.grant({ additionalChanges: 2, reason: 'Marka adı değişti' });
        const request = http.expectOne(GRANT_URL);

        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({ additionalChanges: 2, reason: 'Marka adı değişti' });
        request.flush({ slug: 'cagri-vet', addressChangesRemaining: 2 });
        await render();

        expect(component.grantOpen()).toBe(false);
        expect(component.granting()).toBe(false);
        expectList().flush(page([row({ addressChangesGranted: 2, addressChangesTotal: 5, addressChangesRemaining: 2 })]));
        await render();
        expect(el().querySelector('[data-testid="ca-row"]')!.getAttribute('data-exhausted')).toBe('false');
    });

    it.each([
        ['ClinicSites.NotFound', 404, 'bulunamadı'],
        ['Auth.PermissionDenied', 403, 'yetkiniz yok']
    ])('ek hak hatası %s pencerede gösterilir, pencere açık kalır', async (code, status, message) => {
        await loadWith([row()]);
        const component = fixture.componentInstance;

        component.openGrant(row());
        component.grant({ additionalChanges: 1, reason: 'Destek' });
        http.expectOne(GRANT_URL).flush({ code }, { status, statusText: 'Hata' });
        await render();

        expect(component.grantOpen()).toBe(true);
        expect(component.grantError()).toContain(message);
        expect(component.granting()).toBe(false);
    });

    it('menüde yalnız platform yöneticisine görünür', () => {
        expectList().flush(page([]));
        const labels = (hasClaim: (claim: string) => boolean): string[] => visibleGroups(MENU_GROUPS, hasClaim).flatMap((group) => group.entries.map((entry) => entry.label));

        expect(labels(() => true)).toContain('Klinik adresleri');
        expect(labels((claim) => claim !== 'platform_admin')).not.toContain('Klinik adresleri');
    });
});

describe('ClinicAddressGrantDialogComponent', () => {
    let fixture: ComponentFixture<ClinicAddressGrantDialogComponent>;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [ClinicAddressGrantDialogComponent] });
        fixture = TestBed.createComponent(ClinicAddressGrantDialogComponent);
        fixture.componentRef.setInput('row', row());
        fixture.detectChanges();
    });

    it('neden yazılmadan gönderilemez; boşluk neden sayılmaz', () => {
        const dialog = fixture.componentInstance;
        const emitted = vi.fn();

        dialog.submitted.subscribe(emitted);

        dialog.visible.set(true);
        fixture.detectChanges();
        expect(dialog.canSubmit()).toBe(false);

        dialog.reason.set('   ');
        dialog.submit();
        expect(emitted).not.toHaveBeenCalled();

        dialog.reason.set('  Marka adı değişti ');
        dialog.count.set(3);
        dialog.submit();
        expect(emitted).toHaveBeenCalledWith({ additionalChanges: 3, reason: 'Marka adı değişti' });
    });

    it('her açılışta 1 hak ve boş nedenle başlar; sonuç önizlenir', async () => {
        const dialog = fixture.componentInstance;

        dialog.visible.set(true);
        fixture.detectChanges();
        dialog.count.set(3);
        dialog.reason.set('önceki');
        dialog.visible.set(false);
        fixture.detectChanges();
        dialog.visible.set(true);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(dialog.count()).toBe(1);
        expect(dialog.reason()).toBe('');
        expect(document.body.querySelector('[data-testid="ca-grant-after"]')?.textContent).toContain('toplam 4 hak, kalan 1');
    });
});
