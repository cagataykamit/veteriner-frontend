import { ViewportScroller } from '@angular/common';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PUBLIC_ANCHOR_SCROLL_OFFSET_PX, PublicLayoutComponent } from './public-layout.component';
import { appRoutes } from '@/app.routes';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { PUBLIC_AI_FEATURES, PUBLIC_AI_RULES, PUBLIC_AI_SECTION } from '@/app/features/public/utils/public-ai-content.utils';
import { PUBLIC_CONTACT_CARD_ROWS, PUBLIC_CONTACT_EMAIL } from '@/app/features/public/utils/public-contact-content.utils';
import { PUBLIC_EDOCUMENT_SECTION, PUBLIC_EDOCUMENT_STEPS } from '@/app/features/public/utils/public-edocument-content.utils';
import { PUBLIC_FAQ_CATEGORIES, PUBLIC_HOME_FAQS, PUBLIC_PACKAGES_FAQ_CATEGORY_ID, publicFaqsForPayments, publicFaqsOf } from '@/app/features/public/utils/public-faq-content.utils';
import { PUBLIC_FEATURE_GROUPS, PUBLIC_FEATURE_RECORDS, PUBLIC_FEATURE_SECTIONS } from '@/app/features/public/utils/public-features-content.utils';
import {
    PUBLIC_HOME_AUDIENCE,
    PUBLIC_HOME_DAY_FLOW,
    PUBLIC_HOME_HERO,
    PUBLIC_HOME_PHONE_HERO_CHIP,
    PUBLIC_HOME_SECTIONS,
    PUBLIC_HOME_TIMELINE_MARKS,
    PUBLIC_HOME_TRUST
} from '@/app/features/public/utils/public-home-content.utils';
import { PUBLIC_FIRST_WEEK_GUIDE, PUBLIC_MIGRATION_INCLUDED } from '@/app/features/public/utils/public-migration-content.utils';
import { PUBLIC_FEATURE_VISUALS, PUBLIC_HOME_TIMELINE_VISUALS } from '@/app/features/public/utils/public-screenshot-crops.utils';
import { PUBLIC_PHONE_MEDIA_QUERY } from '@/app/features/public/utils/public-viewport.utils';
import { PUBLIC_NAV_ITEMS, PUBLIC_PATHS } from '@/app/features/public/utils/public-navigation.utils';
import { PUBLIC_HBS_SECTION, PUBLIC_REGISTERS } from '@/app/features/public/utils/public-registers-content.utils';
import { PUBLIC_SCREENSHOTS, type PublicScreenshotKey } from '@/app/features/public/utils/public-screenshots.utils';
import { PUBLIC_SITE_DESIGNS, PUBLIC_SITE_SHOWCASE, publicSiteDesignSrc } from '@/app/features/public/utils/public-site-showcase-content.utils';
import { SITE_CONCEPTS } from '@site-engine';
import { PRICING_AI_CREDITS_ROW, PRICING_FEATURE_ROWS, PRICING_ON_REQUEST_TEXT, PRICING_PLAN_DEFS } from '@/app/entities/subscription/utils/pricing-plan.utils';
import type { PublicSubscriptionPlanCatalogDto } from '@/app/features/public/models/public-plan-catalog-api.model';
import { PUBLIC_ABOUT_PAGE_META, PUBLIC_CONTACT_PAGE_META, PUBLIC_FAQ_PAGE_META, PUBLIC_FEATURES_PAGE_META, PUBLIC_HOME_PAGE_META, PUBLIC_LOGO_PATH, PUBLIC_MIGRATION_PAGE_META, PUBLIC_OG_IMAGE_PATH, PUBLIC_PACKAGES_PAGE_META, PUBLIC_REGISTERS_PAGE_META, PUBLIC_SITE_ORIGIN, publicOrganizationJsonLd } from '@/app/features/public/utils/public-seo.utils';

/** Backend paket kataloğu yanıtı (WEB-007 sözleşmesi §2); sayfa sayıları yalnız buradan çizer. */
const PLAN_CATALOG: PublicSubscriptionPlanCatalogDto = {
    currency: 'TRY',
    vatIncluded: false,
    yearlyBilledMonths: 10,
    plans: [
        { planCode: 'Basic', name: 'Basic', maxUsers: 3, monthlyPriceMinor: 89000, yearlyPriceMinor: 890000, monthlyAiCredits: 0 },
        { planCode: 'Pro', name: 'Pro', maxUsers: 5, monthlyPriceMinor: 179000, yearlyPriceMinor: 1790000, monthlyAiCredits: 500 },
        { planCode: 'Premium', name: 'Premium', maxUsers: 15, monthlyPriceMinor: 379000, yearlyPriceMinor: 3790000, monthlyAiCredits: 2000 }
    ]
};

/** Bekleyen paket kataloğu isteğini yanıtlar (`'error'`: API'ye ulaşılamadı). */
function flushPlanCatalog(body: PublicSubscriptionPlanCatalogDto | 'error'): void {
    const request = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/api/v1/public/subscription-plans'));

    if (body === 'error') {
        request.error(new ProgressEvent('error'));
    } else {
        request.flush(body);
    }
}

