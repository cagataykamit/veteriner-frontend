/**
 * Özellikler sayfası (`/ozellikler`, tasarım belgesi 5.2): bir ziyaretin yolculuğu, modül listesi değil.
 * Her bölüm = bir problem + bir ekran (gerçek ekran görüntüsü, `public-screenshots.utils.ts`). Gün akışının dışındaki işler
 * sonda kısa kart gruplarıdır; grup, kartlarından birinin ekranını gösterebilir. Kartın paketi özellik tablosundan okunur
 * (`PRICING_FEATURE_ROWS`, tek kaynak).
 */

import { planAvailabilityText, type PricingFeatureKey } from '@/app/entities/subscription/utils/pricing-plan.utils';
import type { PublicScreenshotCropKey } from './public-screenshot-crops.utils';
import type { PublicScreenshotKey } from './public-screenshots.utils';

export interface PublicFeatureSectionDef {
    /** Sayfa içi bağlantı kimliği (bölüm dizini). */
    readonly id: string;
    readonly title: string;
    readonly lead: string;
    readonly bullets: readonly string[];
    readonly screenshot: PublicScreenshotKey;
}

export const PUBLIC_FEATURE_SECTIONS: readonly PublicFeatureSectionDef[] = [
    {
        id: 'gelis',
        title: 'Geliş ve bekleme',
        lead: 'Sabah açın, günün listesi hazır: kim randevulu, kim randevusuz geldi, kim bekliyor, kim acil.',
        bullets: [
            'Randevulu ve randevusuz geliş tek listede; bekleme süresi uzayınca uyarı',
            'Acil işareti ve hasta uyarı rozetleri satırda görünür',
            'Ücreti yazılmamış işlemler gün bitmeden fark edilir'
        ],
        screenshot: 'bugun'
    },
    {
        id: 'muayene',
        title: 'Muayene',
        lead: 'Hasta bekleme sırasından muayeneye tek tıkla geçer; hastayı yeniden seçmezsiniz.',
        bullets: [
            'Şikâyet, bulgular, vital değerler, tanı ve plan bölümleri; şablon ve sözlükle hızlı giriş',
            'Kesinleştirince kayıt kilitlenir; düzeltme gerekçeli ek notla, izli',
            'İki kullanıcı aynı kaydı aynı anda değiştiremez; kimse kimseyi ezmez',
            'Metin parçaları: alana # yazınca sık kullandığınız cümleler gelir',
            'Doz hesaplayıcı: kilo, doz ve konsantrasyondan toplam doz ve hacmi hesaplar; sonuç plana eklenir',
            'Tedavi paketi: şablonu uyguladığınızda işlemler tek paket fiyatıyla ücrete hazır düşer'
        ],
        screenshot: 'muayene'
    },
    {
        id: 'hasta-karti',
        title: 'Hasta kartı ve zaman çizelgesi',
        lead: 'Bir hastanın tüm geçmişi tek sayfada: muayeneler, aşılar, reçeteler, yatışlar, gelişler.',
        bullets: [
            'Zaman çizelgesi tarih aralığına göre filtrelenir',
            'Kilo geçmişi muayene vitallerinden kendiliğinden oluşur',
            'Mikroçip, telefon ya da adla arama; Türkçe harf fark etmez'
        ],
        screenshot: 'hastaKarti'
    },
    {
        id: 'tahsilat',
        title: 'Tahsilat ve bakiye',
        lead: 'Ücret muayeneden ya da satıştan doğar; kısmi ödeme, kalan bakiye ve müşteri borcu her zaman görünür.',
        bullets: [
            'Ödeme al: nakit ya da kart kaydı, kısmi ödeme, bakiye',
            'Borç raporu: kimin ne kadar borcu var',
            'Düzeltme ve iptal yalnız yetkiyle, gerekçeli ve izli',
            'Hesabı kapat: ücret bekleyen kalemler, açık ücretler ve tahsilat tek panelde; ödeme parçalı alınır, fiş yazdırılır, ardından e-Belge kesmeniz önerilir',
            'Müşteri kredisi: avans ya da fazla ödeme krediye yazılır; sonraki ücretten düşülür ya da iade edilir'
        ],
        screenshot: 'musteriBakiye'
    },
    {
        id: 'stok',
        title: 'Stok ve satış',
        lead: 'Uygulanan ilaç ve aşı stoktan düşer; parti ve son kullanma tarihi takip edilir.',
        bullets: [
            'Mal kabul: parti (lot) ve son kullanma tarihiyle giriş',
            'Düşük ve süresi geçmiş stok uyarısı',
            'Muayenesiz doğrudan satış; stok yine düşer',
            'Stok sayımı: sayılan miktarı girersiniz; farklar stok hareketi olarak kendiliğinden yazılır'
        ],
        screenshot: 'stok'
    },
    {
        id: 'raporlar',
        title: 'Raporlar ve gün sonu',
        lead: 'Gün sonunda kasa özeti ve ücretlenmemiş işlemler; rapor merkezi tek girişten.',
        bullets: [
            'Gün sonu raporu: tahsilat özeti, açık kalan işler',
            'Ödeme, randevu, muayene, aşı ve borç raporları; Excel ve yazdırma',
            'Kayıt defterleri aynı merkezden',
            'Rapor merkezi sorularla açılır: "Bugünün kasası tuttu mu?", "Kimin bize borcu var?", "HBS\'e girilmemiş kayıt kaldı mı?"',
            'İşletme performansı: ciro, net tahsilat, açık alacak, muayene, aşı ve randevu sayıları önceki dönemle yan yana'
        ],
        screenshot: 'gunSonu'
    }
];

