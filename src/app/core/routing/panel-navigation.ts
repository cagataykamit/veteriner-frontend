import {
    ADMINISTRATIONS_READ_CLAIM,
    API_KEYS_MANAGE_CLAIM,
    APPOINTMENT_REQUESTS_MANAGE_CLAIM,
    APPOINTMENTS_CREATE_CLAIM,
    APPOINTMENTS_RESCHEDULE_CLAIM,
    APPOINTMENTS_READ_CLAIM,
    BREEDS_CREATE_CLAIM,
    BREEDS_UPDATE_CLAIM,
    CASH_REGISTERS_MANAGE_CLAIM,
    CASH_REGISTERS_READ_CLAIM,
    CHARGES_READ_CLAIM,
    CLINICAL_SNIPPETS_CREATE_CLAIM,
    CLINICAL_SNIPPETS_DEACTIVATE_CLAIM,
    CLINICAL_SNIPPETS_UPDATE_CLAIM,
    CLINICAL_TERMS_CREATE_CLAIM,
    CLINICAL_TERMS_DEACTIVATE_CLAIM,
    CLINICAL_TERMS_UPDATE_CLAIM,
    CLIENTS_DELETE_CLAIM,
    CLIENTS_READ_CLAIM,
    CLINICS_READ_CLAIM,
    CLINICS_UPDATE_CLAIM,
    CUSTOM_DEVELOPMENT_REQUESTS_MANAGE_CLAIM,
    DATA_EXPORT_MANAGE_CLAIM,
    DEVICE_BRIDGES_MANAGE_CLAIM,
    DEVICE_RESULTS_MANAGE_CLAIM,
    EXAMINATION_TEMPLATES_CREATE_CLAIM,
    EXAMINATION_TEMPLATES_DEACTIVATE_CLAIM,
    EXAMINATION_TEMPLATES_UPDATE_CLAIM,
    EXAMINATIONS_READ_CLAIM,
    EXPENSES_CREATE_CLAIM,
    EXPENSES_READ_CLAIM,
    HOSPITALIZATIONS_READ_CLAIM,
    IMAGING_READ_CLAIM,
    IMPORTS_READ_CLAIM,
    LAB_RESULTS_READ_CLAIM,
    MESSAGES_READ_CLAIM,
    OWNER_PORTAL_MANAGE_CLAIM,
    PAYMENTS_CREATE_CLAIM,
    PAYMENTS_READ_CLAIM,
    PETS_DELETE_CLAIM,
    PETS_READ_CLAIM,
    PLATFORM_ADMIN_CLAIM,
    PRESCRIPTIONS_READ_CLAIM,
    PRODUCT_CATEGORIES_READ_CLAIM,
    PRODUCTS_READ_CLAIM,
    REMINDERS_READ_CLAIM,
    SALES_READ_CLAIM,
    EDOCUMENTS_READ_CLAIM,
    SPECIES_CREATE_CLAIM,
    SPECIES_UPDATE_CLAIM,
    STOCK_MOVEMENTS_CREATE_CLAIM,
    DRUG_GUIDE_READ_CLAIM,
    STOCK_MOVEMENTS_READ_CLAIM,
    SUBSCRIPTIONS_MANAGE_CLAIM,
    SUBSCRIPTIONS_READ_CLAIM,
    TENANT_MANAGEMENT_CLAIM,
    TREATMENTS_READ_CLAIM,
    VACCINATIONS_READ_CLAIM,
    VACCINE_DEFINITIONS_UPDATE_CLAIM,
    VISITS_CORRECT_CLAIM,
    VISITS_READ_CLAIM
} from '@/app/core/auth/operation-claims.constants';
import type { PlanFeatureCode } from '@/app/core/tenant/models/tenant-access-state-vm.model';

/**
 * Panel gezinti kaydı: kenar menü, Ayarlar ve Tanımlar sayfaları öğe, rota ve izin bilgisini buradan okur.
 * Yeni özellik otomatik menü öğesi olmaz; önce mevcut bir akışa girip girmeyeceği değerlendirilir (ADR-004).
 */
export interface NavigationEntry {
    readonly label: string;
    readonly route: string;
    /** İzinlerden herhangi biri yeterli (`requireAllClaims` ise hepsi gerekir); boş veya yoksa herkese açık. */
    readonly claims?: readonly string[];
    /** `claims` listesindeki izinlerin hepsi birlikte gerekir (ör. çok izne bağlı defterler). */
    readonly requireAllClaims?: boolean;
    /** `claims`'e ek olarak bunlardan biri de gerekir (ör. para raporlarında `MONEY_HANDLING_CLAIMS`). */
    readonly alsoAnyOfClaims?: readonly string[];
}

/**
 * Sayfanın tamamı pakete bağlıysa özelliği (TIER-001): paket kapalıyken sekme ve kart kilit simgesiyle, "Üst pakette" ipucuyla
 * görünür ve açılır (sayfada "üst pakete geç" kutusu çıkar). İzin kuralı ayrıdır: yetkisi olmayan öğe yine gizlidir.
 */
export interface PlanGatedEntry {
    readonly planFeature?: PlanFeatureCode;
}

/** Menüde öğenin yanında bekleyen iş sayısı gösterilen sayaçlar; değerlerini `MenuBadgeService` sağlar. */
export type MenuBadgeKey = 'waitingVisits' | 'requestedLabResults' | 'pendingAppointmentRequests' | 'openPortalDataRequests' | 'eDocumentReminders' | 'awaitingMessages';

/** Birleşik menü öğesinin sekmesi: mevcut liste sayfasının rotası; yetkisi olmayan sekme görünmez. */
export interface MenuTab extends NavigationEntry, PlanGatedEntry {
    readonly badge?: MenuBadgeKey;
    /** Sekme adı listeyi adlandırmıyorsa (Ara, Liste) başlık üstündeki geri bağlantısında yazılan liste adı. */
    readonly listLabel?: string;
}

export interface MenuEntry extends NavigationEntry {
    /** Öğenin yanında gösterilecek bekleyen iş sayacı; 0 iken gizlenir. */
    readonly badge?: MenuBadgeKey;
    /** Sayacın ne saydığı (ipucu ve ekran okuyucu için); yoksa "bekleyen". */
    readonly badgeText?: string;
    /** Birleşik öğe: sekmeler mevcut liste rotalarıdır; öğe yetkili ilk sekmeye açılır, tek sekme kalırsa sekme çubuğu çıkmaz. */
    readonly tabs?: readonly MenuTab[];
    readonly icon: string;
    /** Klinik mesajlaşmayı açmadıysa öğe menüde görünmez; adresi yine açılır (eski yazışma okunur). */
    readonly requiresMessaging?: boolean;
    /** Sayfa başlığı üstündeki etiket; yoksa grubun adı/kategorisi kullanılır (ör. Muhasebe altındaki Raporlar). */
    readonly category?: string;
}

export interface MenuGroup {
    /** Yoksa grup başlıksızdır: öğeleri her zaman görünür, açılıp kapanmaz. */
    readonly label?: string;
    /** Açılıp kapanmayan küçük bölüm başlığı (ADR-023); simge şeridinde ince ayırıcı olur, sayfa başlığı kategorisine girmez. */
    readonly heading?: string;
    /** Başlıksız grubun sayfa başlığı üstündeki kategori adı; başlıklı grupta `label` kullanılır. */
    readonly category?: string;
    readonly entries: readonly MenuEntry[];
    /** Kullanıcı tercihi yokken açık başlar; aktif rotanın grubu her zaman açılır. */
    readonly defaultOpen?: boolean;
    /** Menünün en altına sabitlenir. */
    readonly pinned?: boolean;
}

