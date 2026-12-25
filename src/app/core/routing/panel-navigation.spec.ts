import {
    canAccessEntry,
    categoryForUrl,
    DEFINITION_ENTRIES,
    entryForUrl,
    firstAccessibleRoute,
    flyoutTabsFor,
    groupForUrl,
    listLabelForUrl,
    MANAGER_LEVEL_CLAIM,
    MENU_GROUPS,
    menuLinkRoute,
    MONEY_HANDLING_CLAIMS,
    REPORT_SECTIONS,
    SETTINGS_SECTIONS,
    tabsForUrl,
    visibleEntries,
    visibleGroups
} from './panel-navigation';
import { PLATFORM_ADMIN_CLAIM } from '@/app/core/auth/operation-claims.constants';

/** Klinik kullanıcısının alabileceği en geniş izin kümesi; platform yöneticisi claim'i izin değildir (ADR-037). */
const allClaims = new Set<string>([...MENU_GROUPS, ...SETTINGS_SECTIONS].flatMap((g) => g.entries.flatMap((e) => e.claims ?? [])).filter((c) => c !== PLATFORM_ADMIN_CLAIM));
const labels = (
    groups: {
        entries: readonly {
            label: string;
        }[];
    }[]
) => groups.flatMap((g) => g.entries.map((e) => e.label));
const only =
    (...claims: string[]) =>
    (c: string) =>
        claims.includes(c);
const entry = (label: string) => MENU_GROUPS.flatMap((g) => g.entries).find((e) => e.label === label)!;

describe('panel-navigation — kayıt defteri kartları', () => {
    const cards = (claims: string[]) => labels(visibleGroups(REPORT_SECTIONS, (c) => claims.includes(c)));

    it('çok izne bağlı kartlar izinlerin hepsi birlikte varsa görünür', () => {
        expect(cards(['StockMovements.Read'])).toEqual(['Aşı Kayıt Defteri', 'İlaç Kayıt Defteri']);
        expect(cards(['StockMovements.Read', 'Administrations.Read'])).toContain('Narkotik ve Psikotropik Defteri');
        expect(cards(['Administrations.Read', 'Vaccinations.Read'])).not.toContain('Aşı Bilgi Raporu');
        expect(cards(['Administrations.Read', 'Vaccinations.Read', 'Products.Read'])).toContain('Aşı Bilgi Raporu');
    });
});

