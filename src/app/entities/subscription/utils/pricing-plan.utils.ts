/**
 * Paketler — paket metni (ad, açıklama, özellik tablosu; ADR-035) ve fiyat görünümü. Tanıtım `/paketler`, ana sayfa, SSS,
 * SEO/JSON-LD, kayıt `?plan=` ve panel abonelik kartı buradan beslenir. Sayılar burada YOK (WEB-007): fiyat, yıllık kural ve
 * kullanıcı sınırı backend'den gelir (`GET /api/v1/public/subscription-plans`, panelde `subscription-summary`); checkout aynı
 * kuraldan çektiği için sitedeki fiyat ile çekilen tutar ayrışmaz. Klinik sınırı backend'de yok, gösterilmez.
 */

/** URL query `plan=` değeri (küçük harf). */
export type PricingPlanSlug = 'basic' | 'pro' | 'premium';

/** Backend `planCode` (SubscriptionPlanCatalog). */
export type PricingPlanApiCode = 'Basic' | 'Pro' | 'Premium';

export interface PricingPlanDef {
    readonly slug: PricingPlanSlug;
    readonly apiCode: PricingPlanApiCode;
    readonly title: string;
    /** Kimin için, kısa ad öbeği (kayıt sayfası; paket kartında "Kimin için" satırı). */
    readonly description: string;
    /** "Önerilen" etiketi (en çok bir paket; tasarım belgesi 5.5 orta kart). */
    readonly recommended: boolean;
    readonly trialDays: number;
}

/** Fiyatların vergi durumu cümle içinde (ADR-035: KDV hariç; backend `vatIncluded: false`); SSS cevabı. */
export const PRICING_VAT_NOTE = 'KDV hariç';

/** Fiyatın yanındaki vergi eki: "₺890 + KDV / ay" (2026-11-25 kullanıcı kararı: ayrı "KDV hariç" cümlesi yok). */
export const PRICING_VAT_SUFFIX = '+ KDV';

/** Ücretsiz deneme süresi (gün); backend `SubscriptionTrialDefaults.TrialDays` ile aynı. Paket kartları ve kullanım şartları buradan okur. */
export const PRICING_TRIAL_DAYS = 14;

/** VERİ — paket metni (ADR-035 tablosu). Fiyat ve sınır backend'den. */
export const PRICING_PLAN_DEFS: readonly PricingPlanDef[] = [
    {
        slug: 'basic',
        apiCode: 'Basic',
        title: 'Temel',
        description: 'Tek şubeli, küçük ekipli klinik',
        recommended: false,
        trialDays: PRICING_TRIAL_DAYS
    },
    {
        slug: 'pro',
        apiCode: 'Pro',
        title: 'Profesyonel',
        description: 'Tek şubeli, ekibi büyüyen klinik',
        recommended: true,
        trialDays: PRICING_TRIAL_DAYS
    },
    {
        slug: 'premium',
        apiCode: 'Premium',
        title: 'Kurumsal',
        description: 'Birden çok şubesi ya da büyük ekibi olan klinik',
        recommended: false,
        trialDays: PRICING_TRIAL_DAYS
    }
];

/**
 * Dördüncü kart "Size özel çözümler" (2026-11-25 kullanıcı kararı): abonelik paketi değildir; fiyatı ve ödemesi yok, "Teklif alın"
 * Vetinity'nin WhatsApp destek hattına, ikinci bağlantı e-postaya gider. Kurumsal'daki "Size özel geliştirmeler" satırı ayrıdır.
 */
export const PRICING_CUSTOM_SOLUTIONS = {
    title: 'Size özel çözümler',
    lead: "Kurumsal'daki her şey, artı:",
    items: ['Özel entegrasyonlar (cihaz, laboratuvar)', 'Yerinde kurulum ve ekip eğitimi', 'Özel sözleşme ve ödeme koşulları'],
    /** WhatsApp sohbetinin hazır ilk mesajı. */
    whatsAppText: 'Merhaba, Vetinity için size özel çözüm teklifi almak istiyorum.',
    emailSubject: 'Size özel çözümler teklifi'
} as const;