export interface CardEntry extends NavigationEntry, PlanGatedEntry {
    readonly icon: string;
    readonly description: string;
}

export interface CardSection {
    readonly label: string;
    readonly entries: readonly CardEntry[];
}

export const TODAY_ROUTE = '/panel/today';
/** Hasta sahibi mesajları; konuşma `?conversation=` ile açılır. */
export const MESSAGES_ROUTE = '/panel/messages';
export const SETTINGS_ROUTE = '/panel/settings';
/** Klinik kaydı sayfası (telefon, adres, çalışma saati); klinik kimliği sona eklenir. */
export const CLINIC_DETAIL_ROUTE = '/panel/settings/clinics';
export const DEFINITIONS_ROUTE = '/panel/settings/definitions';
export const SPECIES_ROUTE = `${DEFINITIONS_ROUTE}/species`;
export const BREEDS_ROUTE = `${DEFINITIONS_ROUTE}/breeds`;
export const PRODUCT_CATEGORIES_ROUTE = `${DEFINITIONS_ROUTE}/product-categories`;
export const CLINICAL_TERMS_ROUTE = `${DEFINITIONS_ROUTE}/clinical-terms`;
export const CLINICAL_SNIPPETS_ROUTE = `${DEFINITIONS_ROUTE}/clinical-snippets`;
export const EXAMINATION_TEMPLATES_ROUTE = `${DEFINITIONS_ROUTE}/examination-templates`;
export const HOSPITALIZATION_WARDS_ROUTE = `${DEFINITIONS_ROUTE}/hospitalization-wards`;
export const APPOINTMENT_REASONS_ROUTE = `${DEFINITIONS_ROUTE}/appointment-reasons`;
export const APPOINTMENT_RESOURCES_ROUTE = `${DEFINITIONS_ROUTE}/appointment-resources`;
/** Muayene ücreti kuralı (ADR-056 K4). */
export const EXAMINATION_FEES_ROUTE = `${DEFINITIONS_ROUTE}/examination-fees`;
/** Lab test kataloğu (ADR-056 K5). */
export const LAB_TESTS_ROUTE = `${DEFINITIONS_ROUTE}/lab-tests`;
export const VACCINATION_SCHEDULE_ROUTE = `${DEFINITIONS_ROUTE}/vaccination-schedule`;
/** Kasa ve gelir/gider türü tanımları (S-05): Raporlar › Kasa sayfasından Tanımlar'a taşındı. */
export const CASH_REGISTER_DEFINITIONS_ROUTE = `${DEFINITIONS_ROUTE}/cash-registers`;
/** Muhasebe › Kasa sekmesi (S-05): bakiye, para girişi / çıkışı / aktarım ve bugünün hareketleri. */
export const CASH_REGISTER_ROUTE = '/panel/cash-registers';
/** Muhasebe › Giderler sekmesi (FIN-010): kliniğin yaptığı ödemeler; nakit gider kasadan çıkış yazar. */
export const EXPENSES_ROUTE = '/panel/expenses';
/** Muhasebe › Tedarikçiler sekmesi (M5): tedarikçi kartı, borcumuz, ekstre; kart `/:id`. */
export const SUPPLIERS_ROUTE = '/panel/suppliers';

/** Ücret, tahsilat, kasa ve e-belge bölümünün adı: menü öğesi, Raporlar kart grubu ve hasta kartı eylem grubu aynı adı kullanır. */
export const ACCOUNTING_LABEL = 'Muhasebe';
export const ONLINE_BOOKING_SETTINGS_ROUTE = '/panel/settings/online-booking';
export const APPOINTMENT_REQUESTS_ROUTE = '/panel/appointments/requests';

/** Bekleme listesi (TIER-018): Randevular'ın sekmesi. */
export const WAITLIST_ROUTE = '/panel/appointments/waitlist';
/** WhatsApp'tan tek tıkla hatırlatma: Randevular'ın sekmesi (randevu ve aşı hatırlatması bir arada). */
export const WHATSAPP_REMINDERS_ROUTE = '/panel/appointments/reminders';
export const NOTIFICATIONS_ROUTE = '/panel/notifications';
export const PORTAL_INBOX_ROUTE = '/panel/portal-inbox';
/** Silinen müşteri ve hastalar (ADR-054 K6): Müşteri ve Hasta'nın sekmesi, geri yükleme buradan. */
export const DELETED_RECORDS_ROUTE = '/panel/patients/deleted';
export const CLINIC_PORTAL_SETTINGS_ROUTE = '/panel/settings/owner-portal';
/** Kliniğin yapay zekâ ayarı ve kredisi (ADR-044 E1, TIER-013); kullanım kartı ve kota bildirimleri buraya götürür. */
export const AI_SETTINGS_ROUTE = '/panel/settings/ai';
export const CLINIC_SITE_ROUTE = '/panel/settings/web-page';
export const VET_FINDER_SETTINGS_ROUTE = '/panel/settings/vet-finder';
export const E_DOCUMENT_SETTINGS_ROUTE = '/panel/settings/e-documents';
export const WHATSAPP_SETTINGS_ROUTE = '/panel/settings/whatsapp';
export const REMINDERS_SETTINGS_ROUTE = '/panel/settings/reminders';
export const IMPORTS_ROUTE = '/panel/settings/imports';
/** Geçiş desteği ve kurulum görüşmesi talebi (TIER-021); içe aktarma sayfasından ve abonelik sayfasından açılır. */
export const MIGRATION_SUPPORT_ROUTE = '/panel/settings/imports/migration-support';
export const SUBSCRIPTION_ROUTE = '/panel/settings/subscription';
export const API_ACCESS_ROUTE = '/panel/settings/api-access';
/** Ayarlar › Cihazlar ve köprü (ADR-059): klinik köprüsü ekleme, durum, anahtar yenileme ve iptal. */
export const DEVICE_BRIDGES_ROUTE = '/panel/settings/devices';
/** Eşleşmeyen cihaz sonuçları kutusu (ADR-059): Kayıtlar'ın sekmesi; köprü sayfasından da açılır. */
export const DEVICE_RESULTS_ROUTE = '/panel/device-results';
/** Tüm veri dışa aktarma (`DATA_EXPORT_API_CONTRACT.md`): yalnız Admin/Owner. */
export const DATA_EXPORT_ROUTE = '/panel/settings/data-export';
export const CUSTOM_DEVELOPMENT_ROUTE = '/panel/settings/custom-development';
export const REPORTS_ROUTE = '/panel/reports';
export const SALES_PARTNERS_ROUTE = '/panel/sales-partners';
export const TRIAL_METRICS_ROUTE = '/panel/trial-metrics';
export const DUPLICATE_PAYMENTS_ROUTE = '/panel/duplicate-payments';
export const AI_ADMIN_ROUTE = '/panel/ai-admin';
export const CLINIC_ADDRESSES_ROUTE = '/panel/clinic-addresses';
export const CUSTOM_DEVELOPMENT_ADMIN_ROUTE = '/panel/custom-development-requests';
/** Klinik hesabı kapatma ve kalıcı silme talebi (ADR-058): yalnız platform yöneticisi. */
export const TENANT_ACCOUNTS_ROUTE = '/panel/tenant-accounts';