describe('panel-navigation', () => {
    it('en geniş izinle menü ADR-023 bölümlerindedir; Yönetim bölümü (Ayarlar dahil) en alta sabitlenir', () => {
        const groups = visibleGroups(MENU_GROUPS, (c) => allClaims.has(c));

        expect(groups.map((g) => [g.heading, labels([g])])).toEqual([
            ['Günlük iş', ['Bugün', 'Mesajlar', 'Randevular']],
            ['Müşteri ve hasta', ['Müşteri ve Hasta']],
            ['Klinik', ['Kayıtlar']],
            ['Muhasebe ve stok', ['Muhasebe', 'Stok']],
            ['Yönetim', ['Raporlar', 'Ayarlar']]
        ]);
        expect(groups.every((g) => g.label === undefined)).toBe(true);
        const last = groups[groups.length - 1];

        expect(last.pinned).toBe(true);
        expect(groups.filter((g) => g.pinned)).toHaveLength(1);
    });

    it('tüm girişleri izinle gizlenen bölüm başlığıyla birlikte düşer', () => {
        const headings = (hasClaim: (c: string) => boolean) => visibleGroups(MENU_GROUPS, hasClaim).map((g) => g.heading);

        expect(headings(() => false)).toEqual(['Yönetim']);
        expect(headings(only('Pets.Read'))).toEqual(['Müşteri ve hasta', 'Yönetim']);
        expect(headings(only('Appointments.Read', 'Products.Read'))).toEqual(['Günlük iş', 'Muhasebe ve stok', 'Yönetim']);
    });

    it('her menü öğesinin simgesi ayrıdır (simge şeridinde öğeler ayırt edilebilir)', () => {
        const icons = MENU_GROUPS.flatMap((g) => g.entries.map((e) => e.icon));

        expect(new Set(icons).size).toBe(icons.length);
    });

    it('sayaç Bugün, Mesajlar, Randevular, Müşteri ve Hasta ve Kayıtlar öğelerinde; Talepler, Portal gelen kutusu ve Lab sekmelerinde tanımlıdır', () => {
        const badged = MENU_GROUPS.flatMap((g) => g.entries).filter((e) => e.badge);

        expect(badged.map((e) => [e.label, e.badge])).toEqual([
            ['Bugün', 'waitingVisits'],
            ['Mesajlar', 'awaitingMessages'],
            ['Randevular', 'pendingAppointmentRequests'],
            ['Müşteri ve Hasta', 'openPortalDataRequests'],
            ['Kayıtlar', 'requestedLabResults'],
            ['Muhasebe', 'eDocumentReminders']
        ]);
        expect(
            entry('Muhasebe')
                .tabs!.filter((t) => t.badge)
                .map((t) => [t.label, t.badge])
        ).toEqual([['e-Belgeler', 'eDocumentReminders']]);
        expect(
            entry('Müşteri ve Hasta')
                .tabs!.filter((t) => t.badge)
                .map((t) => [t.label, t.badge])
        ).toEqual([['Portal gelen kutusu', 'openPortalDataRequests']]);
        expect(
            entry('Kayıtlar')
                .tabs!.filter((t) => t.badge)
                .map((t) => [t.label, t.badge])
        ).toEqual([['Lab sonuçları', 'requestedLabResults']]);
        expect(
            entry('Randevular')
                .tabs!.filter((t) => t.badge)
                .map((t) => [t.label, t.badge])
        ).toEqual([['Talepler', 'pendingAppointmentRequests']]);
    });

    it('birleşik öğelerin sekmeleri mevcut liste rotalarıdır', () => {
        const tabs = (label: string) => entry(label).tabs!.map((t) => [t.label, t.route]);

        expect(tabs('Müşteri ve Hasta')).toEqual([
            ['Ara', '/panel/patients'],
            ['Müşteriler', '/panel/clients'],
            ['Hastalar', '/panel/pets'],
            ['Portal gelen kutusu', '/panel/portal-inbox'],
            ['Silinenler', '/panel/patients/deleted']
        ]);
        expect(tabs('Randevular')).toEqual([
            ['Liste', '/panel/appointments'],
            ['Takvim', '/panel/appointments/calendar'],
            ['Talepler', '/panel/appointments/requests'],
            ['Bekleme listesi', '/panel/appointments/waitlist'],
            ['Hatırlatmalar', '/panel/appointments/reminders']
        ]);
        expect(tabs('Muhasebe')).toEqual([
            ['Kasa', '/panel/cash-registers'],
            ['Tahsilatlar', '/panel/payments'],
            ['Giderler', '/panel/expenses'],
            ['Tedarikçiler', '/panel/suppliers'],
            ['Ücretler', '/panel/charges'],
            ['Ücret bekleyenler', '/panel/charges/pending'],
            ['Satışlar', '/panel/sales'],
            ['e-Belgeler', '/panel/e-documents']
        ]);
        expect(tabs('Stok').map(([l]) => l)).toEqual(['Ürünler', 'Stok durumu', 'Stok hareketleri', 'Mal kabul', 'Stok sayımı', 'İlaç rehberi']);
        expect(tabs('Kayıtlar').map(([l]) => l)).toEqual(['Muayeneler', 'Tedaviler', 'Reçeteler', 'Aşılar', 'Lab sonuçları', 'Görüntüleme', 'Yatışlar', 'Uygulamalar', 'Eşleşmeyen sonuçlar']);
    });

    it('Tür, Irk ve Kategori ana menüde yer almaz', () => {
        const groups = visibleGroups(MENU_GROUPS, (c) => allClaims.has(c));

        expect(labels(groups)).not.toContain('Türler');
        expect(labels(groups)).not.toContain('Irklar');
        expect(labels(groups)).not.toContain('Kategoriler');
    });

    it('Satış ortakları, Deneme ölçümleri, Çift ödemeler, Klinik adresleri ve Özel geliştirme talepleri yalnız platform yöneticisine, Yönetim bölümünde görünür (ADR-037, TRIAL-008, ADR-045, TIER-010)', () => {
        const clinic = visibleGroups(MENU_GROUPS, (c) => allClaims.has(c));
        const platform = visibleGroups(MENU_GROUPS, (c) => allClaims.has(c) || c === PLATFORM_ADMIN_CLAIM);

        expect(labels(clinic)).not.toContain('Satış ortakları');
        expect(labels(clinic)).not.toContain('Deneme ölçümleri');
        expect(labels(clinic)).not.toContain('Çift ödemeler');
        expect(labels(clinic)).not.toContain('Klinik adresleri');
        expect(labels(clinic)).not.toContain('Özel geliştirme talepleri');
        expect(labels(clinic)).not.toContain('Yapay zekâ');
        expect(labels(clinic)).not.toContain('Klinik hesapları');
        expect(platform.find((g) => g.heading === 'Yönetim')!.entries.map((e) => e.label)).toEqual([
            'Raporlar',
            'Satış ortakları',
            'Deneme ölçümleri',
            'Çift ödemeler',
            'Yapay zekâ',
            'Klinik adresleri',
            'Özel geliştirme talepleri',
            'Klinik hesapları',
            'Ayarlar'
        ]);
        expect(entryForUrl(MENU_GROUPS, '/panel/sales-partners/p1')?.label).toBe('Satış ortakları');
        expect(entryForUrl(MENU_GROUPS, '/panel/trial-metrics')?.label).toBe('Deneme ölçümleri');
        expect(entryForUrl(MENU_GROUPS, '/panel/duplicate-payments')?.label).toBe('Çift ödemeler');
        expect(entryForUrl(MENU_GROUPS, '/panel/ai-admin')?.label).toBe('Yapay zekâ');
        expect(entryForUrl(MENU_GROUPS, '/panel/clinic-addresses')?.label).toBe('Klinik adresleri');
        expect(entryForUrl(MENU_GROUPS, '/panel/custom-development-requests')?.label).toBe('Özel geliştirme talepleri');
        expect(entryForUrl(MENU_GROUPS, '/panel/tenant-accounts/t1')?.label).toBe('Klinik hesapları');
    });

    it('Size özel geliştirmeler kartı Ayarlar > Hesap altında yalnız CustomDevelopmentRequests.Manage ile görünür; menüye öğe eklenmez', () => {
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('Subscriptions.Read', 'Tenants.InviteCreate')))).not.toContain('Size özel geliştirmeler');
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('CustomDevelopmentRequests.Manage')))).toContain('Size özel geliştirmeler');
        expect(labels(visibleGroups(MENU_GROUPS, only('CustomDevelopmentRequests.Manage')))).toEqual(['Ayarlar']);
        expect(listLabelForUrl('/panel/settings/custom-development')).toBe('Size özel geliştirmeler');
    });

    it('izin yoksa yalnız Ayarlar kalır; İşletme performansı (Raporlar) yönetici düzeyi izniyle görünür, Özet menüde yok (ADR-052)', () => {
        expect(labels(visibleGroups(MENU_GROUPS, () => false))).toEqual(['Ayarlar']);
        expect(labels(visibleGroups(MENU_GROUPS, only(MANAGER_LEVEL_CLAIM)))).toEqual(['Raporlar', 'Ayarlar']);
    });

    it('Bugün yalnız Visits.Read ile görünür; birleşik öğe en az bir sekmesi yetkiliyse görünür', () => {
        const groups = visibleGroups(MENU_GROUPS, only('Visits.Read', 'Clients.Read'));

        expect(labels(groups)).toEqual(['Bugün', 'Müşteri ve Hasta', 'Raporlar', 'Ayarlar']);
    });

    it('menü bağlantısı yetkili ilk sekmeye açılır', () => {
        expect(menuLinkRoute(entry('Müşteri ve Hasta'), () => true)).toBe('/panel/patients');
        expect(menuLinkRoute(entry('Müşteri ve Hasta'), only('Pets.Read'))).toBe('/panel/patients');
        expect(menuLinkRoute(entry('Randevular'), only('Appointments.Read'))).toBe('/panel/appointments');
        expect(menuLinkRoute(entry('Stok'), only('StockMovements.Read'))).toBe('/panel/stock-movements');
        expect(menuLinkRoute(entry('Bugün'), () => true)).toBe('/panel/today');
    });

    it('Muhasebe bağlantısı Kasa sekmesine açılır; kasa paketi kilitliyse kilitsiz ilk sekmeye, hepsi kilitliyse yetkili ilk sekmeye', () => {
        expect(menuLinkRoute(entry('Muhasebe'), () => true)).toBe('/panel/cash-registers');
        expect(
            menuLinkRoute(
                entry('Muhasebe'),
                () => true,
                (f) => f === 'CashManagement'
            )
        ).toBe('/panel/payments');
        expect(menuLinkRoute(entry('Muhasebe'), only('CashRegisters.Read'), () => true)).toBe('/panel/cash-registers');
    });

    it('Ayarlar kartları izne göre süzülür; Tanımlar yalnız tanım izni varken görünür', () => {
        const none = labels(visibleGroups(SETTINGS_SECTIONS, () => false));

        expect(none).toEqual(['Hesabım']);
        const withCategory = labels(visibleGroups(SETTINGS_SECTIONS, (c) => c === 'ProductCategories.Read'));

        expect(withCategory).toEqual(['Hesabım', 'Tanımlar']);
    });

    it('sözlük kartı Tanımlar altında yönetim izniyle görünür; yalnız okuma izni kart açmaz', () => {
        expect(visibleEntries(DEFINITION_ENTRIES, only('ClinicalTerms.Read'))).toEqual([]);
        expect(visibleEntries(DEFINITION_ENTRIES, only('ClinicalTerms.Create')).map((e) => e.route)).toEqual(['/panel/settings/definitions/clinical-terms']);
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('ClinicalTerms.Deactivate')))).toContain('Tanımlar');
        expect(labels(visibleGroups(MENU_GROUPS, only('ClinicalTerms.Create')))).toEqual(['Ayarlar']);
    });

    it('muayene şablonları kartı Tanımlar altında yönetim izniyle görünür; okuma/uygulama izni kart açmaz', () => {
        expect(visibleEntries(DEFINITION_ENTRIES, only('ExaminationTemplates.Read', 'ExaminationTemplates.Apply'))).toEqual([]);
        expect(visibleEntries(DEFINITION_ENTRIES, only('ExaminationTemplates.Update')).map((e) => e.route)).toEqual(['/panel/settings/definitions/examination-templates']);
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('ExaminationTemplates.Deactivate')))).toContain('Tanımlar');
    });

    it('metin parçaları kartı Tanımlar altında yönetim izniyle görünür; yalnız okuma izni kart açmaz', () => {
        expect(visibleEntries(DEFINITION_ENTRIES, only('ClinicalSnippets.Read'))).toEqual([]);
        expect(visibleEntries(DEFINITION_ENTRIES, only('ClinicalSnippets.Create')).map((e) => e.route)).toEqual(['/panel/settings/definitions/clinical-snippets']);
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('ClinicalSnippets.Deactivate')))).toContain('Tanımlar');
    });

    it('Veri içe aktarma kartı Ayarlar altında yalnız Imports.Read ile görünür; menüye öğe eklenmez', () => {
        expect(labels(visibleGroups(SETTINGS_SECTIONS, () => false))).not.toContain('Veri içe aktarma');
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('Imports.Read')))).toContain('Veri içe aktarma');
        expect(labels(visibleGroups(MENU_GROUPS, only('Imports.Read')))).toEqual(['Ayarlar']);
    });

    it('API erişimi kartı Ayarlar altında yalnız ApiKeys.Manage ile görünür; menüye öğe eklenmez', () => {
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('Clinics.Update', 'Tenants.InviteCreate')))).not.toContain('API erişimi');
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('ApiKeys.Manage')))).toContain('API erişimi');
        expect(labels(visibleGroups(MENU_GROUPS, only('ApiKeys.Manage')))).toEqual(['Ayarlar']);
        expect(listLabelForUrl('/panel/settings/api-access')).toBe('API erişimi');
    });

    it('Cihazlar ve köprü kartı Ayarlar altında DeviceBridges.Manage ile; eşleşmeyen sonuçlar Kayıtlar sekmesi DeviceResults.Manage ile', () => {
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('DeviceResults.Manage')))).not.toContain('Cihazlar ve köprü');
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('DeviceBridges.Manage')))).toContain('Cihazlar ve köprü');
        expect(labels(visibleGroups(MENU_GROUPS, only('DeviceBridges.Manage')))).toEqual(['Ayarlar']);
        expect(labels(visibleGroups(MENU_GROUPS, only('DeviceResults.Manage')))).toEqual(['Kayıtlar', 'Ayarlar']);
        expect(listLabelForUrl('/panel/settings/devices')).toBe('Cihazlar ve köprü');
        expect(listLabelForUrl('/panel/device-results')).toBe('Eşleşmeyen cihaz sonuçları');
        expect(categoryForUrl(MENU_GROUPS, '/panel/device-results')).toBe('Kayıtlar');
    });

    it('KVKK metinleri kartı Ayarlar altında yalnız Clinics.Update ile görünür; menüye öğe eklenmez', () => {
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('Clinics.Read', 'Clients.Read')))).not.toContain('KVKK metinleri');
        expect(labels(visibleGroups(SETTINGS_SECTIONS, only('Clinics.Update')))).toContain('KVKK metinleri');
        expect(labels(visibleGroups(MENU_GROUPS, only('Clinics.Update')))).toEqual(['Ayarlar']);
        expect(listLabelForUrl('/panel/settings/kvkk-form')).toBe('KVKK metinleri');
    });

    it('menüde tek Raporlar girişi vardır; ayrı rapor öğeleri yoktur', () => {
        const all = labels(visibleGroups(MENU_GROUPS, (c) => allClaims.has(c)));

        expect(all.filter((l) => l === 'Raporlar')).toHaveLength(1);
        expect(all.filter((l) => l.endsWith('Raporu'))).toEqual([]);
    });

    it('Raporlar girişi herhangi bir rapor izniyle görünür, hiçbiriyle görünmez', () => {
        expect(labels(visibleGroups(MENU_GROUPS, (c) => c === 'Vaccinations.Read'))).toContain('Raporlar');
        expect(labels(visibleGroups(MENU_GROUPS, () => false))).not.toContain('Raporlar');
    });

    it('firstAccessibleRoute menü sırasıyla ilk yetkili öğenin yolunu verir', () => {
        expect(firstAccessibleRoute(MENU_GROUPS, () => true)).toBe('/panel/today');
        expect(firstAccessibleRoute(MENU_GROUPS, only('Clients.Read', 'Pets.Read'))).toBe('/panel/patients');
        expect(firstAccessibleRoute(MENU_GROUPS, only(MANAGER_LEVEL_CLAIM, 'Pets.Read'))).toBe('/panel/patients');
        // Bugün izni olmayan yönetici de Raporlar'da açılır (panelHomeRoute, ADR-052); bu yalnız menü sırasıdır.
        expect(firstAccessibleRoute(MENU_GROUPS, only(MANAGER_LEVEL_CLAIM))).toBe('/panel/reports');
        expect(firstAccessibleRoute(MENU_GROUPS, () => false)).toBe('/panel/settings');
    });

    it('entryForUrl sekme adreslerini ve alt yollarını birleşik öğeye bağlar', () => {
        const label = (url: string) => entryForUrl(MENU_GROUPS, url)?.label;

        expect(label('/panel/pets/abc?tab=1')).toBe('Müşteri ve Hasta');
        expect(label('/panel/clients?x=1')).toBe('Müşteri ve Hasta');
        expect(label('/panel/patients')).toBe('Müşteri ve Hasta');
        expect(label('/panel/appointments/calendar')).toBe('Randevular');
        expect(label('/panel/appointments/new')).toBe('Randevular');
        expect(label('/panel/administrations')).toBe('Kayıtlar');
        expect(label('/panel/reports/payments')).toBe('Raporlar');
        expect(label('/panel/petsx')).toBeUndefined();
    });

    it('groupForUrl menüde olmayan adres için undefined, Ayarlar için sabitlenen grubu verir', () => {
        expect(groupForUrl(MENU_GROUPS, '/panel/today')?.label).toBeUndefined();
        expect(groupForUrl(MENU_GROUPS, '/panel/today')?.pinned).toBeUndefined();
        expect(groupForUrl(MENU_GROUPS, '/panel/settings/account')?.pinned).toBe(true);
        expect(groupForUrl(MENU_GROUPS, '/panel/petsx')).toBeUndefined();
    });

    it('her menü öğesinin sayfa başlığı kategorisi vardır; bölüm başlığı kategori olarak kullanılmaz', () => {
        for (const group of MENU_GROUPS) {
            for (const item of group.entries) {
                const category = categoryForUrl(MENU_GROUPS, item.route);

                expect(category, item.label).toBeTruthy();
                expect(category).not.toBe(group.heading);
            }
        }
    });

    it('categoryForUrl öğenin adını, kategorisiz öğede grup kategorisini verir', () => {
        const category = (url: string) => categoryForUrl(MENU_GROUPS, url);

        expect(category('/panel/appointments')).toBe('Randevular');
        expect(category('/panel/appointments/calendar')).toBe('Randevular');
        expect(category('/panel/payments')).toBe('Muhasebe');
        expect(category('/panel/pets/abc')).toBe('Müşteri ve Hasta');
        expect(category('/panel/examinations')).toBe('Kayıtlar');
        expect(category('/panel/reports/appointments')).toBe('Raporlar');
        expect(category('/panel/reports')).toBe('Raporlar');
        expect(category('/panel/products/abc')).toBe('Stok');
        expect(category('/panel/today')).toBe('Panel');
        expect(category('/panel/settings/clinics')).toBe('Ayarlar');
        expect(category('/panel/yok')).toBeUndefined();
    });

    it('listLabelForUrl adresin tam karşılığı olan liste adını verir; genel sekme adları yerine liste adı', () => {
        expect(listLabelForUrl('/panel/pets?clientId=c1')).toBe('Hastalar');
        expect(listLabelForUrl('/panel/patients')).toBe('Müşteri ve Hasta');
        expect(listLabelForUrl('/panel/patients/deleted')).toBe('Silinen müşteri ve hastalar');
        expect(listLabelForUrl('/panel/appointments')).toBe('Randevular');
        expect(listLabelForUrl('/panel/examinations')).toBe('Muayeneler');
        expect(listLabelForUrl('/panel/today')).toBe('Bugün');
        expect(listLabelForUrl('/panel/settings')).toBe('Ayarlar');
        expect(listLabelForUrl('/panel/settings/clinics')).toBe('Klinikler');
        expect(listLabelForUrl('/panel/settings/definitions/breeds')).toBe('Irklar');
        expect(listLabelForUrl('/panel/pets/abc')).toBeUndefined();
    });

    describe('sekme çubuğu', () => {
        const tabs = (url: string, hasClaim: (c: string) => boolean = () => true) => tabsForUrl(MENU_GROUPS, url, hasClaim);

        it('liste adresinde yetkili sekmeleri ve etkin sekmeyi verir; sorgu süzgeci etkin sekmeyi değiştirmez', () => {
            expect(tabs('/panel/pets?clientId=c1')?.tabs.map((t) => t.label)).toEqual(['Ara', 'Müşteriler', 'Hastalar', 'Portal gelen kutusu', 'Silinenler']);
            expect(tabs('/panel/pets?clientId=c1')?.active.label).toBe('Hastalar');
            expect(tabs('/panel/appointments/calendar')?.active.label).toBe('Takvim');
            expect(tabs('/panel/administrations')?.tabs).toHaveLength(9);
            expect(tabs('/panel/imaging')?.active.label).toBe('Görüntüleme');
        });

        it('detay, form ve menüde olmayan adreslerde çubuk çıkmaz', () => {
            expect(tabs('/panel/pets/abc')).toBeUndefined();
            expect(tabs('/panel/examinations/new')).toBeUndefined();
            expect(tabs('/panel/appointments/new')).toBeUndefined();
            expect(tabs('/panel/today')).toBeUndefined();
            expect(tabs('/panel/reports')).toBeUndefined();
        });

        it('yetkisiz sekme görünmez; tek sekme kalırsa çubuk çıkmaz', () => {
            expect(tabs('/panel/stocks', only('Products.Read'))?.tabs.map((t) => t.label)).toEqual(['Ürünler', 'Stok durumu']);
            expect(tabs('/panel/stocks', only('Products.Read', 'StockMovements.Create'))?.tabs.map((t) => t.label)).toEqual(['Ürünler', 'Stok durumu', 'Mal kabul', 'Stok sayımı']);
            expect(tabs('/panel/clients', only('Clients.Read'))?.tabs.map((t) => t.label)).toEqual(['Ara', 'Müşteriler']);
            expect(tabs('/panel/patients', only('Pets.Read'))?.tabs.map((t) => t.label)).toEqual(['Ara', 'Hastalar']);
            // Silinenler (ADR-054 K8) yalnız silme izniyle; sekme silinen kaydın türüne göre değil, izinlerden herhangi biriyle görünür.
            expect(tabs('/panel/clients', only('Clients.Read', 'Clients.Delete'))?.tabs.map((t) => t.label)).toEqual(['Ara', 'Müşteriler', 'Silinenler']);
            expect(tabs('/panel/patients/deleted', only('Pets.Read', 'Pets.Delete'))?.active.label).toBe('Silinenler');
            expect(tabs('/panel/pets', only('Clients.Read'))).toBeUndefined();
        });

        it('Satışlar sekmesi yalnız Sales.Read ile görünür; satış detay ve hızlı satış adreslerinde çubuk çıkmaz', () => {
            expect(tabs('/panel/payments', only('Payments.Read', 'Sales.Read'))?.tabs.map((t) => t.label)).toEqual(['Tahsilatlar', 'Satışlar']);
            expect(tabs('/panel/payments', only('Charges.Read', 'Payments.Read'))?.tabs.map((t) => t.label)).toEqual(['Tahsilatlar', 'Ücretler', 'Ücret bekleyenler']);
            expect(tabs('/panel/charges/pending', only('Charges.Read', 'Payments.Read'))?.active.label).toBe('Ücret bekleyenler');
            expect(tabs('/panel/sales', only('Sales.Read'))).toBeUndefined();
            expect(tabs('/panel/sales/new')).toBeUndefined();
            expect(tabs('/panel/sales/abc')).toBeUndefined();
            expect(labels(visibleGroups(MENU_GROUPS, only('Sales.Read')))).toEqual(['Muhasebe', 'Ayarlar']);
            expect(labels(visibleGroups(MENU_GROUPS, only('Sales.Create')))).toEqual(['Ayarlar']);
        });
    });

    describe('alt sayfa paneli (flyout)', () => {
        const flyout = (label: string, url: string, hasClaim: (c: string) => boolean = () => true) => flyoutTabsFor(entry(label), url, hasClaim);

        it('sekmeli öğede yetkili sekmeleri verir; sekmesiz öğede ve tek sekme yetkiliyken panel yoktur', () => {
            expect(flyout('Kayıtlar', '/panel/today')?.tabs.map((t) => t.label)).toEqual(['Muayeneler', 'Tedaviler', 'Reçeteler', 'Aşılar', 'Lab sonuçları', 'Görüntüleme', 'Yatışlar', 'Uygulamalar', 'Eşleşmeyen sonuçlar']);
            expect(flyout('Stok', '/panel/today', only('Products.Read'))?.tabs.map((t) => t.label)).toEqual(['Ürünler', 'Stok durumu']);
            expect(flyout('Stok', '/panel/today', only('StockMovements.Read'))).toBeUndefined();
            expect(flyout('Bugün', '/panel/today')).toBeUndefined();
            expect(flyout('Ayarlar', '/panel/settings')).toBeUndefined();
        });

        it('etkin sekme adresi kapsayan en uzun sekme yoludur; detay sayfasında listesinin sekmesi, başka öğenin adresinde yok', () => {
            expect(flyout('Muhasebe', '/panel/charges/pending?x=1')?.active?.label).toBe('Ücret bekleyenler');
            expect(flyout('Muhasebe', '/panel/charges')?.active?.label).toBe('Ücretler');
            expect(flyout('Randevular', '/panel/appointments/calendar')?.active?.label).toBe('Takvim');
            expect(flyout('Randevular', '/panel/appointments/abc')?.active?.label).toBe('Liste');
            expect(flyout('Müşteri ve Hasta', '/panel/pets/abc')?.active?.label).toBe('Hastalar');
            expect(flyout('Müşteri ve Hasta', '/panel/today')?.active).toBeUndefined();
        });
    });

    it('Rapor Merkezi kartları izne göre süzülür ve gruplanır', () => {
        const all = visibleGroups(REPORT_SECTIONS, () => true);

        expect(all.map((g) => g.label)).toEqual(['Yönetim', 'Randevu ve geliş', 'Klinik', 'Muhasebe', 'Kayıt defterleri', 'HBS takibi']);
        expect(labels(all)).toEqual([
            'İşletme performansı',
            'Klinikler özeti',
            'Randevu hareketleri',
            'Muayene raporu',
            'Aşı raporu',
            'Gün sonu',
            'Kasa hareketleri',
            'Tahsilat hareketleri',
            'Gelir-gider',
            'Muhasebeci dökümü',
            'Borç raporu',
            'Vadesi geçen borçlar',
            'Tedarikçi borçları',
            'Muayene Kayıt Defteri',
            'Reçete Kayıt Defteri',
            'Aşı Kayıt Defteri',
            'İlaç Kayıt Defteri',
            'Narkotik ve Psikotropik Defteri',
            'Aşı Bilgi Raporu',
            'HBS takibi — reçeteler',
            'HBS takibi — aşılar'
        ]);
        const some = visibleGroups(REPORT_SECTIONS, only('Payments.Read', 'Payments.Create', 'Examinations.Read'));

        expect(labels(some)).toEqual(['Muayene raporu', 'Gün sonu', 'Tahsilat hareketleri', 'Muayene Kayıt Defteri']);
        expect(labels(visibleGroups(REPORT_SECTIONS, only('Visits.Read', 'CashRegisters.Read')))).toEqual(['Gün sonu', 'Kasa hareketleri']);
        expect(labels(visibleGroups(REPORT_SECTIONS, only('Charges.Read', 'Payments.Create')))).toEqual(['Borç raporu', 'Vadesi geçen borçlar']);
        expect(labels(visibleGroups(REPORT_SECTIONS, only('Expenses.Read')))).toEqual(['Gelir-gider', 'Muhasebeci dökümü', 'Tedarikçi borçları']);
        expect(labels(visibleGroups(REPORT_SECTIONS, (c) => c === 'Prescriptions.Read'))).toEqual(['Reçete Kayıt Defteri', 'HBS takibi — reçeteler']);
        expect(labels(visibleGroups(REPORT_SECTIONS, (c) => c === 'Vaccinations.Read'))).toEqual(['Aşı raporu', 'HBS takibi — aşılar']);
        expect(visibleGroups(REPORT_SECTIONS, () => false)).toEqual([]);
    });

    it('para raporları (gün sonu, ödeme hareketleri, borç) veri izniyle birlikte ödeme alma ya da kasa yetkisi ister; hekim görmez (bulgu 64)', () => {
        const money = ['Gün sonu', 'Tahsilat hareketleri', 'Borç raporu', 'Vadesi geçen borçlar'];
        const vet = only('Visits.Read', 'Payments.Read', 'Charges.Read', 'Examinations.Read', 'Vaccinations.Read', 'Appointments.Read');
        const vetReports = labels(visibleGroups(REPORT_SECTIONS, vet));

        expect(vetReports).toEqual(expect.arrayContaining(['Muayene raporu', 'Aşı raporu']));
        expect(vetReports.filter((l) => money.includes(l))).toEqual([]);
        expect(labels(visibleGroups(REPORT_SECTIONS, only('Visits.Read', 'Payments.Read', 'Charges.Read', 'Payments.Create')))).toEqual(money);
        expect(labels(visibleGroups(REPORT_SECTIONS, only('Payments.Read', 'Charges.Read', 'CashRegisters.Read')))).toEqual(['Gün sonu', 'Kasa hareketleri', ...money.slice(1)]);
        expect(canAccessEntry({ label: 'x', route: '/x', claims: ['A'], alsoAnyOfClaims: MONEY_HANDLING_CLAIMS }, only('Payments.Create'))).toBe(false);
    });

    it('Kasa (S-05): Para sekmesi, Tanımlar kartı ve Raporlar › Kasa hareketleri; izinler eski Kasa sayfasıyla aynı', () => {
        const kasa = entry('Muhasebe').tabs!.find((t) => t.label === 'Kasa')!;

        expect(kasa).toEqual(expect.objectContaining({ route: '/panel/cash-registers', claims: ['CashRegisters.Read'], planFeature: 'CashManagement' }));
        expect(tabsForUrl(MENU_GROUPS, '/panel/cash-registers', only('CashRegisters.Read', 'Payments.Read'))?.active.label).toBe('Kasa');
        expect(visibleEntries(DEFINITION_ENTRIES, only('CashRegisters.Read'))).toEqual([]);
        expect(visibleEntries(DEFINITION_ENTRIES, only('CashRegisters.Manage')).map((e) => e.route)).toEqual(['/panel/settings/definitions/cash-registers']);
        // Gelir/gider türleri gider kaydının da parçası (FIN-010): gider giren de girer; kart paket kilitli değil (kasalar bölümü kilitli).
        expect(visibleEntries(DEFINITION_ENTRIES, only('Expenses.Create')).map((e) => e.route)).toEqual(['/panel/settings/definitions/cash-registers']);
        expect(DEFINITION_ENTRIES.find((e) => e.route === '/panel/settings/definitions/cash-registers')?.planFeature).toBeUndefined();
        expect(listLabelForUrl('/panel/reports/cash-registers')).toBe('Kasa hareketleri');
    });
});