/**
 * "Size özel çözümler" kimin için: en büyük paketin kullanıcı sınırını aşan ekip ya da çok şube. Sınır backend kataloğundan
 * (Kurumsal `maxUsers` 15 → "16 ve üzeri kullanıcı"); katalog yoksa sayı yazılmaz.
 */
export function customSolutionsAudience(state: PricingCatalogState, plans: readonly PricingPlanDef[] = PRICING_PLAN_DEFS): string {
    const largest = plans[plans.length - 1];
    const maxUsers = largest ? planOffer(state, largest)?.maxUsers : null;
    const users = maxUsers != null ? `${maxUsers + 1} ve üzeri kullanıcı` : `${largest?.title ?? 'En büyük paket'}'ın kullanıcı sınırını aşan ekip`;

    return `${users} ya da çok şube: zincir klinik`;
}

/** Backend paket kataloğundan bir paketin sayıları (TL; fiyat yapılandırılmamışsa `null`). */
export interface PricingPlanOffer {
    readonly apiCode: string;
    readonly maxUsers: number | null;
    readonly monthlyPriceTry: number | null;
    readonly yearlyPriceTry: number | null;
    /** Klinik başına aylık yapay zekâ kredisi (ADR-044 madde 5); katalog vermezse `null`. */
    readonly monthlyAiCredits: number | null;
}

/** Backend paket kataloğu (`PublicSubscriptionPlanCatalogDto`). */
export interface PricingCatalog {
    readonly vatIncluded: boolean;
    /** Yıllık ödemede ücretlendirilen ay (bugün 10: "2 ay hediye"; ADR-037). */
    readonly yearlyBilledMonths: number;
    /** Ücretli abonelik açık mı (backend `paymentsEnabled`); kapalıyken fiyat yerine "Fiyatlar yakında" (`pricesComingSoon`). */
    readonly paymentsEnabled: boolean;
    readonly plans: readonly PricingPlanOffer[];
}

/** Sayfadaki katalog durumu: yükleniyor, geldi ya da alınamadı (alınamazsa tutar yazılmaz, "Fiyat için bize yazın"). */
export type PricingCatalogState = { readonly status: 'loading' } | { readonly status: 'ready'; readonly catalog: PricingCatalog } | { readonly status: 'error' };

/**
 * Ödeme şalteri (backend `Billing:PaymentsEnabled`, paket kataloğu sözleşmesi §7) yanıttan görünüme: alan gelmezse açık sayılır
 * (geriye uyum). Tanıtım kataloğu ve panel abonelik özeti aynı kuralı kullanır.
 */
export function paymentsEnabledFromDto(value: boolean | null | undefined): boolean {
    return value !== false;
}

/**
 * Ücretli abonelik henüz açılmadı: fiyat, dönem seçimi ve ödeme eylemleri yerine "yakında" yazılır. Kaynak tanıtım kataloğu ya da
 * panel abonelik özetidir; kaynak yoksa (yükleniyor, alınamadı) `false`, yani bugünkü görünüm kalır. Kural yalnız burada.
 */
export function paymentsComingSoon(source: { readonly paymentsEnabled: boolean } | null | undefined): boolean {
    return source?.paymentsEnabled === false;
}

/** Tanıtım sayfasındaki katalog durumundan {@link paymentsComingSoon}. */
export function pricesComingSoon(state: PricingCatalogState): boolean {
    return paymentsComingSoon(state.status === 'ready' ? state.catalog : null);
}

/** Ödeme kapalıyken tutar yerine yazılan kısa metin (tanıtım paket kartları). */
export const PRICING_COMING_SOON_TEXT = 'Fiyatlar yakında';

/** Katalogda paketin sayıları; paket katalogda yoksa `null`. */
export function catalogOffer(catalog: PricingCatalog, def: PricingPlanDef): PricingPlanOffer | null {
    return catalog.plans.find((p) => p.apiCode.toLowerCase() === def.apiCode.toLowerCase()) ?? null;
}