/**
 * Para raporları (gün sonu, ödeme hareketleri, borç raporu) yalnız parayı yöneten kullanıcıya açıktır: ödeme alma ya da kasa
 * yetkisi (süreç denetimi bulgu 64). Sunucudaki `FinanceReportAccess` ile aynı liste; hekim varsayılan olarak ikisini de almaz.
 */
export const MONEY_HANDLING_CLAIMS: readonly string[] = [PAYMENTS_CREATE_CLAIM, CASH_REGISTERS_READ_CLAIM];

/** Rapor Merkezi kartları; menüde tek "Raporlar" girişi vardır (ADR-003). Yeni rapor buraya kart olarak eklenir. */
export const REPORT_SECTIONS: readonly CardSection[] = [
    {
        label: 'Yönetim',
        entries: [
            {
                label: 'İşletme performansı',
                icon: 'pi pi-fw pi-chart-line',
                route: `${REPORTS_ROUTE}/performance`,
                // Yönetici düzeyi (MANAGER_LEVEL_CLAIM); sabit aşağıda tanımlı olduğu için izin doğrudan yazılır.
                claims: [VISITS_CORRECT_CLAIM],
                description: 'Dönemin cirosu, tahsilatı ve iş hacmi; önceki dönemle karşılaştırma.'
            },
            {
                label: 'Klinikler özeti',
                icon: 'pi pi-fw pi-sitemap',
                route: `${REPORTS_ROUTE}/clinics-overview`,
                // İşletme performansıyla aynı yönetici düzeyi koşulu; paket kilidi (Kurumsal) sayfada gösterilir.
                claims: [VISITS_CORRECT_CLAIM],
                planFeature: 'ClinicsOverview',
                description: 'Tüm kliniklerin cirosu, tahsilatı, açık alacağı ve iş yükü yan yana.'
            }
        ]
    },
    {
        label: 'Randevu ve geliş',
        entries: [
            {
                label: 'Randevu hareketleri',
                icon: 'pi pi-fw pi-calendar-plus',
                route: `${REPORTS_ROUTE}/appointments`,
                claims: [APPOINTMENTS_READ_CLAIM],
                description: 'Randevular ve durum dağılımı; Gelmedi sayısı.'
            }
        ]
    },
    {
        label: 'Klinik',
        entries: [
            {
                label: 'Muayene raporu',
                icon: 'pi pi-fw pi-file-edit',
                route: `${REPORTS_ROUTE}/examinations`,
                claims: [EXAMINATIONS_READ_CLAIM],
                description: 'Yapılan muayeneler.'
            },
            {
                label: 'Aşı raporu',
                icon: 'pi pi-fw pi-shield',
                route: `${REPORTS_ROUTE}/vaccinations`,
                claims: [VACCINATIONS_READ_CLAIM],
                description: 'Planlanan ve uygulanan aşılar.'
            }
        ]
    },
    {
        label: ACCOUNTING_LABEL,
        entries: [
            {
                label: 'Gün sonu',
                icon: 'pi pi-fw pi-moon',
                route: `${REPORTS_ROUTE}/end-of-day`,
                claims: [PAYMENTS_READ_CLAIM, VISITS_READ_CLAIM],
                alsoAnyOfClaims: MONEY_HANDLING_CLAIMS,
                description: 'Günün ücret, tahsilat ve açık işleri; işlem dökümü ve yazdırma.'
            },
            {
                // Adres eskisiyle aynı (rapor anahtarı `cash-registers`); günlük işlem Muhasebe › Kasa sekmesinde (S-05).
                label: 'Kasa hareketleri',
                icon: 'pi pi-fw pi-box',
                route: `${REPORTS_ROUTE}/cash-registers`,
                claims: [CASH_REGISTERS_READ_CLAIM],
                planFeature: 'CashManagement',
                description: 'Kasa bazında nakit hareketleri; tarih aralığı, CSV ve Excel.'
            },
            {
                label: 'Tahsilat hareketleri',
                icon: 'pi pi-fw pi-file-export',
                route: `${REPORTS_ROUTE}/payments`,
                claims: [PAYMENTS_READ_CLAIM],
                alsoAnyOfClaims: MONEY_HANDLING_CLAIMS,
                description: 'Tahsilatlar ve ödeme yöntemine göre toplam.'
            },
            {
                label: 'Gelir-gider',
                icon: 'pi pi-fw pi-chart-bar',
                route: `${REPORTS_ROUTE}/income-expense`,
                claims: [EXPENSES_READ_CLAIM],
                description: 'Tahsilat eksi gider; türe göre gider ve önceki dönemle karşılaştırma.'
            },
            {
                // M6: gelir-gider raporuyla aynı izin (gider okuma; sahip ve yöneticiler); her pakette.
                label: 'Muhasebeci dökümü',
                icon: 'pi pi-fw pi-file-excel',
                route: `${REPORTS_ROUTE}/accountant-package`,
                claims: [EXPENSES_READ_CLAIM],
                description: 'Ay sonunda mali müşavire tek Excel: e-belgeler, tahsilatlar, giderler, kasa hareketleri.'
            },
            {
                label: 'Borç raporu',
                icon: 'pi pi-fw pi-wallet',
                route: `${REPORTS_ROUTE}/outstanding-balances`,
                claims: [CHARGES_READ_CLAIM],
                alsoAnyOfClaims: MONEY_HANDLING_CLAIMS,
                description: 'Müşterilerin şu anki kalan borcu.'
            },
            {
                // M7: borç raporuyla aynı izin.
                label: 'Vadesi geçen borçlar',
                icon: 'pi pi-fw pi-clock',
                route: `${REPORTS_ROUTE}/overdue-charges`,
                claims: [CHARGES_READ_CLAIM],
                alsoAnyOfClaims: MONEY_HANDLING_CLAIMS,
                description: 'Vadesi geçmiş ödenmemiş ücretler; müşteri, tutar, gecikme günü.'
            },
            {
                // M5: gider izniyle (sahip ve yöneticiler); her pakette.
                label: 'Tedarikçi borçları',
                icon: 'pi pi-fw pi-truck',
                route: `${REPORTS_ROUTE}/supplier-payables`,
                claims: [EXPENSES_READ_CLAIM],
                description: 'Tedarikçilere bugünkü borcumuz; vadesi geçen tutar ve gecikme günü.'
            }
        ]
    },
    {
        label: 'Kayıt defterleri',
        entries: [
            {
                label: 'Muayene Kayıt Defteri',
                icon: 'pi pi-fw pi-book',
                route: `${REPORTS_ROUTE}/registers/examinations`,
                claims: [EXAMINATIONS_READ_CLAIM],
                description: 'Hasta muayene kayıt defteri; yazdırma ve dışa aktarma.'
            },
            {
                label: 'Reçete Kayıt Defteri',
                icon: 'pi pi-fw pi-book',
                route: `${REPORTS_ROUTE}/registers/prescriptions`,
                claims: [PRESCRIPTIONS_READ_CLAIM],
                description: 'Reçete kayıt defteri; yazdırma ve dışa aktarma.'
            },
            {
                label: 'Aşı Kayıt Defteri',
                icon: 'pi pi-fw pi-book',
                route: `${REPORTS_ROUTE}/registers/vaccines`,
                claims: [STOCK_MOVEMENTS_READ_CLAIM],
                description: 'Aşı stok girişleri: seri no, son kullanma, firma ve fatura; yazdırma ve dışa aktarma.'
            },
            {
                label: 'İlaç Kayıt Defteri',
                icon: 'pi pi-fw pi-book',
                route: `${REPORTS_ROUTE}/registers/medications`,
                claims: [STOCK_MOVEMENTS_READ_CLAIM],
                description: 'İlaç stok girişleri: firma, fatura ve seri no; yazdırma ve dışa aktarma.'
            },
            {
                label: 'Narkotik ve Psikotropik Defteri',
                icon: 'pi pi-fw pi-book',
                route: `${REPORTS_ROUTE}/registers/controlled-substances`,
                claims: [STOCK_MOVEMENTS_READ_CLAIM, ADMINISTRATIONS_READ_CLAIM],
                requireAllClaims: true,
                description: 'Narkotik ve psikotropik ürünlerin stok ve sarf defteri; yazdırma ve dışa aktarma.'
            },
            {
                label: 'Aşı Bilgi Raporu',
                icon: 'pi pi-fw pi-book',
                route: `${REPORTS_ROUTE}/registers/vaccine-info`,
                claims: [ADMINISTRATIONS_READ_CLAIM, VACCINATIONS_READ_CLAIM, PRODUCTS_READ_CLAIM],
                requireAllClaims: true,
                description: 'Uygulanan aşılar: hasta, ürün, seri no ve tutar; yazdırma ve dışa aktarma.'
            }
        ]
    },
    {
        label: 'HBS takibi',
        entries: [
            {
                label: 'HBS takibi — reçeteler',
                icon: 'pi pi-fw pi-file-edit',
                route: `${REPORTS_ROUTE}/registers/hbs-prescriptions`,
                claims: [PRESCRIPTIONS_READ_CLAIM],
                description: "HBS'e (e-Reçete) girilmemiş reçeteler ve girilen numaralar; CSV ve Excel dışa aktarma."
            },
            {
                label: 'HBS takibi — aşılar',
                icon: 'pi pi-fw pi-shield',
                route: `${REPORTS_ROUTE}/registers/hbs-vaccinations`,
                claims: [VACCINATIONS_READ_CLAIM],
                description: "HBS'e (ATS) girilmemiş aşılar ve belge seri numaraları; CSV ve Excel dışa aktarma."
            }
        ]
    }
];