/** Tanıtım sayfaları: ortak iskelet, rota, başlık ve içerik sabitleri. */
describe('Tanıtım sayfaları (PublicLayout)', () => {
    let harness: RouterTestingHarness;

    beforeEach(async () => {
        TestBed.configureTestingModule({
            providers: [provideRouter(appRoutes), provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }]
        });
        harness = await RouterTestingHarness.create();
    });

    const root = (): HTMLElement => harness.fixture.nativeElement as HTMLElement;
    const text = (selector: string): string => (root().querySelector(selector)?.textContent ?? '').trim();
    const texts = (selector: string): string[] => Array.from(root().querySelectorAll(selector)).map((el) => (el.textContent ?? '').trim());

    const openPackages = async (catalog: PublicSubscriptionPlanCatalogDto | 'error' = PLAN_CATALOG): Promise<void> => {
        await harness.navigateByUrl(PUBLIC_PATHS.packages);
        flushPlanCatalog(catalog);
        harness.detectChanges();
    };

    const pages = [
        { path: PUBLIC_PATHS.home, meta: PUBLIC_HOME_PAGE_META, h1: 'Veteriner kliniğinizin günü tek ekranda' },
        { path: PUBLIC_PATHS.features, meta: PUBLIC_FEATURES_PAGE_META, h1: 'Gelişten tahsilata bir günün akışı' },
        { path: PUBLIC_PATHS.registersAndKvkk, meta: PUBLIC_REGISTERS_PAGE_META, h1: 'Defterleriniz ve KVKK evrakınız kendiliğinden tutulur' },
        { path: PUBLIC_PATHS.migration, meta: PUBLIC_MIGRATION_PAGE_META, h1: 'Eski programdan kayıtlarınızla geçin' },
        { path: PUBLIC_PATHS.packages, meta: PUBLIC_PACKAGES_PAGE_META, h1: 'Kliniğinize uygun paketi seçin' },
        { path: PUBLIC_PATHS.faq, meta: PUBLIC_FAQ_PAGE_META, h1: 'Sık sorulan sorular' },
        { path: PUBLIC_PATHS.contact, meta: PUBLIC_CONTACT_PAGE_META, h1: 'Demo isteyin ya da hemen deneyin' },
        { path: PUBLIC_PATHS.about, meta: PUBLIC_ABOUT_PAGE_META, h1: 'Veteriner klinikleri için, klinikle birlikte' }
    ];

    for (const page of pages) {
        it(`${page.path}: girişsiz açılır, tek h1, sekme başlığı, üst çubuk ve alt bilgi iskeletten gelir`, async () => {
            await harness.navigateByUrl(page.path);
            harness.detectChanges();

            expect(TestBed.inject(Router).url).toBe(page.path);
            expect(TestBed.inject(Title).getTitle()).toBe(page.meta.title);
            expect(texts('h1')).toEqual([page.h1]);
            expect(root().querySelector('main#icerik')).not.toBeNull();
            expect(texts('header nav[aria-label="Ana navigasyon"] > ul > li > a, header nav[aria-label="Ana navigasyon"] > ul > li > button')).toEqual(
                PUBLIC_NAV_ITEMS.map((l) => l.label)
            );
            expect(root().querySelector('footer a[href="/gizlilik"]')).not.toBeNull();
        });

        it(`${page.path}: ön sürüm ve yer tutucu dili yok (pilot, yakında, "ekran görüntüsü gelecek", AK-6) ve "şu an yok" listesi yok`, async () => {
            await harness.navigateByUrl(page.path);
            harness.detectChanges();

            const body = root().textContent ?? '';

            expect(body).not.toMatch(/pilot/i);
            expect(body).not.toMatch(/yakında/i);
            expect(body).not.toMatch(/ekran görüntüsü gelecek/i);
            expect(body).not.toMatch(/fiyat için (bize )?yazın/i);
            expect(body).not.toContain('AK-6');
            // Tanıtım olmayanı saymaz, bulunanı söyler (kullanıcı kararı 2026-11-23).
            expect(body).not.toMatch(/şu an yok|bugün yok|yapmadığımız|mali belge değildir/i);
            // Sitede başka firma ya da program adı yazılmaz; sayfa başlığı ve açıklaması dahil (kullanıcı kararı 2026-11-30).
            expect(body).not.toMatch(/kolayvet|e-vet|vetbis/i);
            expect(`${page.meta.title} ${page.meta.description}`).not.toMatch(/kolayvet|e-vet|vetbis/i);
        });
    }

    it('tanıtım iskeleti kök yazı boyutu sınıfını ekler; auth sayfasına geçince kaldırır', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.home);

        expect(document.documentElement.classList.contains('public-site-root')).toBe(true);

        await harness.navigateByUrl('/auth/login');

        expect(document.documentElement.classList.contains('public-site-root')).toBe(false);
    });

    it('/pricing eski adresi /paketler sayfasına yönlendirir', async () => {
        await harness.navigateByUrl('/pricing');

        expect(TestBed.inject(Router).url).toBe(PUBLIC_PATHS.packages);
    });

    it('özellikler: altı bölüm, sekmeli vitrin ve ekranlı kart grupları, her birinde gerçek ekran görüntüsü (alt metni, boyut, tembel yükleme)', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        expect(texts('section[id] h2')).toEqual(
            [...PUBLIC_FEATURE_SECTIONS, PUBLIC_FEATURE_RECORDS, PUBLIC_EDOCUMENT_SECTION, PUBLIC_AI_SECTION, PUBLIC_SITE_SHOWCASE, ...PUBLIC_FEATURE_GROUPS].map((s) => s.title)
        );
        const shots: PublicScreenshotKey[] = [
            ...PUBLIC_FEATURE_SECTIONS.map((s) => s.screenshot),
            PUBLIC_FEATURE_RECORDS.tabs[0].screenshot,
            'klinikSitesi',
            ...PUBLIC_FEATURE_GROUPS.flatMap((g) => (g.shot ? [g.shot.screenshot] : []))
        ];
        const images = Array.from(root().querySelectorAll<HTMLImageElement>('figure.public-shot:not(.public-shot--sticker) img.public-shot-img--light'));

        expect(shots.length).toBeGreaterThan(PUBLIC_FEATURE_SECTIONS.length);
        expect(images.map((img) => img.alt)).toEqual(shots.map((key) => PUBLIC_SCREENSHOTS[key].alt));
        images.forEach((img, i) => {
            const def = PUBLIC_SCREENSHOTS[shots[i]];

            expect(img.getAttribute('src')).toBe(`/marketing/screens/${def.file}-light.webp`);
            expect(img.getAttribute('width')).toBe(String(def.width));
            expect(img.getAttribute('height')).toBe(String(def.height));
            expect(img.getAttribute('loading')).toBe('lazy');
        });
        expect(root().querySelectorAll('figure.public-shot:not(.public-shot--sticker) img.public-shot-img--dark').length).toBe(shots.length);
    });

    it('özellikler: grup ekranının altyazısı gösterdiği kartın adı ve paketi, özellik tablosundan', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        const caption = (id: string) => root().querySelector(`section#${id} figcaption`)?.textContent?.trim();

        expect(caption('klinik-ici')).toBe('Otomatik aşı sihirbazı · Tüm paketlerde');
        // Klinik sitesinin ekranı artık vitrinde; grubun kendi ekranı yok.
        expect(caption('hasta-sahibi')).toBeUndefined();
        expect(caption('isletme')).toBe('Gelişmiş raporlar · Profesyonel ve Kurumsal paketlerinde');
    });

    it('özellikler: bölüm dizini aynı sayfanın bölümüne gider, ana sayfaya atmaz', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        const hrefs = Array.from(root().querySelectorAll<HTMLAnchorElement>('nav[aria-label="Bölüm dizini"] a')).map((a) => a.getAttribute('href'));

        expect(hrefs).toEqual(
            [...PUBLIC_FEATURE_SECTIONS, PUBLIC_FEATURE_RECORDS, PUBLIC_EDOCUMENT_SECTION, PUBLIC_AI_SECTION, PUBLIC_SITE_SHOWCASE, ...PUBLIC_FEATURE_GROUPS].map((s) => `${PUBLIC_PATHS.features}#${s.id}`)
        );
    });

    it('özellikler: sonuçtan taburcuya sekmeleri; seçilen sekmenin başlığı, maddeleri ve ekranı görünür; çalışmayanı yazmaz', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        const section = root().querySelector<HTMLElement>(`section#${PUBLIC_FEATURE_RECORDS.id}`)!;
        const tabs = Array.from(section.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const panel = () => section.querySelector<HTMLElement>('[data-record-panel]')!;

        expect(tabs.map((t) => t.textContent?.trim())).toEqual(PUBLIC_FEATURE_RECORDS.tabs.map((t) => t.label));
        expect(tabs[0].getAttribute('aria-selected')).toBe('true');

        for (const [i, tab] of PUBLIC_FEATURE_RECORDS.tabs.entries()) {
            tabs[i].click();
            harness.detectChanges();

            expect(tabs[i].getAttribute('aria-selected')).toBe('true');
            expect(panel().querySelector('h3')?.textContent?.trim()).toBe(tab.title);
            expect(Array.from(panel().querySelectorAll('li')).map((li) => li.textContent?.trim())).toEqual([...tab.bullets]);
            expect(panel().querySelector('img.public-shot-img--light')?.getAttribute('src')).toBe(`/marketing/screens/${PUBLIC_SCREENSHOTS[tab.screenshot].file}-light.webp`);
            expect(panel().textContent).not.toMatch(/pacs|dicom|ilaç çizelgesi|online ödeme|yapay zekâ/i);
        }

        // Portal: paket etiketi özellik tablosundan, hasta sahibine ücretsiz.
        expect(panel().querySelector('[data-record-plans]')?.textContent?.trim()).toBe('Tüm paketlerde · hasta sahibi için ücretsiz');
    });

    it('özellikler: muayene, tahsilat ve raporlar bölümünün köşesinde kendi yakın çekimi', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        const sticker = (id: string) => root().querySelector(`section#${id} figure.public-shot--sticker figcaption`)?.textContent?.trim();

        expect(sticker('muayene')).toBe(PUBLIC_FEATURE_VISUALS['muayene'].sticker?.label);
        expect(sticker('tahsilat')).toBe(PUBLIC_FEATURE_VISUALS['tahsilat'].sticker?.label);
        expect(sticker('raporlar')).toBe(PUBLIC_FEATURE_VISUALS['raporlar'].sticker?.label);
        // Ana sayfa gün akışının yakın çekimleri değişmez.
        expect(PUBLIC_FEATURE_VISUALS['gun-sonu'].sticker).toBeUndefined();
    });

    it('özellikler: e-belge bölümü sağlayıcı adı yazmaz, paketi özellik tablosundan okur; üç adım, çift belge kesilmez', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        const section = root().querySelector<HTMLElement>(`section#${PUBLIC_EDOCUMENT_SECTION.id}`)!;
        const text = section.textContent ?? '';

        expect(section.querySelector('h2')?.textContent?.trim()).toBe('e-Fatura, e-Arşiv ve e-SMM panelden');
        expect(Array.from(section.querySelectorAll('[data-edocument-steps] strong')).map((el) => el.textContent?.trim())).toEqual(PUBLIC_EDOCUMENT_STEPS.map((s) => s.title));
        expect(text).toContain('Aynı ücrete iki belge kesilmez');
        expect(text).toContain('Desteklenen e-belge sağlayıcılarıyla');
        expect(text).not.toMatch(/nilvera|paraşüt|parasut|logo|uyumsoft|mikro/i);
        expect(section.querySelector('[data-edocument-plans]')?.textContent?.trim()).toBe('Tüm paketlerde');
        expect(text).not.toMatch(/en iyi|bir numara|yalnızca bizde|saniyede|dakikada/i);
    });

    it('özellikler: yapay zekâ yardımcısı bölümü dizinde; beş işlev, kurallar ve Paketler bağlantısı; Claude adı geçer, logo yok', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();
        const section = root().querySelector<HTMLElement>(`section#${PUBLIC_AI_SECTION.id}`)!;

        expect(texts('nav[aria-label="Bölüm dizini"] a')).toContain(PUBLIC_AI_SECTION.indexTitle);
        expect(Array.from(section.querySelectorAll('[data-ai-features] h3')).map((el) => el.textContent?.trim())).toEqual(PUBLIC_AI_FEATURES.map((f) => f.title));
        expect(Array.from(section.querySelectorAll('[data-ai-rules] li')).map((el) => el.textContent?.trim())).toEqual([...PUBLIC_AI_RULES]);
        expect(section.querySelector(`a[href="${PUBLIC_PATHS.packages}"]`)).not.toBeNull();
        // Modelin adı yazılır (kullanıcı kararı 2026-11-30); şirket adı ve logo yok.
        expect(section.textContent).toContain('Claude dil modeli');
        expect(section.textContent).not.toMatch(/anthropic|sesle yaz|hemen kullan/i);
        expect(section.querySelector('img')).toBeNull();
        expect(section.textContent).toContain("klinik yöneticiniz Ayarlar'dan açar");
    });

    it('özellikler: klinik web sitesi vitrini kendi bölümünde; dört tasarım, yedi adım, sihirbaz ekranı ve bağlantılar', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        const section = root().querySelector<HTMLElement>(`section#${PUBLIC_SITE_SHOWCASE.id}`)!;
        const designs = Array.from(section.querySelectorAll<HTMLImageElement>('[data-site-designs] img'));

        expect(section.querySelector('h2')?.textContent?.trim()).toBe('Kliniğinizin kendi web sitesi');
        expect(section.querySelector('[data-site-showcase-plans]')?.textContent?.trim()).toBe('Tüm paketlerde');
        expect(designs.map((img) => img.getAttribute('src'))).toEqual(['modern', 'premium', 'friendly', 'nature'].map((key) => `/marketing/sites/klinik-sitesi-${key}.webp`));
        designs.forEach((img, i) => {
            expect(img.alt).toBe(PUBLIC_SITE_DESIGNS[i].alt);
            expect(img.getAttribute('width')).toBe('1280');
            expect(img.getAttribute('height')).toBe('800');
            expect(img.getAttribute('loading')).toBe('lazy');
        });
        // Tasarım adları sihirbazdaki adlarla aynı (site motoru tek kaynak).
        expect(PUBLIC_SITE_DESIGNS.map((d) => [d.key, d.name])).toEqual(SITE_CONCEPTS.map((c) => [c.key, c.name]));
        expect(Array.from(section.querySelectorAll('[data-site-steps] strong')).map((el) => el.textContent?.trim())).toEqual(['Klinik', 'Marka', 'Tasarım', 'Sayfalar', 'İçerik', 'SEO', 'Yayın']);
        expect(section.querySelector('figure.public-shot figcaption')?.textContent).toBeTruthy();
        expect(section.querySelector('img.public-shot-img--light')?.getAttribute('alt')).toBe(PUBLIC_SCREENSHOTS.klinikSitesi.alt);
        expect(section.querySelector('[data-site-links] a')?.getAttribute('href')).toBe('/veteriner');
        expect(section.querySelector('[data-site-address-note]')?.textContent).toContain(PUBLIC_SITE_SHOWCASE.address);
        expect(section.textContent).not.toMatch(/en iyi|bir numara|yalnızca bizde|dakikada|saniyede/i);
    });

    it('özellikler: kart gruplarında paket etiketi özellik tablosundan; abartı yok', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);
        harness.detectChanges();

        const cards = Array.from(root().querySelectorAll<HTMLElement>('[data-feature-card]'));
        const plans = (title: string) => cards.find((c) => c.querySelector('h3')?.textContent?.trim() === title)?.querySelector('[data-feature-plans]')?.textContent?.trim();

        expect(cards.length).toBe(PUBLIC_FEATURE_GROUPS.flatMap((g) => g.cards).length);
        expect(plans('Klinik web sitesi')).toBe('Tüm paketlerde');
        expect(plans('Çoklu kasa ve kasa yönetimi')).toBe('Profesyonel ve Kurumsal paketlerinde');
        expect(plans('Kontrol ve borç hatırlatıcısı')).toBe('Tüm paketlerde');
        expect(plans('Uzun süredir gelmeyen hasta hatırlatıcısı')).toBe('Profesyonel ve Kurumsal paketlerinde');
        expect(plans('Otomatik aşı sihirbazı')).toBe('Tüm paketlerde');
        expect(plans('Kamerayla barkod okutma')).toBe('Tüm paketlerde');
        expect(plans('Şubeler özeti')).toBe('Kurumsal paketinde');
        expect(root().textContent).toContain('İYS');
        expect(root().textContent).not.toMatch(/en iyi|bir numara|yalnızca bizde/i);
    });

    it('geçiş: kaynak program adımı ve geçiş desteği kutusu (tüm paketlerde ücretsiz, ADR-035 2026-11-25)', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.migration);
        harness.detectChanges();

        expect(text('[data-migration-steps] h2')).toBe('Kaynak programı seçin, dosyanızı yükleyin');
        expect(root().querySelector('[data-migration-steps]')?.textContent).toContain('Yaygın veteriner programlarından geliyorsanız hangi dosyayı nereden alacağınızı adım adım gösteririz');
        // Tanıtımda başka firma ya da program adı yazılmaz (kullanıcı kararı 2026-11-30).
        expect(root().textContent).not.toMatch(/kolayvet|e-vet|vetbis/i);
        const support = root().querySelector('[data-testid="migration-support"]')?.textContent ?? '';

        expect(support).toContain('1 saatlik kurulum görüşmesi');
        expect(support).toContain('Aktarılan her kayıtta yardım ederiz');
        expect(support).toContain('Tüm paketlerde ücretsizdir.');
        expect(support).not.toMatch(/ücretli/i);
        expect(support).toContain('e-postayla göndermezsiniz');
        // K-12: yalnız liste dışa aktaran programdan gelenler program adı yazılmadan ve olumlu dille ayrı söylenir.
        const listExport = root().querySelector('[data-testid="migration-list-export-note"]')?.textContent ?? '';

        expect(listExport).toContain('yalnız liste dışa aktarıyorsa');
        expect(listExport).toContain('gecikmiş aşılar');
        expect(listExport).not.toMatch(/gelmez|olmadığı/);
    });

    it('geçiş: aktarılanlar listesi geçiş sayfasında ve ana sayfada aynı; aktarılmayanlar tanıtımda sayılmaz', async () => {
        const included = ['Müşteri ve hasta notları', 'Geçmiş işlem ve kontroller (dışa aktarımda varsa, klinik geçmişe not olarak)', 'Açık bakiye (borç ve alacak)', 'Ürün ve hizmet kartları (fiyat, KDV oranı ve alış fiyatıyla)'];

        for (const path of [PUBLIC_PATHS.migration, PUBLIC_PATHS.home]) {
            await harness.navigateByUrl(path);
            harness.detectChanges();
            const items = texts('li span');

            expect(items).toEqual(expect.arrayContaining(included));
            expect(root().textContent).not.toMatch(/aktarılmaz/i);
            expect(root().textContent).not.toMatch(/alacak \(fazla ödeme\)|alacak bakiyesi/i);
        }
    });

    it('defterler ve KVKK: HBS takip listeleri bölümü; paket tablodan, girişin klinikçe yapıldığı yazılı', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.registersAndKvkk);
        harness.detectChanges();

        const section = root().querySelector<HTMLElement>('[data-hbs-section]')!;

        expect(text('#hbs-title')).toBe(PUBLIC_HBS_SECTION.title);
        expect(section.querySelector('[data-hbs-plans]')?.textContent?.trim()).toBe('Tüm paketlerde');
        expect(texts('[data-hbs-points] li')).toEqual([...PUBLIC_HBS_SECTION.points]);
        expect(section.textContent).toContain("Vetinity HBS'e veri göndermez");
        expect(section.querySelector('img.public-shot-img--light')?.getAttribute('src')).toBe(`/marketing/screens/${PUBLIC_SCREENSHOTS.hbsTakip.file}-light.webp`);
    });

    it('geçiş: ilk hafta rehberi kutusu, üç rol', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.migration);
        harness.detectChanges();

        const box = root().querySelector('[data-testid="migration-first-week"]')!;

        expect(box.querySelector('h2')?.textContent?.trim()).toBe(PUBLIC_FIRST_WEEK_GUIDE.title);
        expect(Array.from(box.querySelectorAll('li')).map((li) => li.textContent?.trim())).toEqual([...PUBLIC_FIRST_WEEK_GUIDE.roles]);
    });

    it('sss: yedek ve dosya güvenliği soruları; yalnız işletimde doğrulanan cümle (dakika ya da süre vaadi yok)', () => {
        const security = publicFaqsOf('guvenlik');
        const answer = (q: string) => security.find((i) => i.question === q)?.answer ?? '';

        expect(answer('Verilerim yedekleniyor mu?')).toContain('her gece yedeklenir');
        expect(answer('Yüklenen dosyalar güvenli mi?')).toContain('virüs taramasından geçer');
        expect(security.map((i) => i.answer).join(' ')).not.toMatch(/dakikada bir|15 dakika|anında geri/i);
        expect(answer('Yapay zekâ verimi nasıl kullanıyor?')).toContain('Claude');
    });

    it('defterler ve KVKK: tüm veriyi dışa aktarma bölümü her pakette', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.registersAndKvkk);
        harness.detectChanges();

        expect(text('#data-export-title')).toBe('Tüm verinizi dışa aktarın');
        expect(root().querySelector('section[aria-labelledby="data-export-title"]')?.textContent).toContain('Tüm paketlerde');
        expect(texts('[data-testid="data-export-points"] li').length).toBe(4);
    });

    it('iskelet: bölüm bağlantısı üst çubuğun altına kayar, panele dönünce kaydırma payı sıfırlanır', () => {
        const setOffset = vi.spyOn(TestBed.inject(ViewportScroller), 'setOffset');
        const fixture = TestBed.createComponent(PublicLayoutComponent);

        fixture.componentInstance.ngOnInit();
        expect(setOffset).toHaveBeenLastCalledWith([0, PUBLIC_ANCHOR_SCROLL_OFFSET_PX]);

        fixture.destroy();
        expect(setOffset).toHaveBeenLastCalledWith([0, 0]);
    });

    it('defterler: liste tüm defterleri sayar; "mevzuata uygun" ve "KVKK uyumlu" yazmaz', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.registersAndKvkk);
        harness.detectChanges();

        expect(texts('[data-register-name]')).toEqual(PUBLIC_REGISTERS.map((r) => r.name));
        const body = root().textContent ?? '';

        expect(body).not.toContain('mevzuata uygun');
        expect(body).not.toContain('KVKK uyumlu');
    });

    it('paketler: üç paket kartı ve Size özel çözümler; aylık fiyat "+ KDV" ve kullanıcı sınırı backend kataloğundan (WEB-007), klinik sınırı yok; her paket kayda gider', async () => {
        await openPackages();

        expect(texts('[data-plan] h3')).toEqual([...PRICING_PLAN_DEFS.map((p) => p.title), 'Size özel çözümler']);
        expect(root().textContent).not.toContain('KDV hariç');
        const expected: Record<string, readonly [string, string]> = { basic: ['₺890', '3 kullanıcı'], pro: ['₺1.790', '5 kullanıcı'], premium: ['₺3.790', '15 kullanıcı'] };

        for (const p of PRICING_PLAN_DEFS) {
            const card = root().querySelector(`[data-plan="${p.slug}"]`)!;

            expect(card.textContent).toContain(expected[p.slug][0]);
            expect(card.textContent).toContain(expected[p.slug][1]);
            expect(card.querySelector('[data-plan-price]')?.textContent?.replace(/\s+/g, '')).toBe(`${expected[p.slug][0]}+KDV/ay`);
            expect(card.textContent).not.toMatch(/\d+ klinik|Sınırsız/);
            expect(card.querySelector(`a[href="/auth/signup?plan=${p.slug}"]`)).not.toBeNull();
        }

        expect(root().textContent).not.toContain('Fiyat yakında');
        expect(root().textContent).not.toContain('İletişime geçin');
    });

    it('paketler: katalog alınamazsa sabit sayı yerine "Fiyat için bize yazın" (iletişim); anahtar yok, tablo başlığında fiyat ve kullanıcı yok', async () => {
        await openPackages('error');

        const cards = root().querySelectorAll('[data-plan]:not([data-plan="custom"])');

        expect(cards.length).toBe(3);
        cards.forEach((card) => {
            expect(card.querySelector(`a[href="${PUBLIC_PATHS.contact}"]`)?.textContent?.trim()).toBe(PRICING_ON_REQUEST_TEXT);
            expect(card.textContent).not.toContain('₺');
        });
        expect(root().querySelector('[aria-label="Ödeme dönemi"]')).toBeNull();
        expect(root().querySelector('table.public-plan-compare')?.textContent).not.toMatch(/₺|\d+ kullanıcı/);
        expect(document.head.querySelector('script[data-public-json-ld="packages-offers"]')).toBeNull();
    });

    it('paketler: Aylık/Yıllık anahtarı (BILL-001) aylıkla açılır, yıllıkta katalogdaki yıllık tutar; karşılaştırma tablosu tüm özellik satırlarını gösterir', async () => {
        await openPackages();

        const cardPrices = () => texts('[data-plan]:not([data-plan="custom"])').join(' ');
        const toggle = root().querySelector('[aria-label="Ödeme dönemi"]');

        expect(toggle).not.toBeNull();
        expect(cardPrices()).toContain('/ ay');
        expect(cardPrices()).not.toMatch(/\/ yıl/);
        expect(root().textContent).not.toMatch(/indirim/i);

        const yearly = Array.from(toggle!.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Yıllık')!;

        yearly.click();
        harness.detectChanges();

        expect(yearly.getAttribute('aria-pressed')).toBe('true');
        expect(cardPrices()).toContain('₺8.900');
        expect(cardPrices()).toContain('₺17.900');
        expect(cardPrices()).toContain('₺37.900');
        expect(cardPrices()).toContain('/ yıl');
        // Kazanç metni sayfada tek yerde, dönem anahtarının yanında; kartlarda tekrar etmez.
        expect(texts('[data-yearly-offer]')).toEqual(['Yıllık ödemede 2 ay hediye']);
        expect(cardPrices()).not.toMatch(/hediye|yarı fiyat/);
        const table = root().querySelector('table.public-plan-compare')!;
        const rowHeaders = texts('table.public-plan-compare tbody th[scope="row"]');

        expect(texts('table.public-plan-compare thead th')[2]).toContain('₺1.790');
        expect(texts('table.public-plan-compare thead th')[2]).toContain('+ KDV / ay');
        expect(table.textContent).not.toMatch(/Yıllık|\/ yıl|₺10\.740|KDV hariç/);
        // Özellik tablosu + katalogdan gelen yapay zekâ kredisi satırı (değerler backend'den, sitede sayı yok).
        expect(rowHeaders.length).toBe(PRICING_FEATURE_ROWS.length + 1);
        const aiRow = Array.from(table.querySelectorAll('tbody tr')).find((tr) => tr.querySelector('th')?.textContent?.includes(PRICING_AI_CREDITS_ROW.label))!;

        expect(Array.from(aiRow.querySelectorAll('td')).map((td) => td.textContent?.trim())).toEqual(['Yok', '500', '2.000']);
        expect(aiRow.textContent).toContain('Klinik yöneticisi açar');
        PRICING_FEATURE_ROWS.forEach((r) => expect(rowHeaders.some((t) => t.startsWith(r.label)), r.label).toBe(true));
        expect(root().querySelector('#packages-not-title')).toBeNull();
    });

    it('paketler: SoftwareApplication JSON-LD fiyatları backend kataloğundan (KDV hariç)', async () => {
        await openPackages();

        const data = JSON.parse(document.head.querySelector('script[data-public-json-ld="packages-offers"]')?.textContent ?? '{}');

        expect(data.offers.map((o: {
            name: string;
            price: number;
        }) => [o.name, o.price])).toEqual([
            ['Temel', 890],
            ['Profesyonel', 1790],
            ['Kurumsal', 3790]
        ]);
        expect(data.offers[0].priceSpecification.valueAddedTaxIncluded).toBe(false);
    });

    it('paketler, ödeme kapalıyken (§7): "Fiyatlar yakında", anahtar ve teklif yok; açıklama ve SSS ödemeden söz etmez, deneme kalır', async () => {
        await openPackages({ ...PLAN_CATALOG, paymentsEnabled: false, plans: PLAN_CATALOG.plans!.map((p) => ({ ...p, monthlyPriceMinor: null, yearlyPriceMinor: null })) });

        const cards = root().querySelectorAll('[data-plan]:not([data-plan="custom"])');
        const description = document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
        const pricing = JSON.parse(document.head.querySelector('script[data-public-json-ld="packages-offers"]')?.textContent ?? '{}');
        const faq = JSON.parse(document.head.querySelector('script[data-public-json-ld="packages-faq"]')?.textContent ?? '{}');
        const priceAnswer = faq.mainEntity.find((q: { name: string }) => q.name === 'Fiyat ne kadar?').acceptedAnswer.text as string;

        expect(cards.length).toBe(3);
        cards.forEach((card) => {
            expect(card.querySelector('[data-price-coming-soon]')?.textContent?.trim()).toBe('Fiyatlar yakında');
            expect(card.querySelector(`a[href="${PUBLIC_PATHS.contact}"]`)).toBeNull();
            expect(card.textContent).toContain('Ücretsiz dene');
        });
        expect(root().querySelector('[aria-label="Ödeme dönemi"]')).toBeNull();
        expect(root().querySelector('table.public-plan-compare thead')?.textContent).not.toMatch(/₺|KDV|bize yazın/);
        expect(root().textContent).not.toContain(PRICING_ON_REQUEST_TEXT);
        expect(pricing.offers).toBeUndefined();
        expect(description).not.toMatch(/aylık ya da yıllık ödeme|KDV/);
        expect(description).toContain('Fiyatlar yakında');
        expect(priceAnswer).toContain('Ücretli abonelik yakında');
        expect(priceAnswer).not.toMatch(/₺|\d{3,}/);
        expect(priceAnswer).toContain('Şimdilik ödeme alınmıyor');
    });

    it('SSS, ödeme kapalıyken (§7): fiyat ve ödeme soruları "yakında" yanıtıyla, sayı yazmaz; açıkken liste aynen döner', () => {
        const prices = publicFaqsOf(PUBLIC_PACKAGES_FAQ_CATEGORY_ID);
        const soon = publicFaqsForPayments(prices, true);
        const answer = (question: string) => soon.find((f) => f.question === question)?.answer ?? '';

        expect(publicFaqsForPayments(prices, false)).toBe(prices);
        expect(soon.map((f) => f.question)).toEqual(prices.map((f) => f.question));
        for (const question of ['Fiyat ne kadar?', 'Fiyatlara KDV dahil mi?', 'Yıllık ödeme var mı?', 'Paketimi sonradan değiştirebilir miyim?', 'Fatura kesiliyor mu?']) {
            expect(answer(question), question).not.toBe(prices.find((f) => f.question === question)?.answer);
            expect(answer(question), question).not.toMatch(/₺|\d{3,}/);
        }
        expect(answer('Yıllık ödeme var mı?')).not.toMatch(/hediye|kalan günleri/);
        expect(answer('Fatura kesiliyor mu?')).toContain('e-Fatura');
        expect(answer('Deneme nasıl işliyor?')).toBe(prices.find((f) => f.question === 'Deneme nasıl işliyor?')?.answer);
    });

    it('sss: kategori sekmeleri; seçilen kategorinin soruları görünür', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.faq);
        harness.detectChanges();

        expect(texts('[role="tab"]')).toEqual(PUBLIC_FAQ_CATEGORIES.map((c) => c.label));
        expect(texts('[role="tabpanel"] h3')).toEqual(PUBLIC_FAQ_CATEGORIES[0].items.map((i) => i.question));

        root().querySelectorAll<HTMLButtonElement>('[role="tab"]')[1].click();
        harness.detectChanges();

        expect(texts('[role="tabpanel"] h3')).toEqual(PUBLIC_FAQ_CATEGORIES[1].items.map((i) => i.question));
    });

    it('ana sayfa SSS listesi tek kaynaktan (6–8 soru) gelir', () => {
        expect(PUBLIC_HOME_FAQS.length).toBeGreaterThanOrEqual(6);
        expect(PUBLIC_HOME_FAQS.length).toBeLessThanOrEqual(8);
    });

    it('iletişim: demo formu, deneme kartı ve yalnız girilmiş satırlarla iletişim kartı (e-posta mailto bağlantısı)', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.contact);
        harness.detectChanges();

        expect(text('#contact-card-title')).toBe('İletişim bilgileri');
        expect(texts('section[aria-labelledby="contact-card-title"] dt')).toEqual(PUBLIC_CONTACT_CARD_ROWS.map((r) => r.label));
        expect(root().querySelector(`section[aria-labelledby="contact-card-title"] a[href="mailto:${PUBLIC_CONTACT_EMAIL}"]`)?.textContent?.trim()).toBe(PUBLIC_CONTACT_EMAIL!);
        const whatsapp = root().querySelector<HTMLAnchorElement>('section[aria-labelledby="contact-card-title"] a[href="https://wa.me/905439580091"]');

        expect(whatsapp?.textContent?.trim()).toBe('0543 958 00 91');
        expect(whatsapp?.getAttribute('target')).toBe('_blank');
        expect(whatsapp?.getAttribute('rel')).toContain('noopener');
        expect(text('#demo-request-title')).toBe('Canlı demo isteyin');
        expect(root().querySelector('section[aria-labelledby="demo-request-title"] form')).not.toBeNull();
        expect(text('#contact-try-title')).toBe('Kendi verinizle deneyin');
        expect(root().querySelector('section[aria-labelledby="contact-try-title"] a[href="/auth/signup"]')).not.toBeNull();
    });
});