/** Sayfadaki katalog durumundan paketin sayıları; katalog henüz yoksa ya da alınamadıysa `null`. */
export function planOffer(state: PricingCatalogState, def: PricingPlanDef): PricingPlanOffer | null {
    return state.status === 'ready' ? catalogOffer(state.catalog, def) : null;
}

/** Karşılaştırma hücresi: `true` var, `false` yok, metin kısa değer (örn. "E-posta"); `null` gösterilmez. */
export type PricingFeatureCell = boolean | string | null;

/** Metinde adıyla anılan satırlar (SSS, Özellikler kartları): hangi pakette olduğu satırdan okunur, metne kopyalanmaz. */
export type PricingFeatureKey =
    | 'multiClinic'
    | 'clinicSite'
    | 'vetFinder'
    | 'onlineBooking'
    | 'reminderReplies'
    | 'followUpDebtReminders'
    | 'noReturnReminder'
    | 'waitlist'
    | 'vaccinationWizard'
    | 'mobileBarcode'
    | 'cashManagement'
    | 'eDocuments'
    | 'advancedReports'
    | 'clinicsOverview'
    | 'externalApi'
    | 'freeMigrationSupport'
    | 'dataExport'
    | 'ownerPortal'
    | 'hbsLists';

export interface PricingFeatureRowDef {
    readonly group: string;
    readonly label: string;
    /** Satırın altındaki kısa açıklama. */
    readonly detail?: string;
    readonly key?: PricingFeatureKey;
    /** Satır adının yanında kısa etiket (TIER-023; ör. yapay zekâ çalışınca "Eklenti gerekir"). Tabloda ve kartta görünür. */
    readonly badge?: string;
    readonly plans: Readonly<Record<PricingPlanSlug, PricingFeatureCell>>;
}

const ALL: Readonly<Record<PricingPlanSlug, PricingFeatureCell>> = { basic: true, pro: true, premium: true };
/**
 * Profesyonel ve Kurumsal (TIER-003, 004, 008, 018; ADR-035). Portal 2026-11-16'dan, kamerayla barkod 2026-11-23'ten, aşı sihirbazı ile
 * kontrol ve borç hatırlatıcısı 2026-12-06'dan beri tüm paketlerde; hatırlatıcıdan yalnız ticari ileti olanı ("uzun süredir gelmeyen") burada.
 */
const PRO_AND_UP: Readonly<Record<PricingPlanSlug, PricingFeatureCell>> = { basic: false, pro: true, premium: true };
const PREMIUM_ONLY: Readonly<Record<PricingPlanSlug, PricingFeatureCell>> = { basic: false, pro: false, premium: true };

/**
 * VERİ — özellik × paket (ADR-035 tablosu ve notları). Yasal kayıt defterleri ve KVKK araçları hiçbir pakette kilitlenmez;
 * fark kullanıcı sayısı ve üst paketlere eklenen işlerdir (Temel kısılmaz). Satır yalnız çalışan ve panelden erişilen özellik
 * için yazılır (kodda doğrulanır, backlog'dan değil). Söylenmeyecek iddialar: ADR-034 karar 6; canlıya çıkışta eklenen
 * satırlar kullanıcı kararı (2026-11-09).
 */