export interface PublicFeatureRecordTabDef {
    readonly id: string;
    /** Sekme düğmesindeki kısa ad. */
    readonly label: string;
    readonly icon: string;
    readonly title: string;
    readonly lead: string;
    readonly bullets: readonly string[];
    readonly screenshot: PublicScreenshotKey;
    /** Varsa görüntünün yalnız bu parçası (panel menüsü kırpılmış sayfa alanı). */
    readonly crop?: PublicScreenshotCropKey;
    /** Telefon genişliğinde büyük görüntünün yerine geçen dar parça (aynı ekrandan). */
    readonly phoneCrop?: PublicScreenshotCropKey;
    /** Telefon ekranı: dar çerçevede gösterilir. */
    readonly phone?: boolean;
    /** Varsa paket etiketi bu satırdan yazılır. */
    readonly planRow?: PricingFeatureKey;
    /** Paket etiketinin ardından gelen kısa not. */
    readonly planNote?: string;
}

/**
 * Günün akışından sonra sekmeli vitrin (seçenek 3, kullanıcı kararı 2026-11-30): muayeneden sonra süren kayıtlar. Yalnız çalışanlar
 * yazılır: lab eğilimi grafik değil, ok ve önceki değer; görüntülemede PACS ve DICOM yok; yatışta ilaç çizelgesi yok; portalda kilo
 * yalnız son değer, online ödeme yok. Lab "Değerlendir" düğmesi yapay zekâ değildir, hekim yorumunu açar.
 */
export const PUBLIC_FEATURE_RECORDS: {
    readonly id: string;
    readonly indexTitle: string;
    readonly title: string;
    readonly lead: string;
    readonly tabs: readonly PublicFeatureRecordTabDef[];
} = {
    id: 'sonuctan-taburcuya',
    indexTitle: 'Sonuçtan taburcuya',
    title: 'Sonuçtan taburcuya, evde takipten',
    lead: 'Muayeneden sonra da kayıt sürer: lab sonucu gelir, röntgen eklenir, hasta yatar, hasta sahibi evden takip eder.',
    tabs: [
        {
            id: 'laboratuvar',
            label: 'Laboratuvar',
            icon: 'pi pi-chart-bar',
            title: 'Laboratuvar sonuçları',
            lead: 'Sonuç değer değer girilir; referans dışında kalan değer ilk bakışta görünür.',
            bullets: [
                'Hemogram ve biyokimya için hazır testler; sonuç satırları hayvanın türüne göre referans aralığıyla dolar',
                'Her parametre için değer, birim ve referans aralığı; Düşük, Normal ya da Yüksek işareti',
                'Önceki sonuç hemen yanında; arttı mı azaldı mı okla görünür, aynı parametrenin geçmişi bir tıkla açılır',
                'Değerlendirme bekleyen sonuçlar işaretli; Değerlendir ile hekim yorumunu doğrudan yazar',
                "Sonucun PDF'i ya da fotoğrafı lab kaydına eklenir"
            ],
            screenshot: 'labSonucu',
            crop: 'labIcerik',
            phoneCrop: 'labDar'
        },
        {
            id: 'goruntuleme',
            label: 'Görüntüleme',
            icon: 'pi pi-images',
            title: 'Görüntüleme',
            lead: 'Röntgen, ultrason ve klinik fotoğraf dosyası hastanın kaydına eklenir.',
            bullets: [
                'Röntgen, ultrason, BT, MR, endoskopi ve klinik fotoğraf türleri',
                'JPEG, PNG, WebP ya da PDF dosyası; bir kayda birden fazla dosya',
                'Yüklenen her dosya virüs taramasından geçer'
            ],
            screenshot: 'goruntuleme',
            crop: 'goruntulemeIcerik'
        },
        {
            id: 'yatis',
            label: 'Yatış',
            icon: 'pi pi-heart',
            title: 'Yatış ve vital takibi',
            lead: 'Yatan hastanın yeri, ölçümleri ve taburcusu tek sayfada; ekip değişse de takip aynı yerden sürer.',
            bullets: [
                'Yatış tarihi, bölüm ve oda ya da kafes; aktif yatışlar tek listede',
                'Ateş, nabız, solunum ve kilo hızlı girilir; her ölçünün seyri kendi grafiğinde, son değerle birlikte görünür',
                'Taburcuda not yazılır, hasta sahibine evde bakım talimatı verilir; ardından geliş tamamlanır'
            ],
            screenshot: 'yatis',
            crop: 'yatisIcerik',
            phoneCrop: 'yatisDar'
        },
        {
            id: 'hasta-sahibi-portali',
            label: 'Hasta sahibi portalı',
            icon: 'pi pi-mobile',
            title: 'Hasta sahibi portalı',
            lead: 'Hasta sahibi davet bağlantısıyla girer; hayvanının aşılarını, randevularını ve bakiyesini kendi telefonundan görür.',
            bullets: [
                'Yaklaşan aşılar ve aşı geçmişi, son kayıtlı kilo',
                'Randevular kendi takvimine eklenir; hayvanını seçip randevu talebi bırakır',
                'Bakiye ve ödemeler; kişisel verileriyle ilgili talebini portaldan iletir',
                'Telefonda ana ekrana eklenir, uygulama gibi açılır'
            ],
            screenshot: 'telefonPortal',
            phone: true,
            planRow: 'ownerPortal',
            planNote: 'hasta sahibi için ücretsiz'
        }
    ]
};