/** Ana sayfa omurgası (tasarım belgesi 5.1). */
describe('Ana sayfa (PublicHomePage)', () => {
    let harness: RouterTestingHarness;

    beforeEach(async () => {
        TestBed.configureTestingModule({
            providers: [provideRouter(appRoutes), provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }]
        });
        harness = await RouterTestingHarness.create();
        await harness.navigateByUrl(PUBLIC_PATHS.home);
        harness.detectChanges();
    });

    const root = (): HTMLElement => harness.fixture.nativeElement as HTMLElement;
    const texts = (selector: string): string[] => Array.from(root().querySelectorAll(selector)).map((el) => (el.textContent ?? '').trim());

    it('bölümler sırayla: kime göre, akış, Türkiye, güvenlik, yapay zekâ, klinik web sitesi, geçiş, paketler, SSS, çağrı', () => {
        expect(texts('main section h2')).toEqual([
            'Kime göre?',
            'Bir günün akışı',
            "Türkiye'ye özgü",
            'Kayıtlarınız güvende ve dürüst',
            PUBLIC_AI_SECTION.title,
            PUBLIC_SITE_SHOWCASE.homeTitle,
            'Eski programdan kayıtlarınızla geçin',
            'Paketler',
            'Sık sorulan sorular',
            '14 gün ücretsiz deneyin'
        ]);
    });

    it('yapay zekâ yardımcısı: beş işlev, taslak ve hekim onayı kuralı, klinik yöneticisi açar; şirket adı ve ses-yazı yok', () => {
        const section = root().querySelector('section[aria-labelledby="public-home-ai-title"]')!;
        const body = section.textContent ?? '';

        expect(Array.from(section.querySelectorAll('[data-ai-features] strong')).map((el) => el.textContent?.trim())).toEqual(PUBLIC_AI_FEATURES.map((f) => f.title));
        expect(texts('section[aria-labelledby="public-home-ai-title"] [data-ai-rules] li')).toEqual([...PUBLIC_AI_RULES]);
        expect(body).toContain('hekim onaylamadan kayda geçmez');
        expect(body).toContain("klinik yöneticiniz Ayarlar'dan açar");
        expect(body).not.toMatch(/anthropic|openai|sesle yaz|ses kayd|hemen kullan/i);
        expect(section.querySelector('a.public-btn')?.getAttribute('href')).toBe(`${PUBLIC_PATHS.features}#${PUBLIC_AI_SECTION.id}`);
    });

    it('masaüstünde telefon düzeni çizilmez', () => {
        expect(root().querySelector('app-public-home-phone')).toBeNull();
        expect(root().querySelector('[data-home-timeline]')).toBeNull();
    });

    it('klinik web sitesi kısa hali: dört tasarım görseli ve Özellikler bölümüne bağlantı; adım ve sihirbaz ekranı yok', () => {
        const section = root().querySelector<HTMLElement>('section[aria-labelledby="public-home-site-title"]')!;

        expect(Array.from(section.querySelectorAll('[data-site-designs] img')).map((img) => img.getAttribute('src'))).toEqual(PUBLIC_SITE_DESIGNS.map(publicSiteDesignSrc));
        expect(section.querySelector('a.public-btn')?.getAttribute('href')).toBe(`${PUBLIC_PATHS.features}#${PUBLIC_SITE_SHOWCASE.id}`);
        expect(section.querySelector('[data-site-steps]')).toBeNull();
        expect(section.querySelector('figure.public-shot img.public-shot-img--light')).toBeNull();
    });

    it('kahraman: iki düğme (deneme ve demo) ve deneme satırı; sahte önizleme yok', () => {
        const hero = root().querySelector('section[aria-labelledby="public-home-hero-title"]')!;

        expect(hero.querySelector('a[href="/auth/signup"]')?.textContent?.trim()).toBe('Ücretsiz dene');
        expect(hero.querySelector(`a[href="${PUBLIC_PATHS.contact}"]`)?.textContent?.trim()).toBe('Demo iste');
        // Deneme satırı üç hap olarak dizilir; listenin erişilebilir adı satırın tamamı.
        expect(hero.querySelector('ul')?.getAttribute('aria-label')).toBe('14 gün ücretsiz · kart gerekmez · satış görüşmesi yok');
        expect(Array.from(hero.querySelectorAll('ul li')).map((li) => li.textContent?.trim())).toEqual(['14 gün ücretsiz', 'kart gerekmez', 'satış görüşmesi yok']);
        expect(root().textContent).not.toContain('Panel önizleme');
        const shot = hero.querySelector<HTMLImageElement>('figure.public-shot img.public-shot-img--light');

        expect(shot?.alt).toBe(PUBLIC_SCREENSHOTS.bugun.alt);
        expect(shot?.getAttribute('loading')).toBe('eager');
        // Telefon ekranı telefon düzeninin zaman çizgisinde (T-03 B); masaüstü kahramanında yalnız masaüstü ekranı.
        expect(hero.querySelector('[data-hero-phone]')).toBeNull();
    });

    it('kime göre: üç kart, hastane yok (ADR-034)', () => {
        expect(texts('section[aria-labelledby="public-home-audience-title"] h3')).toEqual(PUBLIC_HOME_AUDIENCE.map((a) => a.title));
        expect(root().textContent).not.toMatch(/hastane/i);
    });

    it('günün akışı: dört sekme; sekme değişince ekran görüntüsü değişir', () => {
        const tabs = root().querySelectorAll<HTMLButtonElement>('[aria-label="Günün adımları"] [role="tab"]');

        expect(Array.from(tabs).map((t) => t.querySelectorAll('span')[1].textContent?.trim())).toEqual(PUBLIC_HOME_DAY_FLOW.map((s) => s.title));
        const panelImg = (): HTMLImageElement | null => root().querySelector('[id^="flow-panel-"] img.public-shot-img--light');

        expect(panelImg()?.alt).toBe(PUBLIC_SCREENSHOTS[PUBLIC_HOME_DAY_FLOW[0].screenshot].alt);

        tabs[2].click();
        harness.detectChanges();

        expect(tabs[2].getAttribute('aria-selected')).toBe('true');
        expect(panelImg()?.alt).toBe(PUBLIC_SCREENSHOTS[PUBLIC_HOME_DAY_FLOW[2].screenshot].alt);
    });

    it('paketler bölümü: kartlar paket verisinden; "yakında" ya da yol haritası reklamı yok', () => {
        expect(texts('section[aria-labelledby="public-home-packages-title"] [data-plan] h3')).toEqual([...PRICING_PLAN_DEFS.map((p) => p.title), 'Size özel çözümler']);
        const body = root().textContent ?? '';

        expect(body).not.toMatch(/yakında|yol haritası/i);
        expect(body).not.toContain('mağazada');
        expect(body).not.toContain('mevzuata uygun');
        expect(body).not.toContain('KVKK uyumlu');
        expect(body).not.toContain('Türkiye veri merkezi');
        expect(root().querySelector('table.public-plan-compare')).toBeNull();
        expect(root().querySelector(`section[aria-labelledby="public-home-packages-title"] a[href="${PUBLIC_PATHS.packages}"]`)?.textContent?.trim()).toBe('Paketleri karşılaştırın');
    });

    it('SSS: 6–8 soru, tek kaynaktan; fiyat yanıtı tutar yazmaz, Paketler sayfasına yollar (fiyat backend kataloğunda, WEB-007)', () => {
        const questions = texts('section[aria-labelledby="public-home-faq-title"] h3');
        const answer = PUBLIC_HOME_FAQS.find((f) => f.question === 'Fiyat ne kadar?')?.answer ?? '';

        expect(questions).toEqual(PUBLIC_HOME_FAQS.map((f) => f.question));
        expect(answer).toContain('Paketler sayfasında');
        expect(answer).toContain('fiyatlara KDV eklenir');
        expect(answer).not.toMatch(/₺|\d{3,}/);
        expect(answer).not.toMatch(/pilot/i);
    });

    it('paketler bölümü: aylık fiyat ve kullanıcı sınırı backend kataloğundan', () => {
        flushPlanCatalog(PLAN_CATALOG);
        harness.detectChanges();
        const section = root().querySelector('section[aria-labelledby="public-home-packages-title"]')!;

        expect(section.querySelector('[data-plan="pro"]')?.textContent).toContain('₺1.790');
        expect(section.querySelector('[data-plan="premium"]')?.textContent).toContain('15 kullanıcı');
        expect(section.querySelector('[aria-label="Ödeme dönemi"]')).toBeNull();
    });
});