export const PRICING_FEATURE_ROWS: readonly PricingFeatureRowDef[] = [
    { group: 'Klinik', label: 'Bugün ekranı ve geliş takibi', detail: 'Randevulu ve randevusuz geliş, bekleme, acil işareti', plans: ALL },
    { group: 'Klinik', label: 'Randevu listesi ve takvimi', plans: ALL },
    { group: 'Klinik', label: 'Bekleme listesi', detail: 'İptal olan saat için sıradaki uygun kişiye e-postayla teklif', key: 'waitlist', plans: PRO_AND_UP },
    { group: 'Klinik', label: 'Müşteri ve hasta kartı', detail: 'Hastanın geçmişi zaman çizelgesinde', plans: ALL },
    { group: 'Klinik', label: 'Muayene kaydı', detail: 'Kesinleşince kilitlenir; düzeltme gerekçeli ek notla', plans: ALL },
    { group: 'Klinik', label: 'Muayene şablonları ve metin parçaları', detail: 'Tanı ve şikâyet sözlüğüyle', plans: ALL },
    { group: 'Klinik', label: 'Doz hesaplayıcı', detail: 'Kilo ve doz/kg ile toplam doz ve hacim', plans: ALL },
    { group: 'Klinik', label: 'Aşı takibi', plans: ALL },
    { group: 'Klinik', label: 'Otomatik aşı sihirbazı', detail: 'Kliniğinizin aşı takviminden kalan dozlar önerilir; hekim onaylar', key: 'vaccinationWizard', plans: ALL },
    { group: 'Klinik', label: 'Reçete', plans: ALL },
    { group: 'Klinik', label: 'Tedavi ve uygulama kaydı', plans: ALL },
    { group: 'Klinik', label: 'Tedavi paketi', detail: 'Şablondan tek ücretle uygulanır', plans: ALL },
    { group: 'Klinik', label: 'Laboratuvar istemi ve sonucu', plans: ALL },
    { group: 'Klinik', label: 'Görüntüleme kaydı', plans: ALL },
    { group: 'Klinik', label: 'Yatış takibi ve bakım talimatları', plans: ALL },
    {
        group: 'Kayıt ve KVKK',
        label: 'Kayıt defterleri ve Aşı Bilgi Raporu',
        detail: 'Muayene, reçete, aşı, ilaç, narkotik ve psikotropik; yazdırma ve dışa aktarma',
        plans: ALL
    },
    { group: 'Kayıt ve KVKK', label: 'HBS takip listeleri', detail: "HBS'e girilmemiş reçete ve aşılar; giriş klinikçe yapılır", key: 'hbsLists', plans: ALL },
    { group: 'Kayıt ve KVKK', label: 'Aydınlatma metni ve açık rıza formu', detail: 'Klinik başına, yazdırılabilir; rıza kaydı ve metin sürümü', plans: ALL },
    { group: 'Kayıt ve KVKK', label: 'Müşteri veri kopyası', plans: ALL },
    { group: 'Kayıt ve KVKK', label: 'Tüm verinizi dışa aktarma', detail: 'Kurumun tüm kayıtları tek ZIP paketinde, her tablo ayrı CSV', key: 'dataExport', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'Ücret ve tahsilat', detail: 'Nakit, kart ya da havale kaydı', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'e-Fatura, e-Arşiv ve e-SMM', detail: 'Kendi e-belge sağlayıcı hesabınızla; tek tıkla ya da ödemede otomatik', key: 'eDocuments', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'Ücret bekleyen kalemler', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'Bakiye, borç raporu ve müşteri kredisi', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'Gün sonu raporu', plans: ALL },
    {
        group: 'Muhasebe ve stok',
        label: 'Çoklu kasa ve kasa yönetimi',
        detail: 'Kasa giriş ve çıkışı, kasalar arası aktarım, kasa bazında sayım ve rapor',
        key: 'cashManagement',
        plans: PRO_AND_UP
    },
    { group: 'Muhasebe ve stok', label: 'Ürün ve stok takibi', detail: 'Düşük ve süresi geçmiş stok görünür', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'Mal kabul, parti ve son kullanma tarihi', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'Kamerayla barkod okutma', detail: 'Telefon kamerasıyla mal kabulde, satışta ve ürün aramasında', key: 'mobileBarcode', plans: ALL },
    { group: 'Muhasebe ve stok', label: 'Muayenesiz doğrudan satış', plans: ALL },
    { group: 'Web sitesi ve randevu', label: 'Klinik web sitesi', detail: 'Panelden kendiniz yaparsınız: dört hazır tasarım, sihirbazla çok sayfalı site, yayından önce önizleme', key: 'clinicSite', plans: ALL },
    { group: 'Web sitesi ve randevu', label: "Veteriner bul'da listelenme", detail: 'İl ve ilçeye göre; isteğe bağlı ve ücretsiz', key: 'vetFinder', plans: ALL },
    {
        group: 'Web sitesi ve randevu',
        label: 'Online randevu ve en yakın müsait saat',
        detail: 'Sitenizden ve kliniğe özel bağlantıdan talep; onayı klinik verir',
        key: 'onlineBooking',
        plans: ALL
    },
    { group: 'Hasta sahibi', label: 'E-posta ile aşı ve randevu hatırlatması', plans: ALL },
    { group: 'Hasta sahibi', label: 'Hatırlatmada onayla / iptal et, takvime ekle', detail: 'Hasta sahibi e-postadaki bağlantıyla yanıtlar', key: 'reminderReplies', plans: ALL },
    {
        group: 'Hasta sahibi',
        label: 'Kontrol ve borç hatırlatıcısı',
        detail: 'Kontrol muayenesi ve ödenmemiş bakiye için hasta sahibine kendiliğinden e-posta',
        key: 'followUpDebtReminders',
        plans: ALL
    },
    {
        group: 'Hasta sahibi',
        label: 'Uzun süredir gelmeyen hasta hatırlatıcısı',
        detail: 'Ticari iletidir: kliniğin İYS kaydı ve hasta sahibinin onayı gerekir',
        key: 'noReturnReminder',
        plans: PRO_AND_UP
    },
    { group: 'Hasta sahibi', label: 'Hasta sahibi portalı', detail: 'Aşı, randevu, bakiye, veri talebi; telefonda ana ekrana eklenebilir', key: 'ownerPortal', plans: ALL },
    { group: 'Hasta sahibi', label: 'Portaldan randevu talebi', detail: 'Kendi hayvanını seçerek', plans: ALL },
    { group: 'Yönetim', label: 'Raporlar', detail: 'Randevu, muayene, aşı, ödeme, borç ve işletme performansı', plans: ALL },
    { group: 'Yönetim', label: 'Gelişmiş raporlar', detail: 'Hekim, hizmet ve tür kırılımları; önceki dönemle', key: 'advancedReports', plans: PRO_AND_UP },
    { group: 'Yönetim', label: 'Klinikler özeti', detail: 'Tüm kliniklerin ciro, tahsilat ve iş yükü tek tabloda', key: 'clinicsOverview', plans: PREMIUM_ONLY },
    { group: 'Yönetim', label: 'Eski sistemden veri aktarımı', detail: 'Excel veya CSV ile müşteri, hasta, aşı ve muayene geçmişi, açık bakiye, randevu ve ürün kartları', plans: ALL },
    { group: 'Yönetim', label: 'Rol bazlı yetki', plans: ALL },
    { group: 'Yönetim', label: 'Denetim kaydı', detail: 'Kayıt geçmişi: kim, ne zaman', plans: ALL },
    { group: 'Yönetim', label: 'Çok klinik yönetimi ve klinikler arası yetki', key: 'multiClinic', plans: PREMIUM_ONLY },
    { group: 'Yönetim', label: 'API erişimi', detail: 'Müşteri, hasta, randevu ve aşı listeleri salt okunur', key: 'externalApi', plans: PREMIUM_ONLY },
    { group: 'Destek', label: 'Destek', plans: { basic: 'E-posta ve WhatsApp', pro: 'E-posta ve WhatsApp, öncelikli', premium: 'E-posta, WhatsApp ve telefon, öncelikli' } },
    {
        group: 'Destek',
        label: 'Ücretsiz geçiş desteği',
        detail: 'Veri aktarımında yardım ve 1 saatlik kurulum görüşmesi',
        key: 'freeMigrationSupport',
        plans: ALL
    },
    { group: 'Destek', label: 'Size özel geliştirmeler', detail: 'İş akışınıza göre ekran, rapor ve çıktı düzenlemeleri; Vetinity içinde', plans: PREMIUM_ONLY }
];