/** "Yönetici düzeyi": Admin, Owner ve ClinicAdmin'in birlikte sahip olduğu düzeltme izni; İşletme performansı ve Şubeler özeti bu izne bağlıdır (Özet ADR-052 ile kaldırıldı). */
export const MANAGER_LEVEL_CLAIM = VISITS_CORRECT_CLAIM;

/** Birleşik menü öğesi: yol ilk sekmeye açılır, izin sekme izinlerinin birleşimidir, sayfa başlığı kategorisi öğenin adıdır. */
function tabbedEntry(label: string, icon: string, tabs: readonly MenuTab[], options: Pick<MenuEntry, 'badge' | 'badgeText'> = {}): MenuEntry {
    return { label, icon, route: tabs[0].route, claims: tabs.flatMap((tab) => tab.claims ?? []), tabs, category: label, ...options };
}

/**
 * Menü, iş akışına göre 8-9 öğedir (ADR-017) ve küçük bölüm başlıklarıyla gruplanır (ADR-023); eski liste rotaları sekme olarak aynen çalışır.
 * Yeni sayfa kendi satırını almaz, ilgili öğenin sekmesi olur; yeni üst düzey satır yalnız kendi günlük iş akışı olan sayfa için açılır.
 */
export const MENU_GROUPS: readonly MenuGroup[] = [
    {
        heading: 'Günlük iş',
        category: 'Panel',
        entries: [
            { label: 'Bugün', icon: 'fa-solid fa-fw fa-calendar-day', route: TODAY_ROUTE, claims: [VISITS_READ_CLAIM], badge: 'waitingVisits' },
            // Kendi günlük iş akışı olan sayfa (ADR-060): ortak yanıt sırası.
            { label: 'Mesajlar', icon: 'fa-solid fa-fw fa-comments', route: MESSAGES_ROUTE, claims: [MESSAGES_READ_CLAIM], badge: 'awaitingMessages', badgeText: 'yanıt bekleyen konuşma', requiresMessaging: true },
            tabbedEntry(
                'Randevular',
                'fa-solid fa-fw fa-calendar-check',
                [
                    { label: 'Liste', listLabel: 'Randevular', route: '/panel/appointments', claims: [APPOINTMENTS_READ_CLAIM] },
                    { label: 'Takvim', listLabel: 'Randevu takvimi', route: '/panel/appointments/calendar', claims: [APPOINTMENTS_READ_CLAIM] },
                    // Online talep kuyruğu (ADR-042 K4): yeni menü öğesi değil, Randevular'ın sekmesi (ADR-004).
                    {
                        label: 'Talepler',
                        listLabel: 'Randevu talepleri',
                        route: APPOINTMENT_REQUESTS_ROUTE,
                        claims: [APPOINTMENT_REQUESTS_MANAGE_CLAIM],
                        badge: 'pendingAppointmentRequests'
                    },
                    // Bekleme listesi (TIER-018): boşalan saat randevu işinin parçası; Randevular'ın sekmesi (ADR-004).
                    { label: 'Bekleme listesi', route: WAITLIST_ROUTE, claims: [APPOINTMENTS_READ_CLAIM], planFeature: 'Waitlist' },
                    // WhatsApp hatırlatmaları: uç Clients.Read ister, sekme Randevular'da olduğu için randevu okuma da gerekir (Sekreter ikisine de sahip).
                    {
                        label: 'Hatırlatmalar',
                        listLabel: 'WhatsApp hatırlatmaları',
                        route: WHATSAPP_REMINDERS_ROUTE,
                        claims: [APPOINTMENTS_READ_CLAIM],
                        alsoAnyOfClaims: [CLIENTS_READ_CLAIM]
                    }
                ],
                { badge: 'pendingAppointmentRequests', badgeText: 'bekleyen online randevu talebi' }
            )
        ]
    },
    {
        heading: 'Müşteri ve hasta',
        entries: [
            tabbedEntry(
                'Müşteri ve Hasta',
                'fa-solid fa-fw fa-paw',
                [
                    { label: 'Ara', listLabel: 'Müşteri ve Hasta', route: '/panel/patients', claims: [CLIENTS_READ_CLAIM, PETS_READ_CLAIM] },
                    { label: 'Müşteriler', route: '/panel/clients', claims: [CLIENTS_READ_CLAIM] },
                    { label: 'Hastalar', route: '/panel/pets', claims: [PETS_READ_CLAIM] },
                    // Hasta sahiplerinin portaldan gönderdiği KVKK veri talepleri (PORTAL-009): müşteri işinin sekmesi (ADR-004).
                    { label: 'Portal gelen kutusu', route: PORTAL_INBOX_ROUTE, claims: [OWNER_PORTAL_MANAGE_CLAIM], badge: 'openPortalDataRequests' },
                    // Silinen kayıtlar ve geri yükleme (ADR-054 K6): müşteri/hasta listesinin parçası, Ayarlar'da değil (ADR-004); yalnız silme izniyle.
                    { label: 'Silinenler', listLabel: 'Silinen müşteri ve hastalar', route: DELETED_RECORDS_ROUTE, claims: [CLIENTS_DELETE_CLAIM, PETS_DELETE_CLAIM] }
                ],
                { badge: 'openPortalDataRequests', badgeText: 'açık portal veri talebi' }
            )
        ]
    },
    {
        heading: 'Klinik',
        entries: [
            tabbedEntry(
                'Kayıtlar',
                'fa-solid fa-fw fa-notes-medical',
                [
                    { label: 'Muayeneler', route: '/panel/examinations', claims: [EXAMINATIONS_READ_CLAIM] },
                    { label: 'Tedaviler', route: '/panel/treatments', claims: [TREATMENTS_READ_CLAIM] },
                    { label: 'Reçeteler', route: '/panel/prescriptions', claims: [PRESCRIPTIONS_READ_CLAIM] },
                    { label: 'Aşılar', route: '/panel/vaccinations', claims: [VACCINATIONS_READ_CLAIM] },
                    { label: 'Lab sonuçları', route: '/panel/lab-results', claims: [LAB_RESULTS_READ_CLAIM], badge: 'requestedLabResults' },
                    { label: 'Görüntüleme', route: '/panel/imaging', claims: [IMAGING_READ_CLAIM] },
                    { label: 'Yatışlar', route: '/panel/hospitalizations', claims: [HOSPITALIZATIONS_READ_CLAIM] },
                    { label: 'Uygulamalar', route: '/panel/administrations', claims: [ADMINISTRATIONS_READ_CLAIM] },
                    // Cihazdan gelip hastaya bağlanamayan lab ve görüntü sonuçları (ADR-059): lab ve görüntüleme işinin parçası, Kayıtlar'ın sekmesi (ADR-004).
                    { label: 'Eşleşmeyen sonuçlar', listLabel: 'Eşleşmeyen cihaz sonuçları', route: DEVICE_RESULTS_ROUTE, claims: [DEVICE_RESULTS_MANAGE_CLAIM], planFeature: 'DeviceIntegration' }
                ],
                { badge: 'requestedLabResults', badgeText: 'sonuç bekleyen lab istemi' }
            )
        ]
    },
    {
        heading: `${ACCOUNTING_LABEL} ve stok`,
        entries: [
            tabbedEntry(
                ACCOUNTING_LABEL,
                'fa-solid fa-fw fa-wallet',
                [
                    // Kasa günün ilk ve son işi olduğu için ilk sekme (S-05 A); izin ve paket kilidi eski Raporlar › Kasa kartıyla aynı.
                    // Paketi kasayı açmayan klinikte menü bağlantısı kilitsiz ilk sekmeye gider (`menuLinkRoute`).
                    { label: 'Kasa', route: CASH_REGISTER_ROUTE, claims: [CASH_REGISTERS_READ_CLAIM], planFeature: 'CashManagement' },
                    // Müşteriden alınan para; kliniğin yaptığı ödeme (gider) ile karışmasın diye "Tahsilatlar".
                    { label: 'Tahsilatlar', route: '/panel/payments', claims: [PAYMENTS_READ_CLAIM] },
                    // Kliniğin yaptığı ödeme; her pakette açık (kasa kilidinden bağımsız, nakit gider Ana kasaya yazılır).
                    { label: 'Giderler', route: EXPENSES_ROUTE, claims: [EXPENSES_READ_CLAIM] },
                    // M5: tedarikçi cari; gider izinleriyle, her pakette (ödeme gider kaydıdır).
                    { label: 'Tedarikçiler', route: SUPPLIERS_ROUTE, claims: [EXPENSES_READ_CLAIM] },
                    { label: 'Ücretler', route: '/panel/charges', claims: [CHARGES_READ_CLAIM] },
                    { label: 'Ücret bekleyenler', route: '/panel/charges/pending', claims: [CHARGES_READ_CLAIM] },
                    { label: 'Satışlar', route: '/panel/sales', claims: [SALES_READ_CLAIM] },
                    { label: 'e-Belgeler', route: '/panel/e-documents', claims: [EDOCUMENTS_READ_CLAIM], badge: 'eDocumentReminders' }
                ],
                { badge: 'eDocumentReminders', badgeText: 'belgesi kesilmemiş ödenmiş ücret' }
            ),
            tabbedEntry('Stok', 'fa-solid fa-fw fa-boxes-stacked', [
                { label: 'Ürünler', route: '/panel/products', claims: [PRODUCTS_READ_CLAIM] },
                { label: 'Stok durumu', route: '/panel/stocks', claims: [PRODUCTS_READ_CLAIM] },
                { label: 'Stok hareketleri', route: '/panel/stock-movements', claims: [STOCK_MOVEMENTS_READ_CLAIM] },
                { label: 'Mal kabul', route: '/panel/goods-receipts', claims: [STOCK_MOVEMENTS_CREATE_CLAIM] },
                // Sayım farkı düzeltme hareketi olarak yazılır (ADR-056 K7): Mal kabul gibi stok işlemi izniyle görünür.
                { label: 'Stok sayımı', route: '/panel/stock-counts', claims: [STOCK_MOVEMENTS_CREATE_CLAIM] },
                // İlaç rehberi Stok grubunda (ADR-049 açık karar 6 A); her rol okur.
                { label: 'İlaç rehberi', route: '/panel/drug-guide', claims: [DRUG_GUIDE_READ_CLAIM] }
            ])
        ]
    },
    {
        // Ayarlar en alttaki sabit bölümde kalır; Ayarlar herkese açık olduğundan bölüm hiçbir kullanıcıda boşalmaz.
        heading: 'Yönetim',
        pinned: true,
        category: 'Ayarlar',
        entries: [
            {
                label: 'Raporlar',
                category: 'Raporlar',
                icon: 'fa-solid fa-fw fa-chart-line',
                route: REPORTS_ROUTE,
                claims: REPORT_SECTIONS.flatMap((section) => section.entries.flatMap((e) => e.claims ?? []))
            },
            // Yalnız Vetinity platform yöneticisi (ADR-037); klinik kullanıcılarında hiç görünmez.
            { label: 'Satış ortakları', icon: 'fa-solid fa-fw fa-handshake', route: SALES_PARTNERS_ROUTE, claims: [PLATFORM_ADMIN_CLAIM] },
            { label: 'Deneme ölçümleri', icon: 'fa-solid fa-fw fa-chart-simple', route: TRIAL_METRICS_ROUTE, claims: [PLATFORM_ADMIN_CLAIM] },
            { label: 'Çift ödemeler', icon: 'fa-solid fa-fw fa-money-bill-transfer', route: DUPLICATE_PAYMENTS_ROUTE, claims: [PLATFORM_ADMIN_CLAIM] },
            { label: 'Yapay zekâ', icon: 'fa-solid fa-fw fa-wand-magic-sparkles', route: AI_ADMIN_ROUTE, claims: [PLATFORM_ADMIN_CLAIM] },
            { label: 'Klinik adresleri', icon: 'fa-solid fa-fw fa-link', route: CLINIC_ADDRESSES_ROUTE, claims: [PLATFORM_ADMIN_CLAIM] },
            { label: 'Özel geliştirme talepleri', icon: 'fa-solid fa-fw fa-screwdriver-wrench', route: CUSTOM_DEVELOPMENT_ADMIN_ROUTE, claims: [PLATFORM_ADMIN_CLAIM] },
            { label: 'Klinik hesapları', icon: 'fa-solid fa-fw fa-building-circle-xmark', route: TENANT_ACCOUNTS_ROUTE, claims: [PLATFORM_ADMIN_CLAIM] },
            { label: 'Ayarlar', icon: 'fa-solid fa-fw fa-gear', route: SETTINGS_ROUTE }
        ]
    }
];

