import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { defaultStoredConfig, HOME_SECTION_LABELS } from '@site-engine';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import { AppointmentReasonsService, OnlineBookingService } from '@/app/entities/online-booking/services/online-booking.service';
import { VetFinderService } from '@/app/entities/vet-finder/services/vet-finder.service';
import { SiteBuilderPageComponent } from '@/app/features/clinic-site/builder/site-builder-page.component';
import { SiteBuilderStore } from '@/app/features/clinic-site/builder/site-builder.store';
import type { ClinicSiteDetailDto, ClinicSiteStateDto } from '@/app/features/clinic-site/models/clinic-site.model';
import { ClinicSiteService } from '@/app/features/clinic-site/services/clinic-site.service';
import { environment } from '@/environments/environment';

const PUBLISHED: ClinicSiteStateDto = {
    siteId: 's1',
    clinicId: 'c1',
    slug: 'cagri-vet',
    publicPath: '/k/cagri-vet',
    isTemporarilyClosed: false,
    publishedVersionNumber: 2,
    publishedAtUtc: '2026-11-07T10:00:00Z',
    hasUnpublishedChanges: true,
    draftUpdatedAtUtc: '2026-11-07T10:00:00Z',
    rowVersion: 'r1'
};

const DETAIL: ClinicSiteDetailDto = { exists: true, suggestedSlug: null, site: PUBLISHED, draft: defaultStoredConfig(), isClosedBySubscription: false, missingForPublish: [], missingImageIds: [], images: [] };

const bookingSettings = (on: boolean) => ({ clinicId: 'c1', isEnabled: on, minLeadMinutes: 120, maxAdvanceDays: 30, showNextAvailableSlots: true, bookingCode: null, bookingUrl: on ? 'https://portal.example.com/randevu/kod' : null, bookingCodeGeneratedAtUtc: null });

async function open(options:{ detail?: ClinicSiteDetailDto; canUpdate?: boolean; readOnly?: boolean; clinics?: number; bookingOn?: boolean } = {}): Promise<ComponentFixture<SiteBuilderPageComponent>> {
    const list = Array.from({ length: options.clinics ?? 1 }, (_, i) => ({ id: `c${i + 1}`, name: `Klinik ${i + 1}`, city: '', isActive: true, phone: '', email: '' }));

    TestBed.configureTestingModule({
        imports: [SiteBuilderPageComponent],
        providers: [
            provideRouter([]),
            {
                provide: ClinicSiteService,
                useValue: { get: () => of(options.detail ?? DETAIL), saveDraft: () => of(PUBLISHED), versions: () => of([]), imageContent: () => of(new Blob()), checkAddress: () => of({ isAvailable: true }) }
            },
            {
                provide: ClinicsService,
                useValue: {
                    listClinics: () => of(list),
                    getClinicById: () => of({ id: 'c1', name: 'Çağrı', city: 'Ankara', district: '', isActive: true, phone: '03120000000', email: '', address: 'Adres', description: '' }),
                    getWorkingHours: () => of([])
                }
            },
            {
                provide: OnlineBookingService,
                useValue: {
                    getSettings: () => of(bookingSettings(options.bookingOn ?? false)),
                    saveSettings: (_clinicId: string, value: { isEnabled: boolean }) => of({ ...bookingSettings(value.isEnabled), ...value })
                }
            },
            { provide: AppointmentReasonsService, useValue: { list: () => of([]) } },
            { provide: VetFinderService, useValue: { get: () => of({ clinicId: 'c1', isListed: false, services: [], latitude: null, longitude: null, publicPath: '', missing: [], availableServices: [] }) } },
            { provide: AuthService, useValue: { hasOperationClaim: () => options.canUpdate ?? true, getClinicId: () => 'c1', getClinicName: () => 'Klinik 1' } },
            { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: signal(options.readOnly ?? false), ensurePanelTenantAccess: () => of(null) } }
        ]
    });

    const fixture = TestBed.createComponent(SiteBuilderPageComponent);

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
}

const text = (fixture: ComponentFixture<SiteBuilderPageComponent>): string => (fixture.nativeElement as HTMLElement).textContent ?? '';
const root = (fixture: ComponentFixture<SiteBuilderPageComponent>): HTMLElement => fixture.nativeElement as HTMLElement;