/**
 * Yapay zekâ kredisi satırı (ADR-044): değerler backend kataloğundan (`monthlyAiCredits`), burada sayı yok. Kredisi 0 olan paket
 * "yok" hücresi alır; katalog yokken hücreler `null` kalır ve satır tabloya girmez (`decidedFeatureRows`).
 */
export const PRICING_AI_CREDITS_ROW = {
    group: 'Yapay zekâ',
    label: 'Yapay zekâ kredisi (aylık)',
    detail: 'Klinik yöneticisi açar; öneriler taslaktır, hekim onaylar'
} as const;

const formatCount = (value: number): string => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(value);

/** Özellik tablosu + katalogdan gelen yapay zekâ kredisi satırı (Destek grubundan önce). */
export function pricingFeatureRowsWithCatalog(state: PricingCatalogState, rows: readonly PricingFeatureRowDef[] = PRICING_FEATURE_ROWS): readonly PricingFeatureRowDef[] {
    const cell = (def: PricingPlanDef): PricingFeatureCell => {
        const credits = planOffer(state, def)?.monthlyAiCredits ?? null;

        return credits == null ? null : credits > 0 ? formatCount(credits) : false;
    };

    const aiRow: PricingFeatureRowDef = {
        ...PRICING_AI_CREDITS_ROW,
        plans: Object.fromEntries(PRICING_PLAN_DEFS.map((def) => [def.slug, cell(def)])) as Record<PricingPlanSlug, PricingFeatureCell>
    };
    const supportAt = rows.findIndex((row) => row.group === 'Destek');
    const at = supportAt < 0 ? rows.length : supportAt;

    return [...rows.slice(0, at), aiRow, ...rows.slice(at)];
}