/** Sekmenin paket etiketi ("Tüm paketlerde · hasta sahibi için ücretsiz"); paket satırı yoksa boş. */
export function publicFeatureRecordTabPlans(tab: PublicFeatureRecordTabDef): string {
    if (!tab.planRow) {
        return '';
    }

    const plans = planAvailabilityText(tab.planRow);

    return tab.planNote ? `${plans} · ${tab.planNote}` : plans;
}

export interface PublicFeatureCardDef {
    readonly title: string;
    readonly description: string;
    readonly icon: string;
    /** Hangi pakette olduğu bu satırdan yazılır. */
    readonly planRow: PricingFeatureKey;
}

export interface PublicFeatureGroupDef {
    /** Sayfa içi bağlantı kimliği (bölüm dizini). */
    readonly id: string;
    readonly title: string;
    readonly lead: string;
    readonly cards: readonly PublicFeatureCardDef[];
    /** Gruptaki bir kartın ekranı; altyazıdaki ad ve paket o karttan (`planRow`). */
    readonly shot?: { readonly screenshot: PublicScreenshotKey; readonly planRow: PricingFeatureKey };
}

/** Kart grupları: gün akışının dışındaki işler. Abartı ve üstünlük sözü yok (ADR-034 karar 3, ADR-047 K6). */
export const PUBLIC_FEATURE_GROUPS: readonly PublicFeatureGroupDef[] = [
    {
        id: 'hasta-sahibi',
        title: 'Hasta sahibine ulaşın',
        lead: 'Kliniğinizin sitesi, Veteriner bul kaydı ve randevu bağlantısı aynı klinik bilgisinden beslenir; saatleri ve telefonu bir kez yazarsınız.',
        cards: [
            {
                title: 'Klinik web sitesi',
                description: 'Panelden kendiniz kurarsınız: dört hazır tasarım, çok sayfalı site, yayından önce önizleme. Fotoğrafınız yoksa temsili görsel kullanılır. Tasarımlar ve adımlar bir üstteki bölümde.',
                icon: 'pi pi-globe',
                planRow: 'clinicSite'
            },
            {
                title: "Veteriner bul'da listelenme",
                description: 'Hasta sahipleri il ve ilçeye göre kliniğinizi bulur. Listelenmek sizin seçiminizdir ve ücretsizdir; sıralama yakınlığa ve o an açık olmaya göredir, ödemeyle değişmez.',
                icon: 'pi pi-map-marker',
                planRow: 'vetFinder'
            },
            {
                title: 'Online randevu ve en yakın müsait saat',
                description: 'Siteniz ve randevu bağlantınız boş saatleri gösterir; hasta sahibi saat seçip talep bırakır. Randevu siz onaylayınca kesinleşir.',
                icon: 'pi pi-calendar-plus',
                planRow: 'onlineBooking'
            },
            {
                title: 'Hatırlatmada onayla, iptal et, takvime ekle',
                description: 'Hasta sahibi hatırlatma e-postasındaki bağlantıyla gelişini onaylar ya da iptal eder, randevuyu kendi takvimine ekler. İptal size bildirim olarak düşer.',
                icon: 'pi pi-check-square',
                planRow: 'reminderReplies'
            },
            {
                title: 'Kontrol ve borç hatırlatıcısı',
                description: 'Kontrol muayenesi yaklaşınca ve ödenmemiş bakiye için hasta sahibine e-posta kendiliğinden gider. İletide tutar ve teşhis yazılmaz.',
                icon: 'pi pi-bell',
                planRow: 'followUpDebtReminders'
            },
            {
                title: 'Uzun süredir gelmeyen hasta hatırlatıcısı',
                description: 'Uzun süredir gelmeyen hastanın sahibine geri çağırma e-postası gider. Ticari iletidir; yalnız kliniğiniz İYS\'ye kayıtlıysa ve hasta sahibi onay verdiyse gönderilir.',
                icon: 'pi pi-megaphone',
                planRow: 'noReturnReminder'
            },
            {
                title: 'Bekleme listesi',
                description: 'Daha erken randevu isteyenler sıraya girer. Bir randevu iptal olunca o saate uyan ilk kişiye e-postayla teklif gider.',
                icon: 'pi pi-list',
                planRow: 'waitlist'
            }
        ]
    },
    {
        id: 'klinik-ici',
        title: 'Klinik içinde',
        lead: 'Aşı planından kasaya, tekrarlanan işleri kısaltan araçlar.',
        cards: [
            {
                title: 'Otomatik aşı sihirbazı',
                description: 'Kliniğinizin aşı takviminden hayvanın kalan dozları önerilir; hekim kontrol edip onaylayınca planlı aşı olarak kaydedilir ve hatırlatılır.',
                icon: 'pi pi-calendar',
                planRow: 'vaccinationWizard'
            },
            {
                title: 'Kamerayla barkod okutma',
                description: 'Telefon kamerasıyla barkodu okutup ürünü mal kabulde, satışta ve ürün aramasında bulursunuz.',
                icon: 'pi pi-qrcode',
                planRow: 'mobileBarcode'
            },
            {
                title: 'Çoklu kasa ve kasa yönetimi',
                description: 'Birden fazla kasa, kasaya giriş ve çıkış, kasalar arası aktarım, kasa bazında gün sonu sayımı ve kasa hareketleri raporu.',
                icon: 'pi pi-wallet',
                planRow: 'cashManagement'
            }
        ],
        shot: { screenshot: 'asiSihirbazi', planRow: 'vaccinationWizard' }
    },
    {
        id: 'isletme',
        title: 'İşletme ve veri',
        lead: 'Rakamların arkasını görün, veriniz her zaman sizde kalsın.',
        cards: [
            {
                title: 'Gelişmiş raporlar',
                description: 'Hekim, hizmet ve ürün, en çok ciro yapan kalemler ve hayvan türü kırılımları; her biri önceki dönemle.',
                icon: 'pi pi-chart-bar',
                planRow: 'advancedReports'
            },
            {
                title: 'Şubeler özeti',
                description: 'Tüm şubelerin ciro, tahsilat, açık alacak ve iş yükü tek tabloda; toplam satırı ve önceki dönemle fark.',
                icon: 'pi pi-building',
                planRow: 'clinicsOverview'
            },
            {
                title: 'API erişimi',
                description: 'Kurumunuza özel anahtarla müşteri, hasta, randevu ve aşı listelerini kendi sistemlerinize alırsınız; erişim salt okunurdur.',
                icon: 'pi pi-code',
                planRow: 'externalApi'
            },
            {
                title: 'Tüm verinizi dışa aktarma',
                description: 'Kurumunuzun tüm kayıtları tek ZIP paketinde, her tablo ayrı CSV dosyası. Başka bir sisteme geçerken ya da arşiv için.',
                icon: 'pi pi-download',
                planRow: 'dataExport'
            }
        ],
        shot: { screenshot: 'gelismisRaporlar', planRow: 'advancedReports' }
    }
];

/** Kartın paket etiketi ("Tüm paketlerde", "Profesyonel ve Kurumsal paketlerinde"). */
export function publicFeatureCardPlans(card: PublicFeatureCardDef): string {
    return planAvailabilityText(card.planRow);
}

/** Grup ekranının altyazısı: gösterdiği kartın adı ve paketi ("Otomatik aşı sihirbazı · Profesyonel ve Kurumsal paketlerinde"). */
export function publicFeatureGroupShotCaption(group: PublicFeatureGroupDef): string {
    const card = group.cards.find((c) => c.planRow === group.shot?.planRow);

    return card ? `${card.title} · ${publicFeatureCardPlans(card)}` : '';
}