describe('SiteBuilderPageComponent', () => {
    it('panele dönüş bağlantısı ve yedi adım vardır', async () => {
        const fixture = await open();

        expect(root(fixture).querySelector('a.back')?.getAttribute('href')).toBe('/panel/settings');
        expect(root(fixture).querySelectorAll('.stepper button')).toHaveLength(7);
        expect(text(fixture)).toContain('Klinik bilgileri');
    });

    it('yayınlanmamış değişiklik şeridi taslağın kendiliğinden kaydedildiğini ve Yayınla gerektiğini söyler, yayın adımına götürür', async () => {
        const fixture = await open();
        const notice = () => [...root(fixture).querySelectorAll('.notice')].find((item) => item.textContent?.includes('taslağa kendiliğinden kaydedilir'));

        expect(notice()?.textContent).toContain("sitede görünmesi için Yayınla'ya basın");
        notice()?.querySelector('button')?.click();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(text(fixture)).toContain('Son kontrol ve yayınlama');
        expect(text(fixture)).toContain('vetinity.com/k/cagri-vet');
        expect(notice()?.querySelector('button')).toBeFalsy();
    });

    const footer = (fixture: ComponentFixture<SiteBuilderPageComponent>) => root(fixture).querySelector<HTMLElement>('footer.nav')!;
    const footerMain = (fixture: ComponentFixture<SiteBuilderPageComponent>) => [...footer(fixture).querySelectorAll<HTMLButtonElement>('button.main')].at(-1)!;
    const toLast = async (fixture: ComponentFixture<SiteBuilderPageComponent>) => {
        (fixture.componentInstance as unknown as { step: { set(value: number): void } }).step.set(6);
        await fixture.whenStable();
        fixture.detectChanges();
    };

    it('son adımda alttaki birincil düğme Yayınla olur ve adımdaki onayı açar; diğer adımlarda Devam et kalır', async () => {
        const fixture = await open();

        expect(footerMain(fixture).textContent?.trim()).toBe('Devam et');

        await toLast(fixture);
        expect(footer(fixture).textContent).not.toContain('Devam et');
        expect(footerMain(fixture).textContent?.trim()).toBe('Yayınla');
        expect(footerMain(fixture).disabled).toBe(false);

        footerMain(fixture).click();
        await fixture.whenStable();
        fixture.detectChanges();

        const dialog = root(fixture).querySelector<HTMLElement>('app-publish-step [aria-label="Yayınlama onayı"]');

        expect(dialog?.textContent).toContain('vetinity.com/k/cagri-vet');
        expect(document.activeElement).toBe(dialog?.querySelector('button'));
    });

    it('zorunlu eksik varsa alttaki Yayınla pasiftir ve kısa nedeni yanında yazar', async () => {
        const fixture = await open({ detail: { ...DETAIL, missingForPublish: ['phone'] } });

        await toLast(fixture);
        expect(footerMain(fixture).textContent?.trim()).toBe('Yayınla');
        expect(footerMain(fixture).disabled).toBe(true);
        expect(footer(fixture).querySelector('.why-not')?.textContent).toBe('Zorunlu bilgi eksik');
    });

    it('yayınlanacak değişiklik yoksa alttaki düğme pasif "Yayında" yazar', async () => {
        const fixture = await open({ detail: { ...DETAIL, site: { ...PUBLISHED, hasUnpublishedChanges: false } } });

        await toLast(fixture);
        expect(footerMain(fixture).textContent?.trim()).toBe('Yayında');
        expect(footerMain(fixture).disabled).toBe(true);
        expect(footerMain(fixture).querySelector('.pi-check')).not.toBeNull();
    });

    it('abonelik salt okunurken alanlar kapalıdır ve durum söylenir', async () => {
        const fixture = await open({ readOnly: true, detail: { ...DETAIL, isClosedBySubscription: true } });

        expect(text(fixture)).toContain('Abonelik salt okunur');
        expect(text(fixture)).toContain('site ziyaretçilere kapalı');
        expect(root(fixture).querySelector<HTMLFieldSetElement>('fieldset.steps')?.disabled).toBe(true);
    });

    it('güncelleme yetkisi yoksa yalnız görüntülenir', async () => {
        const fixture = await open({ canUpdate: false });

        expect(text(fixture)).toContain('Yalnız görüntüleme');
        expect(root(fixture).querySelector<HTMLFieldSetElement>('fieldset.steps')?.disabled).toBe(true);
    });

    async function goStep(fixture: ComponentFixture<SiteBuilderPageComponent>, index: number) {
        (fixture.componentInstance as unknown as { step: { set(value: number): void } }).step.set(index);
        await fixture.whenStable();
        fixture.detectChanges();
    }

    const stored = (fixture: ComponentFixture<SiteBuilderPageComponent>) => (fixture.componentInstance as unknown as { store: { stored(): ReturnType<typeof defaultStoredConfig> } }).store.stored();
    const concept = (fixture: ComponentFixture<SiteBuilderPageComponent>, index: number) => root(fixture).querySelectorAll<HTMLButtonElement>('.concept')[index];

    it('önce tasarım, sonra marka: öneri tasarım adımındadır, marka adımı seçilen tasarımın üzerinde ayar yapar', async () => {
        const fixture = await open();
        const stepper = [...root(fixture).querySelectorAll('.stepper button')].map((button) => button.textContent?.trim());

        expect(stepper.slice(0, 3)).toEqual(['1Klinik', '2Tasarım', '3Marka']);

        await goStep(fixture, 1);
        expect(text(fixture)).toContain('Tasarım seçimi');
        expect(text(fixture)).toContain('Bana uygun tasarım öner');
        expect(root(fixture).querySelectorAll('.concept').length).toBeGreaterThan(1);

        await goStep(fixture, 2);
        expect(text(fixture)).toContain('Marka kimliği');
        expect(text(fixture)).not.toContain('Bana uygun tasarım öner');
        expect(root(fixture).querySelector('.base')?.textContent).toContain('tasarımından geldi');
    });

    it('marka ayarı yokken konsept sormadan uygulanır', async () => {
        const fixture = await open();

        await goStep(fixture, 1);
        concept(fixture, 2).click();
        fixture.detectChanges();

        expect(root(fixture).querySelector('app-design-step .swap-ask')).toBeNull();
        expect(stored(fixture).design.conceptKey).toBe('friendly');
    });

    it('marka ayarı varken başka konsept önce sorulur; vazgeçilirse ayar kalır, devam edilirse metinler korunur', async () => {
        const base = defaultStoredConfig();
        const draft = { ...base, content: { ...base.content, clinic: { ...base.content.clinic, slogan: 'Bizim slogan' } }, design: { ...base.design, colors: { ...base.design.colors, primary: '#123456' } } };
        const fixture = await open({ detail: { ...DETAIL, draft } });

        await goStep(fixture, 1);
        concept(fixture, 2).click();
        fixture.detectChanges();

        const ask = root(fixture).querySelector<HTMLElement>('app-design-step .swap-ask')!;

        expect(ask.textContent).toContain('Renk ve yazı ayarlarınız bu tasarımınkilerle değişecek. Devam edilsin mi?');
        expect(stored(fixture).design.colors.primary).toBe('#123456');

        [...ask.querySelectorAll('button')].find((button) => button.textContent?.includes('Vazgeç'))!.click();
        fixture.detectChanges();
        expect(root(fixture).querySelector('app-design-step .swap-ask')).toBeNull();
        expect(stored(fixture).design.conceptKey).toBe(base.design.conceptKey);

        concept(fixture, 2).click();
        fixture.detectChanges();
        [...root(fixture).querySelectorAll<HTMLButtonElement>('app-design-step .swap-ask button')].find((button) => button.textContent?.includes('Evet, değiştir'))!.click();
        fixture.detectChanges();

        expect(stored(fixture).design.conceptKey).toBe('friendly');
        expect(stored(fixture).design.colors.primary).not.toBe('#123456');
        expect(stored(fixture).content.clinic.slogan).toBe('Bizim slogan');
    });

    const chip = (fixture: ComponentFixture<SiteBuilderPageComponent>, label: string) => [...root(fixture).querySelectorAll<HTMLButtonElement>('app-design-step .chip')].find((button) => button.textContent?.trim() === label)!;
    const pressedChip = (fixture: ComponentFixture<SiteBuilderPageComponent>) => root(fixture).querySelector('app-design-step .chip[aria-pressed="true"]')?.textContent?.trim();

    it('karakter seçimi tasarımı hemen uygular, gerekçe tek satırdır; ayrı öneri düğmesi yoktur, geri al döndürür', async () => {
        const fixture = await open();

        await goStep(fixture, 1);
        expect(pressedChip(fixture)).toBe('Sade ve net');
        expect([...root(fixture).querySelectorAll('app-design-step button')].some((button) => button.textContent?.includes('Öneri al'))).toBe(false);

        chip(fixture, 'Zarif ve özenli').click();
        fixture.detectChanges();

        expect(root(fixture).querySelector('app-design-step .swap-ask')).toBeNull();
        expect(stored(fixture).design.conceptKey).toBe('premium');
        expect(pressedChip(fixture)).toBe('Zarif ve özenli');
        expect(root(fixture).querySelector('app-design-step .why')?.textContent).toBe('Zarif: Gece zemini, pirinç rengi ince çizgiler, iri tırnaklı yazı.');

        root(fixture).querySelector<HTMLButtonElement>('button[aria-label="Geri al"]')!.click();
        fixture.detectChanges();
        expect(stored(fixture).design.conceptKey).toBe('modern');
        expect(pressedChip(fixture)).toBe('Sade ve net');
    });

    it('alttan konsept seçilince vurgulanan karakter konsepte uyar', async () => {
        const fixture = await open();

        await goStep(fixture, 1);
        concept(fixture, 3).click();
        fixture.detectChanges();

        expect(pressedChip(fixture)).toBe('Doğal ve sakin');
    });

    it('marka ayarı varken karakter önce sorulur; vazgeçilirse seçim eski hâlinde kalır', async () => {
        const base = defaultStoredConfig();
        const fixture = await open({ detail: { ...DETAIL, draft: { ...base, design: { ...base.design, colors: { ...base.design.colors, primary: '#123456' } } } } });

        await goStep(fixture, 1);
        chip(fixture, 'Sıcak ve samimi').click();
        fixture.detectChanges();

        const ask = root(fixture).querySelector<HTMLElement>('app-design-step .suggest .swap-ask')!;

        expect(ask.textContent).toContain('Renk ve yazı ayarlarınız bu tasarımınkilerle değişecek.');
        expect(stored(fixture).design.conceptKey).toBe('modern');

        [...ask.querySelectorAll('button')].find((button) => button.textContent?.includes('Vazgeç'))!.click();
        fixture.detectChanges();
        expect(pressedChip(fixture)).toBe('Sade ve net');
        expect(stored(fixture).design.colors.primary).toBe('#123456');

        chip(fixture, 'Sıcak ve samimi').click();
        fixture.detectChanges();
        [...root(fixture).querySelectorAll<HTMLButtonElement>('app-design-step .swap-ask button')].find((button) => button.textContent?.includes('Evet, değiştir'))!.click();
        fixture.detectChanges();
        expect(stored(fixture).design.conceptKey).toBe('friendly');
        expect(pressedChip(fixture)).toBe('Sıcak ve samimi');
    });

    const altCount = (fixture: ComponentFixture<SiteBuilderPageComponent>) => root(fixture).querySelector('app-design-step .alt-count')?.textContent?.trim();

    /** Kaydırmayı kaydeder; başka bir spec yerel tanımı silmiş olsa da çalışır ve önceki hâli geri koyar. */
    function stubScroll() {
        const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
        const calls: Element[] = [];

        Element.prototype.scrollIntoView = function (this: Element) {
            calls.push(this);
        };

        return {
            calls,
            restore: () => (original ? Object.defineProperty(Element.prototype, 'scrollIntoView', original) : delete (Element.prototype as Partial<Element>).scrollIntoView)
        };
    }

    it('bölüm sekmesine basınca seçenek sayısı söylenir, panel sekmelere kayar, önizleme o bölüme gider', async () => {
        const scroll = stubScroll();
        const fixture = await open();

        await goStep(fixture, 1);
        expect(altCount(fixture)).toMatch(/^Giriş bölümü için \d+ seçenek — birine basın\.$/);

        [...root(fixture).querySelectorAll<HTMLButtonElement>('app-design-step .tab')].find((button) => button.textContent?.trim() === 'Hizmetler')!.click();
        fixture.detectChanges();

        expect(altCount(fixture)).toMatch(/^Hizmetler için \d+ seçenek/);
        expect(scroll.calls.some((element) => element.classList.contains('tabs'))).toBe(true);
        expect((fixture.componentInstance as unknown as { store: { focusSection(): { type: string } | null } }).store.focusSection()?.type).toBe('services');
        scroll.restore();
    });

    it('tasarım adımında önizlemede bölüme tıklanınca o bölümün seçenekleri açılır; bağlantı tıklaması sayılmaz', async () => {
        const scroll = stubScroll();
        const fixture = await open();

        await goStep(fixture, 1);

        const slot = root(fixture).querySelector<HTMLElement>('app-site-preview [data-anchor]')!;
        const label = HOME_SECTION_LABELS[slot.dataset['anchor'] as keyof typeof HOME_SECTION_LABELS];

        expect(label).not.toBe('Giriş bölümü');

        slot.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(altCount(fixture)).toContain(`${label} için`);
        expect(scroll.calls.some((element) => element.classList.contains('tabs'))).toBe(true);

        root(fixture).querySelector<HTMLElement>('app-site-preview main a[href]')?.click();
        fixture.detectChanges();
        expect(altCount(fixture)).toContain(`${label} için`);

        root(fixture).querySelector<HTMLElement>('app-site-preview main > :first-child')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(altCount(fixture)).toMatch(/^Giriş bölümü için/);
        scroll.restore();
    });

    async function contentStep(draft = defaultStoredConfig()) {
        const fixture = await open({ detail: { ...DETAIL, draft } });

        (fixture.componentInstance as unknown as { step: { set(value: number): void } }).step.set(4);
        await fixture.whenStable();
        fixture.detectChanges();

        return fixture;
    }

    const imageField = (fixture: ComponentFixture<SiteBuilderPageComponent>, label: string): HTMLElement => root(fixture).querySelector<HTMLElement>(`input[aria-label="${label}"]`)!.closest('app-w-image')!;

    it('boş görsel alanında hazır fotoğraf görünür, yükleme tek tıktadır (K7)', async () => {
        const fixture = await contentStep();
        const hero = imageField(fixture, 'Giriş bölümü fotoğrafı yükle');

        expect(hero.querySelector('img')?.getAttribute('src')).toBe('_stock/bandana.webp');
        expect(hero.textContent).toContain('Hazır fotoğraf, değiştirebilirsiniz.');
        expect(hero.textContent).toContain('Kendi fotoğrafını yükle');
        expect(hero.textContent).not.toContain('Kaldır');
    });

    it('seçili konseptin karesi görünür', async () => {
        const fixture = await contentStep(defaultStoredConfig('premium'));

        expect(imageField(fixture, 'Giriş bölümü fotoğrafı yükle').querySelector('img')?.getAttribute('src')).toBe('_stock/tuxedo-dark.webp');
        expect(imageField(fixture, 'Bölüm fotoğrafı yükle').querySelector('img')?.getAttribute('src')).toBe('_stock/siamese-dark.webp');
    });

    it('klinik yüklediyse hazır fotoğraf görünmez; kaldırılabileceği ve neyin döneceği söylenir', async () => {
        const stored = defaultStoredConfig();
        const fixture = await contentStep({ ...stored, content: { ...stored.content, heroImage: { src: 'site-image:a1', alt: 'Klinik' } } });
        const hero = imageField(fixture, 'Giriş bölümü fotoğrafı yükle');

        expect(hero.querySelector('img')?.getAttribute('src')).not.toContain('_stock/');
        expect(hero.textContent).toContain('Kaldırırsanız hazır fotoğraf döner.');
        expect(hero.textContent).toContain('Dosya seç');
    });

    it('galeri boşken hazır kareler ve geri dönüş kuralı görünür', async () => {
        const fixture = await contentStep();

        expect(root(fixture).querySelectorAll('.stock-strip img')).toHaveLength(8);
        expect(text(fixture)).toContain('hepsini kaldırırsanız hazır fotoğraflar döner');
    });

    it('hekim fotoğraf alanında hazır fotoğraf yoktur, monogram söylenir', async () => {
        const stored = defaultStoredConfig();
        const fixture = await contentStep({ ...stored, content: { ...stored.content, members: [{ slug: 'hekim', kind: 'hekim', name: 'Dr. Hekim', title: '', specialties: '', bio: '', image: null }] } });
        const member = imageField(fixture, 'Fotoğraf yükle');

        expect(member.querySelector('img')).toBeNull();
        expect(member.textContent).toContain('Fotoğraf yoksa baş harfler çizilir.');
    });

    async function addressStep(remaining?: number) {
        const site = { ...PUBLISHED, ...(remaining === undefined ? {} : { addressChangesRemaining: remaining }) };
        const fixture = await open({ detail: { ...DETAIL, site } });

        (fixture.componentInstance as unknown as { step: { set(value: number): void } }).step.set(5);
        await fixture.whenStable();
        fixture.detectChanges();

        return root(fixture).querySelector('app-site-address')?.textContent ?? '';
    }

    it('yayınlı sitede kalan hak ve eski adresin başkasına verilmeyeceği değiştirmeden önce görünür', async () => {
        const text = await addressStep(2);

        expect(text).toContain('Kalan değiştirme hakkı: 2');
        expect(text).toContain('başkasına verilmez');
    });

    it('hak bitince destek söylenir', async () => {
        expect(await addressStep(0)).toContain('destekle iletişime geçin');
    });

    it('eski backend kopyası kalan hak göndermezse ekran bozulmaz', async () => {
        const text = await addressStep();

        expect(text).not.toContain('Kalan değiştirme hakkı');
        expect(text).toContain('başkasına verilmez');
    });

    it('geçici kapalı site açıkça gösterilir', async () => {
        const fixture = await open({ detail: { ...DETAIL, site: { ...PUBLISHED, isTemporarilyClosed: true } } });

        expect(text(fixture)).toContain('geçici olarak kapalı');
        expect(root(fixture).querySelector('.draft')?.textContent).toBe('Kapalı');
    });

    it('yayındaki sitede üst bantta "Siteyi aç" yeni sekmede yayın adresini açar; taslakta ve kapalıyken bağlantı yok', async () => {
        const link = root(await open()).querySelector<HTMLAnchorElement>('[data-testid="site-open-link"] a')!;

        expect(link.getAttribute('href')).toBe(`${environment.siteBaseUrl}/k/cagri-vet`);
        expect(link.target).toBe('_blank');
        expect(link.rel).toBe('noopener');
        expect(link.textContent?.replace(/\s+/g, ' ').trim()).toBe('Siteyi aç (yeni sekmede açılır)');

        for (const site of [{ ...PUBLISHED, publishedVersionNumber: null }, { ...PUBLISHED, isTemporarilyClosed: true }]) {
            TestBed.resetTestingModule();
            expect(root(await open({ detail: { ...DETAIL, site } })).querySelector('[data-testid="site-open-link"]')).toBeNull();
        }
    });

    it('çok klinikte seçici çıkar, tek klinikte çıkmaz', async () => {
        expect(root(await open({ clinics: 1 })).querySelector('.clinic select')).toBeNull();
        TestBed.resetTestingModule();
        expect(root(await open({ clinics: 2 })).querySelectorAll('.clinic option')).toHaveLength(2);
    });

    it('yayınlanmamış sitede paylaşım gösterilmez, yayınlanmışta gösterilir', async () => {
        const draftOnly = await open({ detail: { ...DETAIL, site: { ...PUBLISHED, publishedVersionNumber: null } } });

        (draftOnly.componentInstance as unknown as { step: { set(value: number): void } }).step.set(6);
        await draftOnly.whenStable();
        draftOnly.detectChanges();
        expect(root(draftOnly).querySelector('app-site-share')).toBeNull();

        TestBed.resetTestingModule();

        const published = await open();

        (published.componentInstance as unknown as { step: { set(value: number): void } }).step.set(6);
        await published.whenStable();
        published.detectChanges();
        expect(root(published).querySelector('app-site-share')).not.toBeNull();
        expect(text(published)).toContain('eski bağlantı çalışır');
    });

    describe('yerinde köprüler (Yayın adımı)', () => {
        async function publishStep(options: Parameters<typeof open>[0] = {}): Promise<ComponentFixture<SiteBuilderPageComponent>> {
            const fixture = await open(options);

            (fixture.componentInstance as unknown as { step: { set(value: number): void } }).step.set(6);
            await fixture.whenStable();
            fixture.detectChanges();

            return fixture;
        }

        it('online randevu kapalıysa kartta kapalı anahtar, önizlemede neden telefonu aradığını söyleyen not ve yayın sonrası uyarı çıkar', async () => {
            const fixture = await publishStep();
            const booking = root(fixture).querySelector('[data-testid="linked-booking"]')!;

            expect(booking.textContent).toContain('Kapalı');
            expect(booking.querySelector<HTMLInputElement>('[data-testid="booking-switch"]')!.checked).toBe(false);
            expect(booking.querySelectorAll('button')).toHaveLength(0);
            expect(root(fixture).querySelector('[data-testid="linked-vet-finder"]')?.textContent).toContain('Listelenmiyor');
            expect(root(fixture).querySelector('[data-testid="preview-booking-note"]')?.textContent).toContain('Bu düğme şu an telefonu arıyor, çünkü online randevu kapalı.');
            expect(root(fixture).querySelector('[data-testid="published-without-booking"]')?.textContent).toContain('Sitenizde randevu düğmesi yok.');
        });

        it('not yalnız Yayın adımında görünür, önizlenen sitenin içinde değildir', async () => {
            const fixture = await publishStep();

            expect(root(fixture).querySelector('app-site-preview [data-testid="preview-booking-note"]')).toBeNull();

            (fixture.componentInstance as unknown as { step: { set(value: number): void } }).step.set(0);
            await fixture.whenStable();
            fixture.detectChanges();
            expect(root(fixture).querySelector('[data-testid="preview-booking-note"]')).toBeNull();
        });

        it('anahtar pencere açmadan açar: kart açık olur, seçimler ve tek eksik satırı kartta, not yeşil sonuca döner', async () => {
            const fixture = await publishStep();
            const switchInput = root(fixture).querySelector<HTMLInputElement>('[data-testid="booking-switch"]')!;

            switchInput.click();
            await fixture.whenStable();
            fixture.detectChanges();

            const booking = root(fixture).querySelector('[data-testid="linked-booking"]')!;

            expect(booking.classList).toContain('on');
            expect(booking.textContent).toContain('Açık');
            expect(booking.querySelectorAll('.options input[type="checkbox"]')).toHaveLength(2);
            // Saat yok (sahte uç boş döner): en belirgin eksik çalışma saati, düzeltmesi Klinik adımında.
            expect(booking.querySelector('[data-testid="booking-gap"]')?.textContent).toContain('Çalışma saatlerini ayarla');
            expect(root(fixture).querySelector('[data-testid="preview-booking-note"]')?.textContent).toContain('Online randevu açık.');
            expect(root(fixture).querySelector('[data-testid="published-without-booking"]')).toBeNull();
        });

        it('nottaki düğme de doğrudan açar', async () => {
            const fixture = await publishStep();

            root(fixture).querySelector<HTMLButtonElement>('[data-testid="preview-booking-note"] button')!.click();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(fixture.debugElement.injector.get(SiteBuilderStore).bookingSettings()?.isEnabled).toBe(true);
            expect(root(fixture).querySelector('[data-testid="preview-booking-gap"]')?.textContent).toContain('Çalışma saati tanımlı değil');
        });

        it('online randevu zaten açıksa anahtar açık, iki seçim görünür, eksik satırı yalnız açıldıktan sonra okunur', async () => {
            const fixture = await publishStep({ bookingOn: true });
            const booking = root(fixture).querySelector('[data-testid="linked-booking"]')!;

            expect(booking.textContent).toContain('Açık');
            expect(booking.querySelectorAll('.options input[type="checkbox"]')).toHaveLength(2);
            expect(booking.querySelector('[data-testid="booking-gap"]')).toBeNull();
            expect(root(fixture).querySelector('[data-testid="published-without-booking"]')).toBeNull();
        });
    });

    const currentStep = (fixture: ComponentFixture<SiteBuilderPageComponent>) => (fixture.componentInstance as unknown as { step(): number }).step();

    it('uyarıdaki Düzelt adımı açar, alana kayar ve odaklar; alan kapalı bölümdeyse bölüm açılır', async () => {
        const fixture = await open();
        const scroll = stubScroll();
        const fix = async (part: string) => {
            await goStep(fixture, 6);
            [...root(fixture).querySelectorAll('app-publish-step li')].find((item) => item.textContent?.includes(part))!.querySelector('button')!.click();
            await fixture.whenStable();
            fixture.detectChanges();
        };

        try {
            await fix('Logo yüklenmedi');
            const logo = root(fixture).querySelector<HTMLElement>('[data-fix="logo"]')!;

            expect(currentStep(fixture)).toBe(0);
            expect(scroll.calls).toContain(logo);
            expect(logo.contains(document.activeElement)).toBe(true);

            await fix('Hizmet eklenmedi');
            const add = root(fixture).querySelector<HTMLElement>('[data-fix="services"]')!;

            expect(currentStep(fixture)).toBe(4);
            expect(add.closest('details')?.open).toBe(true);
            expect(document.activeElement).toBe(add);

            await fix('Hazır fotoğraflar');
            expect(root(fixture).querySelector('[data-fix="heroImage"]')!.contains(document.activeElement)).toBe(true);
        } finally {
            scroll.restore();
        }
    });

    it('görsel yüklenirken sonraki adıma basılırsa önce yükleme biter; logo alana yazılır, kaybolmaz', async () => {
        const fixture = await open();
        const store = (fixture.componentInstance as unknown as { store: object }).store as { sendImage: () => Promise<string> };
        let finish!: (reference: string) => void;

        store.sendImage = () => new Promise<string>((resolve) => (finish = resolve));

        const input = root(fixture).querySelector<HTMLInputElement>('input[aria-label="Logo yükle"]')!;
        const files = new DataTransfer();

        files.items.add(new File(['x'], 'logo.png', { type: 'image/png' }));
        input.files = files.files;
        input.dispatchEvent(new Event('change'));
        root(fixture).querySelector<HTMLButtonElement>('footer.nav .next')!.click();
        fixture.detectChanges();
        expect(currentStep(fixture)).toBe(0);

        finish('site-image:7d2f0c1e-0000-4000-8000-000000000001');
        await new Promise((resolve) => setTimeout(resolve));
        await fixture.whenStable();
        fixture.detectChanges();

        expect(stored(fixture).content.clinic.logo).toBe('site-image:7d2f0c1e-0000-4000-8000-000000000001');
        expect(currentStep(fixture)).toBe(1);
    });

    it('SEO ölçümü gizli önizlemede yanlış yeşil vermez, görünür olunca ölçer; Yeniden ölç basıldığı görülür', async () => {
        const fixture = await open();
        const wait = async (ms: number) => {
            await new Promise((resolve) => setTimeout(resolve, ms));
            fixture.detectChanges();
        };
        const status = () => root(fixture).querySelector('app-seo-step .measure [role="status"]')?.textContent ?? '';
        const checks = () => root(fixture).querySelector('app-seo-step .measure')?.previousElementSibling?.textContent ?? '';

        // Test tarayıcısı dar: önizleme yalnız "Önizle" görünümünde çizilir.
        await goStep(fixture, 5);
        await wait(500);
        expect(status()).toContain('Önizleme gizliyken ölçülemez');
        expect(checks()).toContain('Henüz ölçülmedi.');

        [...root(fixture).querySelectorAll<HTMLButtonElement>('.switch button')].find((item) => item.textContent?.includes('Önizle'))!.click();
        fixture.detectChanges();
        await wait(600);
        expect(status()).toMatch(/^Ölçüldü \d{2}:\d{2}:\d{2}$/);
        expect(checks()).toContain('Dokunma hedefi');

        const button = [...root(fixture).querySelectorAll<HTMLButtonElement>('app-seo-step button')].find((item) => item.textContent?.includes('Yeniden ölç'))!;

        button.click();
        fixture.detectChanges();
        expect(status()).toBe('Ölçülüyor…');
        expect(button.disabled).toBe(true);

        await wait(500);
        expect(button.disabled).toBe(false);
        expect(status()).toMatch(/^Ölçüldü \d{2}:\d{2}:\d{2}$/);
    });
});