/** Özellik satırında "var" olan paketlerin adları ("Kurumsal"); satır yoksa boş. */
export function planTitlesWithFeature(key: PricingFeatureKey, rows: readonly PricingFeatureRowDef[] = PRICING_FEATURE_ROWS): string {
    const row = rows.find((r) => r.key === key);

    return row
        ? PRICING_PLAN_DEFS.filter((d) => row.plans[d.slug] === true)
              .map((d) => d.title)
              .join(', ')
        : '';
}

/** Satırın paketleri kısa: "Tüm paketlerde", "Profesyonel ve Kurumsal paketlerinde", "Kurumsal paketinde"; satır yoksa boş. */
export function planAvailabilityText(key: PricingFeatureKey, rows: readonly PricingFeatureRowDef[] = PRICING_FEATURE_ROWS): string {
    const row = rows.find((r) => r.key === key);
    const plans = row ? PRICING_PLAN_DEFS.filter((d) => row.plans[d.slug] === true) : [];

    if (plans.length === 0) {
        return '';
    }

    return plans.length === PRICING_PLAN_DEFS.length ? 'Tüm paketlerde' : plansFromText(plans[0].apiCode);
}

/** Verilen paket ve üstündekiler cümle içinde: `Pro` → "Profesyonel ve Kurumsal paketlerinde", `Premium` → "Kurumsal paketinde"; bilinmeyen kodda boş. */
export function plansFromText(apiCode: string): string {
    const index = PRICING_PLAN_DEFS.findIndex((d) => d.apiCode.toLowerCase() === apiCode.trim().toLowerCase());

    if (index < 0) {
        return '';
    }

    const titles = PRICING_PLAN_DEFS.slice(index).map((d) => d.title);

    return titles.length === 1 ? `${titles[0]} paketinde` : `${titles.slice(0, -1).join(', ')} ve ${titles[titles.length - 1]} paketlerinde`;
}

/** Katalog alınamadığında ya da paketin fiyatı yokken tutar yerine yazılan metin (ADR-034); bağlantı iletişime gider. */
export const PRICING_ON_REQUEST_TEXT = 'Fiyat için bize yazın';

const formatTry = (amount: number): string => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(amount);