export const DEFINITION_ENTRIES: readonly CardEntry[] = [
    {
        label: 'Türler',
        icon: 'pi pi-fw pi-tags',
        route: SPECIES_ROUTE,
        claims: [SPECIES_CREATE_CLAIM, SPECIES_UPDATE_CLAIM],
        description: 'Hayvan türlerini yönetin.'
    },
    {
        label: 'Irklar',
        icon: 'pi pi-fw pi-sitemap',
        route: BREEDS_ROUTE,
        claims: [BREEDS_CREATE_CLAIM, BREEDS_UPDATE_CLAIM],
        description: 'Türlere bağlı ırk kayıtlarını yönetin.'
    },
    {
        label: 'Ürün kategorileri',
        icon: 'pi pi-fw pi-folder-open',
        route: PRODUCT_CATEGORIES_ROUTE,
        claims: [PRODUCT_CATEGORIES_READ_CLAIM],
        description: 'Ürünleri gruplayan kategorileri yönetin.'
    },
    {
        label: 'Tanı ve şikâyet sözlüğü',
        icon: 'pi pi-fw pi-list-check',
        route: CLINICAL_TERMS_ROUTE,
        // Yalnız okuyabilen (ör. sekreter) sözlüğü muayene alanında kullanır; kart yönetebilene görünür.
        claims: [CLINICAL_TERMS_CREATE_CLAIM, CLINICAL_TERMS_UPDATE_CLAIM, CLINICAL_TERMS_DEACTIVATE_CLAIM],
        description: 'Muayenede aranan tanı ve şikâyet terimleri; kliniğe özel terim ekleyin.'
    },
    {
        label: 'Muayene şablonları',
        icon: 'pi pi-fw pi-clone',
        route: EXAMINATION_TEMPLATES_ROUTE,
        // Yalnız okuyan/uygulayan şablonu muayenede seçer; kart yönetebilene görünür (sözlük kartıyla aynı ilke).
        claims: [EXAMINATION_TEMPLATES_CREATE_CLAIM, EXAMINATION_TEMPLATES_UPDATE_CLAIM, EXAMINATION_TEMPLATES_DEACTIVATE_CLAIM],
        description: 'Şikâyet, bulgu, plan ve işlem satırlarını tek seçimle dolduran paketler.'
    },
    {
        label: 'Metin parçaları',
        icon: 'pi pi-fw pi-hashtag',
        route: CLINICAL_SNIPPETS_ROUTE,
        // Yalnız okuyan (ör. sekreter) parçayı muayene alanında # ile kullanır; kart yönetebilene görünür (sözlük kartıyla aynı ilke).
        claims: [CLINICAL_SNIPPETS_CREATE_CLAIM, CLINICAL_SNIPPETS_UPDATE_CLAIM, CLINICAL_SNIPPETS_DEACTIVATE_CLAIM],
        description: 'Muayene metin alanında # ile eklenen hazır cümle ve soru setleri.'
    },
    {
        label: 'Yatış konumları',
        icon: 'pi pi-fw pi-building',
        route: HOSPITALIZATION_WARDS_ROUTE,
        // Okuma policy'si sözleşme §10.2 ile aynı (herhangi biri yeter); düzenleme sayfa içinde `Clinics.Update`'e bağlıdır.
        claims: [CLINICS_UPDATE_CLAIM, CLINICS_READ_CLAIM, HOSPITALIZATIONS_READ_CLAIM],
        description: 'Yatış formunda seçilen bölüm ve oda/kafes tanımları; klinik bazlıdır, silinmez, pasife alınır.'
    },
    {
        label: 'Randevu nedenleri',
        icon: 'pi pi-fw pi-tags',
        route: APPOINTMENT_REASONS_ROUTE,
        // Okuma randevu planlama yetkisiyle (sözleşme §2); düzenleme sayfa içinde `Clinics.Update`'e bağlıdır.
        claims: [CLINICS_UPDATE_CLAIM, CLINICS_READ_CLAIM, APPOINTMENTS_CREATE_CLAIM, APPOINTMENTS_RESCHEDULE_CLAIM],
        description: 'Randevu formunda ve online talepte seçilen nedenler; süre önerisi ve uygun hekimler.'
    },
    {
        label: 'Lab testleri',
        icon: 'pi pi-fw pi-filter',
        route: LAB_TESTS_ROUTE,
        // İstemde katalogdan seçim herkesin (LabResults.Read); kart testleri yönetebilene görünür.
        claims: [CLINICS_UPDATE_CLAIM],
        description: 'Hemogram, biyokimya ve kliniğin testleri; parametreler ve türe göre referans aralıkları, ücret bağlantısı.'
    },
    {
        label: 'Muayene ücretleri',
        icon: 'pi pi-fw pi-wallet',
        route: EXAMINATION_FEES_ROUTE,
        // Kuralı klinik yöneticisi yazar; okuma klinik okuma iznine açık (sayfa düzenlemeyi Clinics.Update'e bağlar).
        claims: [CLINICS_UPDATE_CLAIM, CLINICS_READ_CLAIM],
        description: 'Yeni muayenede önerilen ücret: varsayılan ve randevu nedenine göre; ücret bekleyenlere düşer.'
    },
    {
        label: 'Oda ve cihazlar',
        icon: 'pi pi-fw pi-th-large',
        route: APPOINTMENT_RESOURCES_ROUTE,
        // Okuma randevu planlama yetkisiyle (APPOINTMENT_RESOURCES_API_CONTRACT.md §1); düzenleme sayfa içinde `Clinics.Update`'e bağlıdır.
        claims: [CLINICS_UPDATE_CLAIM, CLINICS_READ_CLAIM, APPOINTMENTS_CREATE_CLAIM, APPOINTMENTS_RESCHEDULE_CLAIM],
        description: 'Randevuya atanan oda ve cihazlar (ameliyathane, röntgen, ultrason); takvimde ayrı sütun, aynı anda kapasite kadar randevu.'
    },
    {
        label: 'Aşı takvimi',
        icon: 'pi pi-fw pi-calendar-plus',
        route: VACCINATION_SCHEDULE_ROUTE,
        // Öneriyi hasta kartında hekim kullanır; kart takvimi yönetebilene görünür (sözlük kartıyla aynı ilke). Paket kilidi sayfadadır.
        claims: [VACCINE_DEFINITIONS_UPDATE_CLAIM],
        planFeature: 'VaccinationWizard',
        description: 'Türe göre aşıların başlangıç haftası, doz sayısı ve tekrarı; hasta kartında aşı planı önerisi buradan çıkar.'
    },
    {
        label: 'Kasalar ve gelir/gider türleri',
        icon: 'pi pi-fw pi-box',
        route: CASH_REGISTER_DEFINITIONS_ROUTE,
        // Kasaları kasa yöneticisi kasa paketinde düzenler (paket kilidi sayfanın Kasalar bölümünde); gelir/gider türleri gider kaydının da
        // parçası olduğundan gider giren de düzenler, her pakette (FIN-010).
        claims: [CASH_REGISTERS_MANAGE_CLAIM, EXPENSES_CREATE_CLAIM],
        description: 'Kasalar ve gelir/gider türleri (kira, maaş, kasaya giriş/çıkış); silinmez, pasife alınır.'
    }
];

