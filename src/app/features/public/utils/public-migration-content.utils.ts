/**
 * Geçiş sayfası (`/gecis`, tasarım belgesi 5.4) ve ana sayfa "Geçiş" bölümü (3 adım).
 * Kaynak: ADR-019, ADR-048 (tam geçiş) — müşteri, hasta (notlarıyla), aşı, klinik geçmiş (metin), açık bakiye, hesap hareketleri
 * (bilgi amaçlı), gelecek randevular, ürün ve hizmet kartları (KDV oranı ve alış fiyatıyla, BATCH_STOCK §2.1) aktarılır; açık bakiye
 * borç ve alacağı kapsar (devir alacağı, T3). Dışa aktarımda geçmiş işlem/kontrol satırları varsa klinik geçmişe not olarak gelir
 * (IMPORT §13.2); geçmiş randevu randevu olarak, belge/ek ve stok miktarı aktarılmaz. Tanıtım sitesi yalnız aktarılanları sayar
 * (kullanıcı kararı); aktarılmayanlar panel içe aktarma sihirbazında söylenir.
 * TIER-021: kaynak program seçimi ve geçiş desteği. Tanıtım sitesinde başka firma ya da program adı yazılmaz (kullanıcı kararı
 * 2026-11-30); dosyaları doğrudan okunan programların adları yalnız panel içindeki sihirbazda görünür. Ücretsiz olduğu paket
 * özellik tablosundan.
 */

import { planAvailabilityText } from '@/app/entities/subscription/utils/pricing-plan.utils';

/** Dosyaları doğrudan okunan programlar için genel ifade; tanıtımda program adı yazılmaz, adlar panel sihirbazında. */
export const PUBLIC_MIGRATION_PROGRAMS_TEXT = 'Yaygın veteriner programlarından';

export interface PublicMigrationStepDef {
    readonly title: string;
    readonly description: string;
}

/** Geçiş sayfası dikey zaman çizgisi (5 adım). */
export const PUBLIC_MIGRATION_STEPS: readonly PublicMigrationStepDef[] = [
    {
        title: 'Kaynak programı seçin, dosyanızı yükleyin',
        description: `Şablonumuz ya da eski programınızın Excel veya CSV dışa aktarımı. ${PUBLIC_MIGRATION_PROGRAMS_TEXT} geliyorsanız hangi dosyayı nereden alacağınızı adım adım gösteririz; dosyaları olduğu gibi yüklersiniz.`
    },
    {
        title: 'Sütunları eşleyin',
        description: 'Dosyanızdaki sütunları Vetinity alanlarıyla eşlersiniz; benzer adlar kendiliğinden önerilir.'
    },
    {
        title: 'Kontrol raporunu görün',
        description: 'Eksik telefon, yinelenen müşteri, tanınmayan tür gibi sorunlar aktarımdan önce listelenir.'
    },
    {
        title: 'Aktarın',
        description: 'Aktarım arka planda çalışır; siz çalışmaya devam edersiniz.'
    },
    {
        title: 'Gerekirse geri alın',
        description: 'Aktarım tek işlem olarak geri alınabilir; yanlış dosya yüklediyseniz baştan başlarsınız.'
    }
];

/** Ana sayfa "Geçiş" bölümü (3 adım). */
export const PUBLIC_MIGRATION_HOME_STEPS: readonly PublicMigrationStepDef[] = [
    { title: 'Excel dosyanızı yükleyin', description: 'Şablon ya da eski programınızın dışa aktarımı.' },
    { title: 'Sütunları eşleyin', description: 'Benzer adlar kendiliğinden önerilir.' },
    { title: 'Kontrol edin ve aktarın', description: 'Sorunlar önce listelenir; aktarım geri alınabilir.' }
];

export const PUBLIC_MIGRATION_INCLUDED: readonly string[] = [
    'Müşteriler ve hastalar',
    'Müşteri ve hasta notları',
    'Aşı geçmişi',
    'Muayene ve klinik notlar (metin olarak)',
    'Geçmiş işlem ve kontroller (dışa aktarımda varsa, klinik geçmişe not olarak)',
    'Açık bakiye (borç ve alacak)',
    'Hesap hareketleri (bilgi amaçlı)',
    'Gelecek randevular',
    'Ürün ve hizmet kartları (fiyat, KDV oranı ve alış fiyatıyla)'
];

/** Geçiş desteği kutusu (TIER-021). */
export const PUBLIC_MIGRATION_SUPPORT_POINTS: readonly string[] = [
    'Panelden geçiş desteği talebi açarsınız: hangi programdan geldiğiniz, yaklaşık kayıt sayısı, uygun gün ve saatler.',
    '1 saatlik kurulum görüşmesinde aktarıma ekran paylaşımıyla birlikte bakarız.',
    'Aktarılan her kayıtta yardım ederiz: müşteri ve hastalardan muayene geçmişine, açık bakiyeden ürün kartlarına.',
    'Dosyanızı e-postayla göndermezsiniz; panele kendiniz yüklersiniz.'
];

/** "Tüm paketlerde ücretsizdir." (ADR-035 2026-11-25) */
export const PUBLIC_MIGRATION_SUPPORT_PRICE = `${planAvailabilityText('freeMigrationSupport')} ücretsizdir.`;

/**
 * İlk hafta rehberi (TIER-022): Bugün ekranında role göre adımlar, ilk 14 gün kendiliğinden görünür, kullanıcı menüsünden yeniden açılır.
 * Adım adları panelden (`first-week-guide.steps.ts`); burada her rol için yalnız ilk ve son adımlar anılır.
 */
export const PUBLIC_FIRST_WEEK_GUIDE = {
    title: 'İlk hafta rehberi',
    lead: 'Geçtikten sonra yalnız kalmazsınız: ilk 14 gün Bugün ekranında görevinize göre kısa adımlar görürsünüz; tamamladıkça sayaç ilerler.',
    roles: [
        'Ön büro: ilk müşteriden ödeme almaya ve gün sonuna',
        'Hekim: ilk muayeneden kesinleştirmeye, aşı ve reçeteye',
        'Yönetici: personel davetinden çalışma saatlerine ve hizmet fiyatlarına'
    ]
} as const;
