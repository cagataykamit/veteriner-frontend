import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { LogoDisplay } from '@site-engine/logo-display';
import { PortalBrandHeader } from './portal-brand.component';

/** Başlıkta logo ve klinik adı (ONLINE_APPOINTMENT §16): kliniğin seçimi, seçim yoksa sitedeki oran kuralı. */
describe('PortalBrandHeader (logo ve klinik adı)', () => {
    let fixture: ComponentFixture<PortalBrandHeader>;
    let el: HTMLElement;

    const logo = () => el.querySelector<HTMLImageElement>('[data-testid=brand-clinic-logo]');
    const name = () => el.querySelector('[data-testid=brand-name]')?.textContent?.trim() ?? null;

    function create(logoUrl: string | null, logoDisplay: LogoDisplay | null = null): void {
        fixture = TestBed.createComponent(PortalBrandHeader);
        fixture.componentRef.setInput('clinicName', 'Patiland Veteriner Kliniği');
        fixture.componentRef.setInput('logoUrl', logoUrl);
        fixture.componentRef.setInput('logoDisplay', logoDisplay);
        el = fixture.nativeElement;
        fixture.detectChanges();
    }

    /** Tarayıcının logo yüklemesi: doğal boyut verilir, `load` olayı gelir. */
    function loadLogo(width: number, height: number): void {
        const image = logo()!;

        Object.defineProperty(image, 'naturalWidth', { value: width });
        Object.defineProperty(image, 'naturalHeight', { value: height });
        image.dispatchEvent(new Event('load'));
        fixture.detectChanges();
    }

    beforeEach(() => TestBed.configureTestingModule({ imports: [PortalBrandHeader], providers: [provideRouter([])] }));

    afterEach(() => fixture?.destroy());

    it('"Yalnız logo" seçiminde ad yazılmaz, logonun alt metni klinik adıdır; kare logoda da seçim geçer', () => {
        create('/logo.png', 'yalnizLogo');
        loadLogo(100, 100);

        expect(name()).toBeNull();
        expect(logo()!.alt).toBe('Patiland Veteriner Kliniği');
        expect(logo()!.classList).toContain('is-alone');
    });

    it('"Logo ve klinik adı" seçiminde geniş logoda da ad yazılır, logo süstür', () => {
        create('/logo.png', 'logoVeAd');
        loadLogo(494, 114);

        expect(name()).toBe('Patiland Veteriner Kliniği');
        expect(logo()!.alt).toBe('');
        expect(logo()!.classList).not.toContain('is-alone');
    });

    it('seçim yoksa logo yüklenene dek yalnız durur; geniş (yazılı) logo yalnız kalır', () => {
        create('/logo.png');

        expect(name()).toBeNull();

        loadLogo(494, 114);

        expect(name()).toBeNull();
    });

    it('seçim yoksa kare amblemin yanına ad yüklenince gelir', () => {
        create('/logo.png');
        loadLogo(120, 120);

        expect(name()).toBe('Patiland Veteriner Kliniği');
    });

    it('logo yoksa ya da yüklenemezse harf rozeti ve ad yazılır', () => {
        create(null, 'yalnizLogo');

        expect(el.querySelector('.portal-brand-badge')?.textContent).toBe('P');
        expect(name()).toBe('Patiland Veteriner Kliniği');

        fixture.destroy();
        create('/logo.png', 'yalnizLogo');
        logo()!.dispatchEvent(new Event('error'));
        fixture.detectChanges();

        expect(logo()).toBeNull();
        expect(el.querySelector('.portal-brand-badge')?.textContent).toBe('P');
        expect(name()).toBe('Patiland Veteriner Kliniği');
    });
});