export const SETTINGS_SECTIONS: readonly CardSection[] = [
    {
        label: 'Hesap',
        entries: [
            { label: 'Hesabım', icon: 'pi pi-fw pi-user', route: '/panel/settings/account', description: 'Profil bilgileriniz ve parolanız.' },
            {
                label: 'Abonelik',
                icon: 'pi pi-fw pi-wallet',
                route: SUBSCRIPTION_ROUTE,
                claims: [SUBSCRIPTIONS_READ_CLAIM, SUBSCRIPTIONS_MANAGE_CLAIM],
                description: 'Plan, deneme süresi ve ödeme durumu.'
            },
            {
                label: 'Size özel geliştirmeler',
                icon: 'pi pi-fw pi-wrench',
                route: CUSTOM_DEVELOPMENT_ROUTE,
                claims: [CUSTOM_DEVELOPMENT_REQUESTS_MANAGE_CLAIM],
                planFeature: 'CustomDevelopment',
                description: 'Vetinity içindeki ekran, rapor ve çıktılar için düzenleme talebi açın, durumunu izleyin.'
            }
        ]
    },
    {
        label: 'Klinik ve kurum',
        entries: [
            { label: 'Klinikler', icon: 'pi pi-fw pi-building', route: '/panel/settings/clinics', claims: [CLINICS_READ_CLAIM], description: 'Kuruma bağlı klinikler.' },
            {
                label: 'KVKK metinleri',
                icon: 'pi pi-fw pi-file-edit',
                route: '/panel/settings/kvkk-form',
                claims: [CLINICS_UPDATE_CLAIM],
                description: 'Müşteriye verilen açık rıza formu ve aydınlatma metninin aktif klinikteki metinleri.'
            },
            {
                label: 'Online randevu',
                icon: 'pi pi-fw pi-globe',
                route: ONLINE_BOOKING_SETTINGS_ROUTE,
                claims: [CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM],
                description: 'Online talebi açıp kapatma, kliniğe özel bağlantı ve sahibe giden e-posta şablonları.'
            },
            {
                label: 'Web sayfam',
                icon: 'pi pi-fw pi-desktop',
                route: CLINIC_SITE_ROUTE,
                claims: [CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM],
                description: 'Kliniğinizin web sitesini oluşturun, yayınlayın ve bağlantısını paylaşın.'
            },
            {
                label: 'Veteriner bul',
                icon: 'pi pi-fw pi-map-marker',
                route: VET_FINDER_SETTINGS_ROUTE,
                claims: [CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM],
                description: 'Hasta sahipleri kliniğinizi il, ilçe ve hizmete göre bulsun; listelenmeyi açıp kapatın.'
            },
            {
                label: 'e-Belge',
                icon: 'pi pi-fw pi-file-export',
                route: E_DOCUMENT_SETTINGS_ROUTE,
                claims: [CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM],
                description: 'e-SMM, e-Arşiv ve e-Fatura: entegratör bağlantısı, belge türleri ve otomatik e-belge.'
            },
            {
                label: 'Cihazlar ve köprü',
                icon: 'pi pi-fw pi-server',
                route: DEVICE_BRIDGES_ROUTE,
                claims: [DEVICE_BRIDGES_MANAGE_CLAIM],
                planFeature: 'DeviceIntegration',
                description: 'Röntgen, hemogram ve biyokimya cihazlarının sonuçlarını klinikteki köprü bilgisayarıyla hasta kartına aktarın.'
            },
            {
                label: 'Yapay zekâ',
                icon: 'pi pi-fw pi-sparkles',
                route: AI_SETTINGS_ROUTE,
                claims: [CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM],
                description: 'Yapay zekâyı klinik için açıp kapatma, bu ayın kredisi ve eklenen krediler.'
            },
            {
                label: 'Hasta sahibi portalı',
                icon: 'pi pi-mobile',
                route: CLINIC_PORTAL_SETTINGS_ROUTE,
                claims: [CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM],
                planFeature: 'OwnerPortal',
                description: 'Portalı klinik için açıp kapatma ve hasta sahibine giden bildirimlerin kanalları.'
            },
            {
                label: 'Kurum ayarları',
                icon: 'pi pi-fw pi-building',
                route: '/panel/settings/organization',
                // Kurum ve fatura bilgisi işletme yöneticisinde; klinik yöneticisi davet ve üye yönetir ama bu sayfayı değiştiremez.
                claims: [TENANT_MANAGEMENT_CLAIM, SUBSCRIPTIONS_MANAGE_CLAIM],
                requireAllClaims: true,
                description: 'Kurum ve fatura bilgileri.'
            },
            { label: 'Kurum üyeleri', icon: 'pi pi-fw pi-users', route: '/panel/settings/members', claims: [TENANT_MANAGEMENT_CLAIM], description: 'Üyeler ve rolleri.' },
            { label: 'Davetler', icon: 'pi pi-fw pi-list', route: '/panel/settings/invites/list', claims: [TENANT_MANAGEMENT_CLAIM], description: 'Gönderilen davetler.' },
            { label: 'Davet oluştur', icon: 'pi pi-fw pi-user-plus', route: '/panel/settings/invites', claims: [TENANT_MANAGEMENT_CLAIM], description: 'Kuruma yeni üye davet edin.' }
        ]
    },
    {
        label: 'İletişim',
        entries: [
            { label: 'Hatırlatmalar', icon: 'pi pi-fw pi-bell', route: REMINDERS_SETTINGS_ROUTE, claims: [REMINDERS_READ_CLAIM], description: 'Hatırlatma ayarları.' },
            { label: 'Hatırlatma geçmişi', icon: 'pi pi-fw pi-history', route: '/panel/settings/reminders/logs', claims: [REMINDERS_READ_CLAIM], description: 'Gönderilen hatırlatmaların kaydı.' },
            {
                label: 'WhatsApp',
                icon: 'pi pi-fw pi-whatsapp',
                route: WHATSAPP_SETTINGS_ROUTE,
                claims: [CLINICS_UPDATE_CLAIM],
                description: 'Randevu ve aşı hatırlatmaları kliniğin WhatsApp numarasından otomatik gitsin: bağlantı, şablonlar ve gönderim geçmişi.'
            }
        ]
    },
    {
        label: 'Tanımlar',
        entries: [
            {
                label: 'Tanımlar',
                icon: 'pi pi-fw pi-book',
                route: DEFINITIONS_ROUTE,
                claims: DEFINITION_ENTRIES.flatMap((e) => e.claims ?? []),
                description: 'Tür, ırk, ürün kategorisi, tanı/şikâyet sözlüğü, muayene şablonları, metin parçaları, yatış konumları, oda ve cihazlar, kasalar gibi referans kayıtları.'
            }
        ]
    },
    {
        label: 'Veri',
        entries: [
            {
                label: 'Veri içe aktarma',
                icon: 'pi pi-fw pi-upload',
                route: IMPORTS_ROUTE,
                claims: [IMPORTS_READ_CLAIM],
                description: 'Eski sistemdeki müşteri, hasta ve aşı kayıtlarını Excel, CSV ya da E-vet ve Kolayvet dosyalarıyla aktarın.'
            },
            {
                label: 'API erişimi',
                icon: 'pi pi-fw pi-key',
                route: API_ACCESS_ROUTE,
                claims: [API_KEYS_MANAGE_CLAIM],
                planFeature: 'ExternalApi',
                description: 'Kendi yazılımınızın kayıtları okuması için kliniğe özel anahtar oluşturun ve iptal edin.'
            },
            {
                label: 'Verimi dışa aktar',
                icon: 'pi pi-fw pi-download',
                route: DATA_EXPORT_ROUTE,
                claims: [DATA_EXPORT_MANAGE_CLAIM],
                description: 'Kurumunuzun tüm kayıtlarını tek pakette (ZIP içinde CSV dosyaları) indirin.'
            }
        ]
    }
];