/** Ana sayfanın telefon düzeni (T-03 B "Günün saatleri"): 768 px altında masaüstü bölümlerinin yerine zaman çizgisi. */
describe('Ana sayfa telefon düzeni (T-03 B)', () => {
    let harness: RouterTestingHarness;

    beforeEach(async () => {
        vi.spyOn(window, 'matchMedia').mockImplementation(
            (query: string) => ({ matches: query === PUBLIC_PHONE_MEDIA_QUERY, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList
        );
        TestBed.configureTestingModule({
            providers: [provideRouter(appRoutes), provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }]
        });
        harness = await RouterTestingHarness.create();
        await harness.navigateByUrl(PUBLIC_PATHS.home);
        harness.detectChanges();
    });

    afterEach(() => vi.restoreAllMocks());

    const root = (): HTMLElement => harness.fixture.nativeElement as HTMLElement;
    const texts = (selector: string): string[] => Array.from(root().querySelectorAll(selector)).map((el) => (el.textContent ?? '').trim());

    it('bölümler sırayla: akış (yapay zekâ, defterler, güvenlik çizgide), kime göre, klinik web sitesi, geçiş, paketler, SSS, çağrı; masaüstü sekmeleri yok', () => {
        expect(texts('h1')).toEqual([`${PUBLIC_HOME_HERO.title} ${PUBLIC_HOME_HERO.marker}`]);
        expect(texts('main section h2')).toEqual([
            PUBLIC_HOME_SECTIONS.flow.title,
            PUBLIC_AI_SECTION.homeTitle,
            PUBLIC_HOME_SECTIONS.turkey.title,
            PUBLIC_HOME_SECTIONS.safety.title,
            PUBLIC_HOME_SECTIONS.audience.title,
            PUBLIC_SITE_SHOWCASE.homeTitle,
            'Eski programdan kayıtlarınızla geçin',
            'Paketler',
            'Sık sorulan sorular',
            '14 gün ücretsiz deneyin'
        ]);
        expect(root().querySelector('[role="tab"]')).toBeNull();
    });

    it('kahraman: durum çipi, iki düğme, üç deneme tiki ve tek kartta güven listesi; ürün görseli yok', () => {
        const hero = root().querySelector('section[aria-labelledby="public-home-hero-title"]')!;

        expect(hero.querySelector('.ps-ph-clock')?.textContent?.trim()).toBe(PUBLIC_HOME_PHONE_HERO_CHIP);
        expect(hero.querySelector('a[href="/auth/signup"]')?.textContent?.trim()).toBe('Ücretsiz dene');
        expect(hero.querySelector(`a[href="${PUBLIC_PATHS.contact}"]`)?.textContent?.trim()).toBe('Demo iste');
        expect(Array.from(hero.querySelectorAll('.ps-ph-ticks li')).map((li) => li.textContent?.trim())).toEqual(['14 gün ücretsiz', 'kart gerekmez', 'satış görüşmesi yok']);
        expect(Array.from(hero.querySelectorAll('.ps-ph-trust li')).map((li) => li.textContent?.trim())).toEqual(PUBLIC_HOME_TRUST.map((t) => t.text));
        expect(hero.querySelector('img')).toBeNull();
    });

    it('zaman çizgisi: dört adım saatiyle, aralarında saatsiz duraklar; her adımın görseli gün akışı tablosundan', () => {
        expect(texts('[data-home-timeline] > li > .ps-ph-time')).toEqual([
            ...PUBLIC_HOME_DAY_FLOW.slice(0, 2).map((s) => s.time),
            PUBLIC_AI_SECTION.timelineMark,
            PUBLIC_HOME_DAY_FLOW[2].time,
            PUBLIC_HOME_TIMELINE_MARKS.turkey,
            PUBLIC_HOME_TIMELINE_MARKS.safety,
            PUBLIC_HOME_DAY_FLOW[3].time
        ]);

        for (const step of PUBLIC_HOME_DAY_FLOW) {
            const item = root().querySelector(`[data-home-timeline] > li[data-step="${step.id}"]`)!;
            const visual = PUBLIC_HOME_TIMELINE_VISUALS[step.id];

            expect(item.querySelector('h3')?.textContent?.trim()).toBe(step.title);
            expect(item.querySelector<HTMLImageElement>('img.public-shot-img--light')?.alt).toBe(PUBLIC_SCREENSHOTS[visual.shot].alt);
            expect(item.querySelector(visual.device ? '.ps-ph-device' : '.ps-ph-shot')).not.toBeNull();
        }
    });

    it('yapay zekâ durağı: beş işlev tek sütun satırda, kurallar ve Özellikler bağlantısı', () => {
        const stop = root().querySelector('[data-home-timeline] > li[data-step="yapay-zeka"]')!;

        expect(Array.from(stop.querySelectorAll('.ps-ph-rows strong')).map((el) => el.textContent?.trim())).toEqual(PUBLIC_AI_FEATURES.map((f) => f.title));
        expect(Array.from(stop.querySelectorAll('[data-ai-rules] li')).map((el) => el.textContent?.trim())).toEqual([...PUBLIC_AI_RULES]);
        expect(stop.querySelector('a')?.getAttribute('href')).toBe(`${PUBLIC_PATHS.features}#${PUBLIC_AI_SECTION.id}`);
    });

    it('defterler ve KVKK: satırlar tek sütun (ad üstte, ne zaman dolduğu altta), danışman notu ve sayfa bağlantısı', () => {
        const stop = root().querySelector('[data-home-timeline] > li[data-step="defterler"]')!;

        expect(Array.from(stop.querySelectorAll('.ps-ph-rows strong')).map((el) => el.textContent?.trim())).toEqual(
            expect.arrayContaining(PUBLIC_REGISTERS.map((r) => r.name))
        );
        expect(Array.from(stop.querySelectorAll('.ps-ph-rows span')).map((el) => el.textContent?.trim())).toEqual(expect.arrayContaining(PUBLIC_REGISTERS.map((r) => r.fills)));
        expect(stop.querySelector(`a[href="${PUBLIC_PATHS.registersAndKvkk}"]`)?.textContent?.trim()).toBe(PUBLIC_HOME_SECTIONS.turkey.link);
    });

    it('klinik web sitesi bölümü canlıdaki düzende (karar bekliyor): dört tasarım görseli ve Özellikler bağlantısı', () => {
        const section = root().querySelector<HTMLElement>('section[aria-labelledby="public-home-site-title"]')!;

        expect(Array.from(section.querySelectorAll('[data-site-designs] img')).map((img) => img.getAttribute('src'))).toEqual(PUBLIC_SITE_DESIGNS.map(publicSiteDesignSrc));
        expect(section.querySelector('a.public-btn')?.getAttribute('href')).toBe(`${PUBLIC_PATHS.features}#${PUBLIC_SITE_SHOWCASE.id}`);
    });

    it('kime göre çizgiden sonra; geçiş yalnız aktarılanları sayar, paket kartları ortak bileşenden', () => {
        expect(texts('section[aria-labelledby="public-home-audience-title"] h3')).toEqual(PUBLIC_HOME_AUDIENCE.map((a) => a.title));
        expect(texts('[data-migration-included] li')).toEqual(PUBLIC_MIGRATION_INCLUDED);
        expect(texts('section[aria-labelledby="public-home-packages-title"] [data-plan] h3')).toEqual([...PRICING_PLAN_DEFS.map((p) => p.title), 'Size özel çözümler']);
    });
});

/** WEB-003: sabit canonical, OG/Twitter, FAQPage JSON-LD. */
describe('Tanıtım SEO (WEB-003)', () => {
    let harness: RouterTestingHarness;

    beforeEach(async () => {
        TestBed.configureTestingModule({
            providers: [provideRouter(appRoutes), provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }]
        });
        harness = await RouterTestingHarness.create();
    });

    const head = (): HTMLHeadElement => document.head;

    it('canonical sabit https://www.vetinity.com + yol (origin değil); og:url aynı', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.packages);

        expect(head().querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${PUBLIC_SITE_ORIGIN}${PUBLIC_PATHS.packages}`);
        expect(head().querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(`${PUBLIC_SITE_ORIGIN}${PUBLIC_PATHS.packages}`);
        expect(head().querySelector('link[rel="canonical"]')?.getAttribute('href')).not.toContain(window.location.origin);
    });

    it('og:image mutlak adres (JPEG, SVG değil) ve twitter kartı summary_large_image', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.home);

        expect(PUBLIC_OG_IMAGE_PATH).toMatch(/\.jpg$/);

        expect(head().querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(`${PUBLIC_SITE_ORIGIN}${PUBLIC_OG_IMAGE_PATH}`);
        expect(head().querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary_large_image');
    });

    it('ana sayfa FAQPage JSON-LD yazar (SSS ile aynı sorular), sayfadan ayrılınca kaldırır', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.home);

        const script = head().querySelector('script[type="application/ld+json"][data-public-json-ld="home-faq"]');

        expect(script).not.toBeNull();
        const data = JSON.parse(script!.textContent ?? '{}');

        expect(data['@type']).toBe('FAQPage');
        expect(data.mainEntity.map((q: {
            name: string;
        }) => q.name)).toEqual(PUBLIC_HOME_FAQS.map((f) => f.question));

        await harness.navigateByUrl(PUBLIC_PATHS.about);

        expect(head().querySelector('script[data-public-json-ld="home-faq"]')).toBeNull();
    });

    it('ana sayfa Organization JSON-LD yazar (ad, sabit canlı kök, PNG logo, iletişim e-postası), sayfadan ayrılınca kaldırır', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.home);

        const data = JSON.parse(head().querySelector('script[type="application/ld+json"][data-public-json-ld="home-organization"]')?.textContent ?? '{}');

        expect(data['@type']).toBe('Organization');
        expect(data.name).toBe('Vetinity');
        expect(data.url).toBe(`${PUBLIC_SITE_ORIGIN}/`);
        expect(data.logo).toBe(`${PUBLIC_SITE_ORIGIN}${PUBLIC_LOGO_PATH}`);
        expect(data.logo).toMatch(/\.png$/);
        expect(data.contactPoint).toEqual([{ '@type': 'ContactPoint', contactType: 'customer support', availableLanguage: 'Turkish', email: PUBLIC_CONTACT_EMAIL }]);

        await harness.navigateByUrl(PUBLIC_PATHS.faq);

        expect(head().querySelector('script[data-public-json-ld="home-organization"]')).toBeNull();
    });

    it('Organization verisinde değeri olmayan iletişim kanalı yazılmaz; hiç kanal yoksa contactPoint yok', () => {
        expect(publicOrganizationJsonLd(null, '+90 212 000 00 00')['contactPoint']).toEqual([{ '@type': 'ContactPoint', contactType: 'customer support', availableLanguage: 'Turkish', telephone: '+90 212 000 00 00' }]);
        expect(publicOrganizationJsonLd(null, null)).not.toHaveProperty('contactPoint');
    });

    it('SSS sayfası FAQPage JSON-LD yazar; ana sayfa ve paketler sayfasında işaretlenen sorular tekrarlanmaz', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.faq);

        const data = JSON.parse(head().querySelector('script[type="application/ld+json"][data-public-json-ld="faq-page"]')?.textContent ?? '{}');
        const names: string[] = data.mainEntity.map((q: { name: string }) => q.name);
        const markedElsewhere = new Set([...PUBLIC_HOME_FAQS, ...publicFaqsOf(PUBLIC_PACKAGES_FAQ_CATEGORY_ID)].map((f) => f.question));
        const all = PUBLIC_FAQ_CATEGORIES.flatMap((c) => c.items.map((i) => i.question));

        expect(data['@type']).toBe('FAQPage');
        expect(names.length).toBeGreaterThan(0);
        expect(names.filter((n) => markedElsewhere.has(n))).toEqual([]);
        expect(names).toEqual(all.filter((q) => !markedElsewhere.has(q)));

        await harness.navigateByUrl(PUBLIC_PATHS.home);

        expect(head().querySelector('script[data-public-json-ld="faq-page"]')).toBeNull();
    });

    it('tanıtım sayfaları robots noindex taşımaz (staging bayrağı kapalı)', async () => {
        await harness.navigateByUrl(PUBLIC_PATHS.features);

        expect(head().querySelector('meta[name="robots"]')).toBeNull();
    });
});