/** Backend kuruş tutarı → TL (`179000` → `1790`); yoksa ya da geçersizse `null`. */
export function priceMinorToTry(minor: number | null | undefined): number | null {
    return typeof minor === 'number' && Number.isFinite(minor) && minor > 0 ? minor / 100 : null;
}

/** `1790` → "₺1.790"; `null` → `null`. */
export function formatPlanPrice(amount: number | null): string | null {
    return amount == null ? null : formatTry(amount);
}

/** `3` → "3 kullanıcı"; `null` → `null` (gösterilmez). */
export function formatUserLimit(maxUsers: number | null): string | null {
    return maxUsers == null ? null : `${maxUsers} kullanıcı`;
}

/** Ödeme dönemi (BILL-001). */
export type PricingBillingPeriod = 'monthly' | 'yearly';

/**
 * Yıllık ödemenin kazancı, ücretlendirilen ay sayısından (backend `yearlyBilledMonths`; tanıtım ve panel aynı metni yazar):
 * 10 ay → "Yıllık ödemede 2 ay hediye" (ADR-037; 2026-11-29 kullanıcı kararı); indirim yoksa `null`. Sayfada tek yerde yazılır.
 */
export function yearlyOfferText(yearlyBilledMonths: number): string | null {
    const gift = Math.max(0, 12 - yearlyBilledMonths);

    return gift > 0 ? `Yıllık ödemede ${gift} ay hediye` : null;
}

/** Fiyatın yanındaki vergi eki katalogdan ("+ KDV" / "KDV dahil"). */
export function pricingVatSuffix(catalog: PricingCatalog): string {
    return catalog.vatIncluded ? 'KDV dahil' : PRICING_VAT_SUFFIX;
}

export interface PricingPriceView {
    /** "₺1.790". */
    readonly amount: string;
    /** "/ ay" ya da "/ yıl". */
    readonly unit: string;
    /** Yıllıkta "aylık ortalama ₺742" (kazanç metni sayfada bir kez, dönem anahtarının yanında); aylıkta `null`. */
    readonly note: string | null;
}

/**
 * Kart ve tablo için fiyat görünümü (varsayılan aylık); tutar yoksa `null` (sayfa "Fiyat için bize yazın" yazar). Ödeme kapalıyken
 * tutar gelse de `null` (sayfa "Fiyatlar yakında" yazar).
 */
export function planPriceView(offer: PricingPlanOffer | null, catalog: PricingCatalog | null, period: PricingBillingPeriod = 'monthly'): PricingPriceView | null {
    if (offer == null || catalog == null || paymentsComingSoon(catalog)) {
        return null;
    }

    if (period === 'monthly') {
        return offer.monthlyPriceTry == null ? null : { amount: formatTry(offer.monthlyPriceTry), unit: '/ ay', note: null };
    }

    if (offer.yearlyPriceTry == null) {
        return null;
    }

    return { amount: formatTry(offer.yearlyPriceTry), unit: '/ yıl', note: `aylık ortalama ${formatTry(Math.round(offer.yearlyPriceTry / 12))}` };
}

/** Paket adları ("Temel, Profesyonel ve Kurumsal") — SEO ve SSS metni için; sayı içermez. */
export function planTitlesText(plans: readonly PricingPlanDef[] = PRICING_PLAN_DEFS): string {
    const titles = plans.map((p) => p.title);

    return titles.length > 1 ? `${titles.slice(0, -1).join(', ')} ve ${titles[titles.length - 1]}` : (titles[0] ?? '');
}

/** Karşılaştırma tablosuna girecek satırlar: en az bir hücresi dolu olanlar. */
export function decidedFeatureRows(rows: readonly PricingFeatureRowDef[] = PRICING_FEATURE_ROWS): readonly PricingFeatureRowDef[] {
    return rows.filter((row) => Object.values(row.plans).some((cell) => cell !== null));
}

/** Paketler arasında fark yaratan satır: karar verilmiş ve hücreleri her pakette aynı değil ("Sadece farkları göster"). */
export function isPlanDifferenceRow(row: PricingFeatureRowDef): boolean {
    return new Set(Object.values(row.plans)).size > 1;
}