/** Öğenin sahip olduğu rotalar: birleşik öğede sekmelerin, değilse kendi yolu. */
function entryRoutes(entry: MenuEntry): readonly string[] {
    return entry.tabs?.map((tab) => tab.route) ?? [entry.route];
}

/** Yol, menü yolunun kendisi ya da alt yolu (detay, form) mu. */
function coversPath(path: string, route: string): boolean {
    return path === route || path.startsWith(`${route}/`);
}

/** Adresi (sorgu ve parça hariç) kapsayan en uzun menü yolunun grubu ve girişi; eşleşme yoksa `undefined`. */
function matchForUrl(groups: readonly MenuGroup[], url: string): { group: MenuGroup; entry: MenuEntry } | undefined {
    const path = url.split(/[?#]/)[0];
    let best: { group: MenuGroup; entry: MenuEntry } | undefined;
    let bestLength = -1;

    for (const group of groups) {
        for (const entry of group.entries) {
            for (const route of entryRoutes(entry)) {
                if (coversPath(path, route) && route.length > bestLength) {
                    best = { group, entry };
                    bestLength = route.length;
                }
            }
        }
    }

    return best;
}

/** Adresi kapsayan menü girişi; menüde olmayan adres için `undefined`. */
export function entryForUrl(groups: readonly MenuGroup[], url: string): MenuEntry | undefined {
    return matchForUrl(groups, url)?.entry;
}

/** Adresi kapsayan en uzun menü yolunun grubu; eşleşme yoksa `undefined`. */
export function groupForUrl(groups: readonly MenuGroup[], url: string): MenuGroup | undefined {
    return matchForUrl(groups, url)?.group;
}

/** Sayfa başlığı üstündeki kategori etiketi: girişin kendi kategorisi, yoksa grubun adı; menüde olmayan adres için `undefined`. */
export function categoryForUrl(groups: readonly MenuGroup[], url: string): string | undefined {
    const match = matchForUrl(groups, url);

    return match?.entry.category ?? match?.group.label ?? match?.group.category;
}

/**
 * Adresin (sorgu ve parça hariç) tam karşılığı olan listenin adı: menü sekmesi, menü öğesi ya da Ayarlar, Tanımlar
 * veya Rapor Merkezi kartı. Başlık üstündeki geri bağlantısının yazısı buradan gelir; karşılık yoksa `undefined`.
 */
export function listLabelForUrl(url: string): string | undefined {
    const path = url.split(/[?#]/)[0];
    const entries = MENU_GROUPS.flatMap((g) => g.entries);
    const tab = entries.flatMap((e) => e.tabs ?? []).find((t) => t.route === path);

    if (tab) {
        return tab.listLabel ?? tab.label;
    }

    const cards = [...SETTINGS_SECTIONS, ...REPORT_SECTIONS].flatMap((s) => s.entries);

    return [...entries, ...cards, ...DEFINITION_ENTRIES].find((e) => e.route === path)?.label;
}

type HasClaim = (claim: string) => boolean;

/** Öğenin izin kuralı tek yerde: menü, kartlar ve rota korumaları bunu kullanır. */
export function canAccessEntry(e: NavigationEntry, hasClaim: HasClaim): boolean {
    const base = !e.claims?.length || (e.requireAllClaims ? e.claims.every(hasClaim) : e.claims.some(hasClaim));

    return base && (!e.alsoAnyOfClaims?.length || e.alsoAnyOfClaims.some(hasClaim));
}

export function visibleEntries<T extends NavigationEntry>(entries: readonly T[], hasClaim: HasClaim): T[] {
    return entries.filter((e) => canAccessEntry(e, hasClaim));
}

/** İzne göre süzer; hiç girişi kalmayan grup/bölüm düşer. */
export function visibleGroups<T extends { readonly entries: readonly NavigationEntry[] }>(groups: readonly T[], hasClaim: HasClaim): T[] {
    return groups.map((g) => ({ ...g, entries: visibleEntries(g.entries, hasClaim) })).filter((g) => g.entries.length > 0);
}

/**
 * Menü bağlantısının gittiği yol: birleşik öğede yetkili ve paketi açık ilk sekme (hepsi kilitliyse yetkili ilk sekme; tek sekme
 * kalırsa doğrudan o), değilse öğenin yolu. Paket bilgisi verilmezse sekmeler kilitsiz sayılır.
 */
export function menuLinkRoute(entry: MenuEntry, hasClaim: HasClaim, isPlanLocked: (feature: PlanFeatureCode) => boolean = () => false): string {
    const tabs = entry.tabs ? visibleEntries(entry.tabs, hasClaim) : [];
    const open = tabs.find((tab) => !tab.planFeature || !isPlanLocked(tab.planFeature));

    return (open ?? tabs[0])?.route || entry.route;
}

/** Menüdeki ilk erişilebilir öğenin yolu; açılış kuralı `panelHomeRoute` içindedir, bu onun son seçeneğidir. */
export function firstAccessibleRoute(groups: readonly MenuGroup[], hasClaim: HasClaim): string | undefined {
    const first = visibleGroups(groups, hasClaim)[0]?.entries[0];

    return first && menuLinkRoute(first, hasClaim);
}

/**
 * Adres bir birleşik öğenin liste sayfasıysa sekme çubuğu: yetkili sekmeler ve etkin sekme.
 * Detay ve form adreslerinde, ya da yalnız tek sekme yetkiliyken `undefined`.
 */
export function tabsForUrl(groups: readonly MenuGroup[], url: string, hasClaim: HasClaim): { tabs: MenuTab[]; active: MenuTab } | undefined {
    const path = url.split(/[?#]/)[0];
    const entry = groups.flatMap((g) => g.entries).find((e) => e.tabs?.some((tab) => tab.route === path));
    const tabs = entry ? switchableTabs(entry, hasClaim) : [];
    const active = tabs.find((tab) => tab.route === path);

    return active ? { tabs, active } : undefined;
}

/** Öğenin aralarında geçiş yapılabilen sekmeleri: yetkili sekmeler, en az iki tane ise; değilse boş (sekme çubuğu ve alt sayfa paneli çıkmaz). */
function switchableTabs(entry: MenuEntry, hasClaim: HasClaim): MenuTab[] {
    const tabs = entry.tabs ? visibleEntries(entry.tabs, hasClaim) : [];

    return tabs.length > 1 ? tabs : [];
}

/**
 * Menü satırının alt sayfa paneli (flyout): sekme çubuğuyla aynı yetkili sekmeler ve adresi kapsayan etkin sekme
 * (liste sayfasında sekmenin kendisi, detay ve formda listesinin sekmesi). Sekmesiz öğede ya da tek sekme yetkiliyken `undefined`.
 */
export function flyoutTabsFor(entry: MenuEntry, url: string, hasClaim: HasClaim): { tabs: MenuTab[]; active?: MenuTab } | undefined {
    const tabs = switchableTabs(entry, hasClaim);

    if (!tabs.length) {
        return undefined;
    }

    const path = url.split(/[?#]/)[0];
    const active = tabs.filter((tab) => coversPath(path, tab.route)).sort((a, b) => b.route.length - a.route.length)[0];

    return { tabs, active };
}
