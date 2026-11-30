import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { PORTAL_SERVER_ERROR_MESSAGE } from '@portal/app/core/errors/portal-errors';
import { buttonByText } from '@portal/app/testing/portal-testing';
import { appointment, configurePortalPage, createSessionStub, LINK_MERKEZ, page, url } from '@portal/app/testing/portal-fixtures';
import { PortalAppointmentsComponent } from './portal-appointments.component';

describe('PortalAppointmentsComponent (randevularım)', () => {
    let fixture: ComponentFixture<PortalAppointmentsComponent>;
    let el: HTMLElement;
    let http: HttpTestingController;
    let router: Router;

    const listUrl = url(`links/${LINK_MERKEZ.linkId}/appointments`);

    async function settle(): Promise<void> {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    function expectList(scope: string, pageNo: number): TestRequest {
        const req = http.expectOne((r) => r.url === listUrl);

        expect(req.request.params.get('scope')).toBe(scope);
        expect(req.request.params.get('page')).toBe(String(pageNo));
        expect(req.request.params.get('pageSize')).toBe('20');

        return req;
    }

    async function create(scope?: string): Promise<void> {
        configurePortalPage(PortalAppointmentsComponent, createSessionStub());
        http = TestBed.inject(HttpTestingController);
        router = TestBed.inject(Router);
        vi.spyOn(router, 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(PortalAppointmentsComponent);
        el = fixture.nativeElement;

        if (scope) {
            fixture.componentRef.setInput('scope', scope);
        }

        await settle();
    }

    afterEach(() => {
        http.verify();
        fixture.destroy();
    });

    it('varsayılan sekme "Yaklaşan"; yüklenirken iskelet, sonra tarih/saat, hayvan, tür ve durum rozetleri', async () => {
        await create();
        expect(el.querySelector('portal-skeleton')).not.toBeNull();
        expect(el.querySelector('[role=tab][aria-selected=true]')?.textContent).toContain('Yaklaşan');

        expectList('upcoming', 1).flush(page([appointment(), appointment({ appointmentId: 'ap-2', status: 'Cancelled', appointmentType: 'Other' }), appointment({ appointmentId: 'ap-3', status: 'NoShow', appointmentType: 'Checkup' })]));
        await settle();

        const rows = el.querySelectorAll('[data-testid=appointment-list] li');

        expect(rows.length).toBe(3);
        expect(rows[0].textContent).toContain('Pazartesi, 19.10.2026 · 08:48');
        expect(rows[0].textContent).toContain('Pamuk · Aşı · 30 dk');
        expect(rows[0].textContent).toContain('Planlandı');
        expect(rows[1].textContent).toContain('İptal edildi');
        expect(rows[2].textContent).toContain('Gelinmedi');
        // Tek klinik: klinik adı satırlarda yazılmaz.
        expect(el.textContent).not.toContain('Merkez');
    });

    it('geçmiş sekmesi scope=past ister; sekme değişimi adres çubuğuna yazılır', async () => {
        await create('past');
        expectList('past', 1).flush(page([]));
        await settle();

        expect(el.querySelector('[role=tab][aria-selected=true]')?.textContent).toContain('Geçmiş');
        expect(el.textContent).toContain('Son 12 ayda geçmiş randevunuz yok.');

        buttonByText(el, 'Yaklaşan')!.click();
        expect(router.navigate).toHaveBeenCalledWith([], { queryParams: { scope: null }, replaceUrl: true });

        fixture.componentRef.setInput('scope', undefined);
        await settle();
        expectList('upcoming', 1).flush(page([]));
        await settle();

        expect(el.textContent).toContain('Yaklaşan randevunuz yok.');
    });

    it('geçmişte "Daha eskileri göster" 12 ay sınırını kaldırır (includeOlder=true); yaklaşanda düğme yok', async () => {
        await create('past');
        const first = expectList('past', 1);

        expect(first.request.params.has('includeOlder')).toBe(false);
        first.flush(page([appointment({ appointmentId: 'p-1' })]));
        await settle();

        buttonByText(el, 'Daha eskileri göster (12 aydan önceki)')!.click();
        await settle();
        const older = expectList('past', 1);

        expect(older.request.params.get('includeOlder')).toBe('true');
        older.flush(page([appointment({ appointmentId: 'p-1' }), appointment({ appointmentId: 'p-old' })]));
        await settle();

        expect(el.querySelectorAll('[data-testid=appointment-list] li').length).toBe(2);
        expect(el.querySelector('[data-testid=appointments-show-older]')).toBeNull();
    });

    it('sayfalama: "Daha fazla göster" sonraki sayfayı ekler, son sayfada düğme kalkar', async () => {
        await create();
        const first = Array.from({ length: 20 }, (_, i) => appointment({ appointmentId: `a-${i}` }));

        expectList('upcoming', 1).flush(page(first, 1, 2, 21));
        await settle();

        expect(el.textContent).toContain('21 randevudan 20 tanesi gösteriliyor');
        buttonByText(el, 'Daha fazla göster')!.click();
        await settle();
        expectList('upcoming', 2).flush(page([appointment({ appointmentId: 'a-20' })], 2, 2, 21));
        await settle();

        expect(el.querySelectorAll('[data-testid=appointment-list] li').length).toBe(21);
        expect(buttonByText(el, 'Daha fazla göster')).toBeUndefined();
    });

    it('farklı klinikteki (şube) randevuda klinik adı her satırda yazılır', async () => {
        await create();
        expectList('upcoming', 1).flush(page([appointment(), appointment({ appointmentId: 'x', clinicId: 'clinic-9', clinicName: 'Şube' })]));
        await settle();

        const rows = el.querySelectorAll('[data-testid=appointment-list] li');

        expect(rows[0].textContent).toContain('Merkez');
        expect(rows[1].textContent).toContain('Şube');
    });

    it('takvime eklenebilen randevuda Google bağlantısı ve .ics düğmesi; .ics oturumla iner (TIER-020)', async () => {
        const google = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=Merkez%20randevusu';
        const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:randevu');
        const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
        const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        await create();
        expectList('upcoming', 1).flush(page([appointment({ googleCalendarUrl: google }), appointment({ appointmentId: 'ap-2', status: 'Cancelled', googleCalendarUrl: null })]));
        await settle();

        const rows = el.querySelectorAll('[data-testid=appointment-list] li');

        // Kartta tek küçük "Takvime ekle" düğmesi; seçenekler açılınca görünür (PO-02).
        expect(rows[0].querySelector('[data-testid=calendar-google]')).toBeNull();
        rows[0].querySelector<HTMLButtonElement>('[data-testid=calendar-toggle]')!.click();
        await settle();
        const link = rows[0].querySelector<HTMLAnchorElement>('[data-testid=calendar-google]');

        expect(link?.getAttribute('href')).toBe(google);
        expect(link?.getAttribute('target')).toBe('_blank');
        expect(link?.getAttribute('rel')).toContain('noopener');
        expect(rows[1].querySelector('[data-testid=add-to-calendar]')).toBeNull();

        rows[0].querySelector<HTMLButtonElement>('[data-testid=calendar-ics]')!.click();
        await settle();
        const ics = http.expectOne(url(`links/${LINK_MERKEZ.linkId}/appointments/${appointment().appointmentId}/calendar.ics`));

        expect(ics.request.method).toBe('GET');
        expect(ics.request.responseType).toBe('blob');
        ics.flush(new Blob(['BEGIN:VCALENDAR'], { type: 'text/calendar' }));
        await settle();

        expect(createUrl).toHaveBeenCalled();
        expect(anchorClick).toHaveBeenCalled();
        expect(revokeUrl).toHaveBeenCalledWith('blob:randevu');

        rows[0].querySelector<HTMLButtonElement>('[data-testid=calendar-ics]')!.click();
        await settle();
        http.expectOne((r) => r.url.endsWith('/calendar.ics')).flush(new Blob(), { status: 404, statusText: 'Not Found' });
        await settle();

        expect(rows[0].querySelector('[role=alert]')?.textContent).toContain('Takvim dosyası alınamadı');
        vi.restoreAllMocks();
    });

    it('yaklaşan planlı randevuda "Gelemeyeceğim: kliniği ara" telefona gider; iptal edilende ve geçmişte yok (PO-02)', async () => {
        await create();
        expectList('upcoming', 1).flush(page([appointment(), appointment({ appointmentId: 'ap-2', status: 'Cancelled' })]));
        await settle();

        const rows = el.querySelectorAll('[data-testid=appointment-list] li');

        expect(rows[0].querySelector('[data-testid=appointment-call-clinic]')?.getAttribute('href')).toBe('tel:03125550000');
        expect(rows[1].querySelector('[data-testid=appointment-call-clinic]')).toBeNull();
    });

    it('hata durumunda mesaj ve "Tekrar dene"', async () => {
        await create();
        expectList('upcoming', 1).flush(null, { status: 500, statusText: 'Error' });
        await settle();

        expect(el.querySelector('[role=alert]')?.textContent).toContain(PORTAL_SERVER_ERROR_MESSAGE);
        buttonByText(el, 'Tekrar dene')!.click();
        await settle();
        expectList('upcoming', 1).flush(page([appointment()]));
        await settle();

        expect(el.querySelectorAll('[data-testid=appointment-list] li').length).toBe(1);
    });
});