const hasCell = (cell: PricingFeatureCell): boolean => cell !== null && cell !== false;
const cellLabel = (row: PricingFeatureRowDef, cell: PricingFeatureCell): string => (typeof cell === 'string' ? `${row.label}: ${cell}` : row.label);

export interface PlanCardItem {
    readonly label: string;
    readonly badge?: string;
}

export interface PlanCardFeatures {
    /** Kartın giriş satırı: "Temel'deki her şey, artı:"; ilk pakette "Kapsam:". */
    readonly lead: string;
    readonly items: readonly PlanCardItem[];
}

/**
 * Kart maddeleri (TIER-023), özellik tablosundan: ilk paket alan alan kaç özellik içerdiğini sayar; sonraki her paket yalnız
 * bir önceki paketten farkını sayar (eklenen satır ya da değişen metin hücresi). Paket adları "e" ünlüsüyle bittiği için
 * "'deki" eki (Temel'deki, Profesyonel'deki).
 */
export function planCardFeatures(
    slug: PricingPlanSlug,
    rows: readonly PricingFeatureRowDef[] = PRICING_FEATURE_ROWS,
    plans: readonly PricingPlanDef[] = PRICING_PLAN_DEFS
): PlanCardFeatures {
    const decided = decidedFeatureRows(rows);
    const previous = plans[plans.findIndex((p) => p.slug === slug) - 1];

    if (previous) {
        const items = decided
            .filter((row) => hasCell(row.plans[slug]) && row.plans[slug] !== row.plans[previous.slug])
            .map((row) => ({ label: cellLabel(row, row.plans[slug]), badge: row.badge }));

        return { lead: `${previous.title}'deki her şey, artı:`, items };
    }

    const items: PlanCardItem[] = [];

    for (const group of new Set(decided.map((row) => row.group))) {
        const groupRows = decided.filter((row) => row.group === group);
        const included = groupRows.filter((row) => row.plans[slug] === true);

        // Tek özellikli grupta sayı yerine özelliğin adı ("Destek: 1 özellik" yerine "Ücretsiz geçiş desteği").
        if (included.length === 1) {
            items.push({ label: included[0].label, badge: included[0].badge });
        } else if (included.length > 1) {
            items.push({ label: `${group}: ${included.length} özellik` });
        }

        groupRows.filter((row) => typeof row.plans[slug] === 'string').forEach((row) => items.push({ label: cellLabel(row, row.plans[slug]), badge: row.badge }));
    }

    return { lead: 'Kapsam:', items };
}

const slugToDef = new Map<PricingPlanSlug, PricingPlanDef>(PRICING_PLAN_DEFS.map((d) => [d.slug, d]));

/**
 * `?plan=basic|pro|premium` (büyük/küçük harf duyarsız).
 */
export function parsePlanQueryParam(raw: string | null | undefined): PricingPlanDef | null {
    if (raw == null || !String(raw).trim()) {
        return null;
    }

    const key = String(raw).trim().toLowerCase();

    if (key === 'basic' || key === 'pro' || key === 'premium') {
        return slugToDef.get(key as PricingPlanSlug) ?? null;
    }

    return null;
}


export function defByApiCode(code: string | null | undefined): PricingPlanDef | null {
    const t = code?.trim();

    if (!t) {
        return null;
    }

    return PRICING_PLAN_DEFS.find((d) => d.apiCode === t) ?? null;
}

/** Backend `planCode`, slug veya görünen ad — büyük/küçük harf duyarsız. */
export function defByPlanKey(code: string | null | undefined): PricingPlanDef | null {
    const slug = parsePlanQueryParam(code);

    if (slug) {
        return slug;
    }

    const byApi = defByApiCode(code);

    if (byApi) {
        return byApi;
    }

    const normalized = (code ?? '').trim().toLowerCase();

    return PRICING_PLAN_DEFS.find((d) => d.apiCode.toLowerCase() === normalized) ?? null;
}
