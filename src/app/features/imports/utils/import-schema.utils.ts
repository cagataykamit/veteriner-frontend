import type { ImportColumnDto, ImportMappingRequestDto, ImportSourceProfileCode, ImportTable, ImportTableInfoDto } from '@/app/features/imports/models/import-api.model';

/** Sihirbazda gösterilen kanonik alanlar (sözleşme bölüm 4.3); öneri ve doğrulama kuralları backend'dedir. */
export interface ImportFieldDef {
    readonly key: string;
    readonly label: string;
    readonly hint?: string;
}

export const IMPORT_TABLE_LABELS: Readonly<Record<ImportTable, string>> = {
    customers: 'Müşteriler',
    pets: 'Hastalar',
    vaccinations: 'Aşılar',
    clinicalRecords: 'Klinik geçmiş',
    accountEntries: 'Hesap hareketleri',
    appointments: 'Randevular',
    products: 'Ürünler ve hizmetler'
};

/** Sayı yanında kullanılan tekil birim ("12 hasta"). */
export const IMPORT_TABLE_UNITS: Readonly<Record<ImportTable, string>> = {
    customers: 'müşteri',
    pets: 'hasta',
    vaccinations: 'aşı',
    clinicalRecords: 'klinik kayıt',
    accountEntries: 'hesap hareketi',
    appointments: 'randevu',
    products: 'ürün'
};

/** Sözleşme 12.1 sırası (doğrulama ve uygulama sırası). */
export const IMPORT_TABLES: readonly ImportTable[] = ['customers', 'pets', 'vaccinations', 'clinicalRecords', 'accountEntries', 'appointments', 'products'];

/** CSV yükleme alan adı (sözleşme 12.1). */
export const IMPORT_CSV_FIELD: Readonly<Record<ImportTable, string>> = {
    customers: 'customersFile',
    pets: 'petsFile',
    vaccinations: 'vaccinationsFile',
    clinicalRecords: 'clinicalRecordsFile',
    accountEntries: 'accountEntriesFile',
    appointments: 'appointmentsFile',
    products: 'productsFile'
};

/** İndirilen CSV şablonunun dosya adı (sözleşme 4.2, 12.1). */
export const IMPORT_CSV_TEMPLATE_FILE: Readonly<Record<ImportTable, string>> = {
    customers: 'vetinity-iceaktar-musteriler.csv',
    pets: 'vetinity-iceaktar-hastalar.csv',
    vaccinations: 'vetinity-iceaktar-asilar.csv',
    clinicalRecords: 'vetinity-iceaktar-klinik-gecmis.csv',
    accountEntries: 'vetinity-iceaktar-hesap-hareketleri.csv',
    appointments: 'vetinity-iceaktar-randevular.csv',
    products: 'vetinity-iceaktar-urunler.csv'
};

/**
 * Adı bilinen programdan yüklenen dosyalar; her dosya ayrı ekranda gösterilir. E-vet: yedek zorunlu, raporlar yedeğe eklenir (yedeksiz
 * `Imports.UnsupportedFile`). Kolayvet: liste dışa aktarmaları, hepsi `kolayvetFiles` alanıyla (sözleşme bölüm 15).
 */
export type ProgramUploadSlot = 'backup' | 'patientReport' | 'vaccineReport' | 'products' | 'customers' | 'pets' | 'vaccines' | 'detailedPatients';

export interface ProgramUploadFileDef {
    readonly slot: ProgramUploadSlot;
    /** Yükleme isteğindeki alan adı. */
    readonly field: string;
    readonly extension: '.xlsx' | '.csv';
    readonly requirement: 'zorunlu' | 'önerilir' | 'isteğe bağlı';
    /** Eski programdaki menü yolu; yönergenin 1. adımı. */
    readonly menu: string;
    /** Menü açıldıktan sonra sırayla yapılacaklar; zorunlu işlem uyarı olarak değil, sırasındaki adım olarak yazılır. */
    readonly steps: readonly string[];
    /** Adımlardan sonra kısa bilgi (dosyanın ne kattığı); işlem içermez. */
    readonly note?: string;
    readonly label: string;
    /** Bu dosyadan ne geldiği; yükleme alanında görünür. */
    readonly contents: string;
}

/** Yönerge ve yükleme alanları bu sırayla gösterilir. */
export const EVET_UPLOAD_FILES: readonly ProgramUploadFileDef[] = [
    {
        slot: 'backup',
        field: 'file',
        extension: '.xlsx',
        requirement: 'zorunlu',
        menu: 'Genel > Yedek Al',
        steps: [
            "Müşteri Listesi, Hasta Listesi, Randevular ve Muayene Listesi'ni işaretleyin. Giriş Bilgileri'ni işaretlemeyin; kullanıcı ve parola bilgisi gerekmez.",
            'Excel olarak indirin.'
        ],
        note: 'Müşteriler bu yedekten gelir; ayrı müşteri dosyası gerekmez.',
        label: 'E-vet yedeği (.xlsx)',
        contents: 'Müşteri, hasta, randevu ve muayene kayıtları'
    },
    {
        slot: 'patientReport',
        field: 'evetPatientReportFile',
        extension: '.csv',
        requirement: 'önerilir',
        menu: 'Rapor > Genel > Hasta Listesi',
        steps: ['Csv olarak indirin.'],
        note: 'Hastaları sahibine kesin bağlar; yüklemezseniz sahip adıyla bağlanır.',
        label: 'Hasta Listesi (.csv)',
        contents: 'Hastaların sahibine kesin bağlantısı'
    },
    {
        slot: 'vaccineReport',
        field: 'evetVaccineReportFile',
        extension: '.csv',
        requirement: 'isteğe bağlı',
        menu: 'Rapor > Resmi > Aşı Bilgi',
        steps: ["Tarih aralığını E-vet'i kullanmaya başladığınız tarihten bugüne seçin.", 'Csv olarak indirin.'],
        note: 'Aşıların seri numarasını ve ürün adını ekler.',
        label: 'Aşı Bilgisi (.csv)',
        contents: 'Aşıların seri numarası ve ürün adı'
    },
    {
        slot: 'products',
        field: IMPORT_CSV_FIELD.products,
        extension: '.csv',
        requirement: 'isteğe bağlı',
        menu: 'Rapor > Depo > Ürün Listesi',
        steps: ['Csv olarak indirin.'],
        note: 'Pasif ürünler aktarılmaz.',
        label: 'Ürün Listesi (.csv)',
        contents: 'Ürün kartları, fiyat ve KDV oranı'
    }
];

/** Kolayvet "Dışa Aktar" yalnız ekrandaki sayfayı indirir (sözleşme 15); bu yüzden dışa aktarmadan önceki zorunlu adımdır. */
const KOLAYVET_ALL_ROWS = "Tablonun altındaki \"Sayfada … kayıt göster\" kutusundan Tümünü listele'yi seçin; böylece bütün kayıtlar iner.";

/**
 * Kolayvet'te tam yedek yok: her liste ayrı Excel dosyası (sözleşme 15.1). Dışa Aktar her ekranda başka menüde (Kolayvet v4'te
 * görüldü, 2026-11-28): Müşteri Listesi'nde Entegrasyonlar, Hasta Listesi ve Aşı Takvimi'nde Hızlı İşlemler, raporda ayrı düğme.
 */
export const KOLAYVET_UPLOAD_FILES: readonly ProgramUploadFileDef[] = [
    {
        slot: 'customers',
        field: 'kolayvetFiles',
        extension: '.xlsx',
        requirement: 'zorunlu',
        menu: 'Müşteriler > Müşteri Listesi',
        steps: [KOLAYVET_ALL_ROWS, "Sağ üstteki Entegrasyonlar menüsünü açıp Dışa Aktar'ı seçin."],
        label: 'Müşteri Listesi (.xlsx)',
        contents: 'Müşteriler, telefon, kimlik numarası ve açık bakiye'
    },
    {
        slot: 'pets',
        field: 'kolayvetFiles',
        extension: '.xlsx',
        requirement: 'zorunlu',
        menu: 'Hastalar > Hasta Listesi',
        steps: [KOLAYVET_ALL_ROWS, "Üstteki Hızlı İşlemler menüsünü açıp Dışa Aktar'ı seçin."],
        label: 'Hasta Listesi (.xlsx)',
        contents: 'Hastalar, tür, ırk, cinsiyet ve sahibi'
    },
    {
        slot: 'vaccines',
        field: 'kolayvetFiles',
        extension: '.xlsx',
        requirement: 'önerilir',
        menu: 'Aşı Takvimi > Tüm Aşılar',
        steps: [KOLAYVET_ALL_ROWS, "Üstteki Hızlı İşlemler menüsünü açıp Dışa Aktar'ı seçin."],
        label: 'Aşı Takvimi (.xlsx)',
        contents: 'Yapılmış aşılar, sonraki aşı tarihleri, gecikmiş aşılar, gelecek aşı randevuları ve müşterilerin il - ilçesi'
    },
    {
        slot: 'detailedPatients',
        field: 'kolayvetFiles',
        extension: '.xlsx',
        requirement: 'önerilir',
        menu: 'Raporlar > Hasta Raporları > Hasta Listesi (Detaylı)',
        steps: [KOLAYVET_ALL_ROWS, "Filtrele düğmesinin yanındaki Dışa Aktar menüsünden Excel Dosyası'nı seçin."],
        note: "Kolayvet'in hasta listesi doğum tarihi ve mikroçipi vermez; bu rapor tamamlar.",
        label: 'Hasta Listesi (Detaylı) (.xlsx)',
        contents: 'Doğum tarihi, mikroçip ve eski programa kayıt tarihi'
    }
];

/** Dosyaları adım adım istenen programlar; listede olmayan program genel yoldan (tek Excel ya da CSV) yükler. */
export const PROGRAM_UPLOAD_FILES: Readonly<Partial<Record<ImportSourceProfileCode, readonly ProgramUploadFileDef[]>>> = {
    EVet: EVET_UPLOAD_FILES,
    Kolayvet: KOLAYVET_UPLOAD_FILES
};

/** Klinik seçimi gerektiren tablolar (sözleşme 12.1); yoksa yükleme `Imports.ClinicRequired` döner. */
export const IMPORT_CLINIC_TABLES: readonly ImportTable[] = ['vaccinations', 'clinicalRecords', 'accountEntries', 'appointments'];

export function needsClinic(tables: Iterable<ImportTable>): boolean {
    for (const t of tables) {
        if (IMPORT_CLINIC_TABLES.includes(t)) {
            return true;
        }
    }

    return false;
}

const PET_LINK_FIELDS: readonly ImportFieldDef[] = [
    { key: 'HayvanNo', label: 'Hasta no', hint: 'Hastaya bağlantı için tercih edilen alan.' },
    { key: 'SahipAdSoyad', label: 'Müşteri ad soyad', hint: 'Hasta no yoksa müşteri, hasta adı ve tür birlikte kullanılır.' },
    { key: 'SahipTelefon', label: 'Müşteri telefon' },
    { key: 'HayvanAdi', label: 'Hasta adı' },
    { key: 'Tur', label: 'Tür' }
];

export const IMPORT_FIELDS: Readonly<Record<ImportTable, readonly ImportFieldDef[]>> = {
    customers: [
        { key: 'MusteriNo', label: 'Müşteri no', hint: 'Eski sistemdeki müşteri numarası; hastaları müşteriye bağlamak için kullanılır.' },
        { key: 'AdSoyad', label: 'Ad soyad' },
        { key: 'Telefon', label: 'Telefon' },
        { key: 'Eposta', label: 'E-posta' },
        { key: 'Adres', label: 'Adres' },
        { key: 'AcikBakiye', label: 'Açık bakiye (borç / alacak)', hint: 'Eski programdaki bakiye (₺). Yeni müşteri için artı tutar tek bir devir ücreti, eksi tutar (alacak) tek bir devir alacağı olarak açılır. İkisi de ciroya, kasaya ve gün sonuna girmez.' },
        { key: 'BakiyeTarihi', label: 'Bakiye tarihi', hint: 'Bakiyenin hangi tarihteki durum olduğu; yalnız devir ücretinin açıklamasına yazılır.' },
        { key: 'KimlikNo', label: 'Kimlik / vergi no', hint: 'Fatura bilgisi: 11 haneli T.C. kimlik no veya 10 haneli vergi no. Geçersizse boş kalır.' },
        { key: 'VergiDairesi', label: 'Vergi dairesi' },
        { key: 'Durum', label: 'Durum', hint: 'Aktif veya Pasif. Pasif müşteri aktarılır, hatırlatma gönderilmez.' },
        { key: 'Not', label: 'Not', hint: 'Kliniğin iç notu (en çok 4000 karakter); yalnız yeni müşteriye yazılır, sahip portalında görünmez.' }
    ],
    pets: [
        { key: 'MusteriNo', label: 'Müşteri no', hint: 'Sahibe bağlantı için tercih edilen alan.' },
        { key: 'SahipAdSoyad', label: 'Müşteri ad soyad', hint: 'Müşteri no yoksa müşteriyi bulmak için müşteri telefonuyla birlikte kullanılır.' },
        { key: 'SahipTelefon', label: 'Müşteri telefon' },
        { key: 'HayvanNo', label: 'Hasta no', hint: 'Aşıları hastaya bağlamak için tercih edilen alan.' },
        { key: 'HayvanAdi', label: 'Hasta adı' },
        { key: 'Tur', label: 'Tür' },
        { key: 'Irk', label: 'Irk' },
        { key: 'Cinsiyet', label: 'Cinsiyet' },
        { key: 'DogumTarihi', label: 'Doğum tarihi' },
        { key: 'Kisir', label: 'Kısır' },
        { key: 'Mikrocip', label: 'Mikroçip' },
        { key: 'Renk', label: 'Renk' },
        { key: 'Agirlik', label: 'Ağırlık' },
        { key: 'KarneNo', label: 'Karne no' },
        { key: 'Alerji', label: 'Alerji', hint: 'Hastaya alerji uyarısı olarak eklenir.' },
        { key: 'Durum', label: 'Durum', hint: 'Aktif veya Vefat (Ölü).' },
        { key: 'VefatTarihi', label: 'Vefat tarihi' },
        { key: 'Not', label: 'Not' }
    ],
    vaccinations: [
        ...PET_LINK_FIELDS,
        { key: 'AsiAdi', label: 'Aşı adı' },
        { key: 'UygulamaTarihi', label: 'Uygulama tarihi' },
        { key: 'SonrakiAsiTarihi', label: 'Sonraki aşı tarihi' },
        { key: 'Seri', label: 'Seri no' },
        { key: 'Uygulayan', label: 'Uygulayan' },
        { key: 'Not', label: 'Not' }
    ],
    clinicalRecords: [
        ...PET_LINK_FIELDS,
        { key: 'Tarih', label: 'Tarih' },
        { key: 'KayitTuru', label: 'Kayıt türü', hint: 'Muayene, kontrol, ameliyat gibi; boşsa "Muayene" görünür.' },
        { key: 'Sikayet', label: 'Şikâyet' },
        { key: 'Anamnez', label: 'Anamnez' },
        { key: 'Bulgular', label: 'Bulgular' },
        { key: 'Tani', label: 'Tanı' },
        { key: 'Tedavi', label: 'Tedavi' },
        { key: 'Recete', label: 'Reçete', hint: 'Metin olarak saklanır; reçete kaydı, stok hareketi ve defter kaydı oluşmaz.' },
        { key: 'LabSonuc', label: 'Laboratuvar sonucu', hint: 'Metin olarak saklanır.' },
        { key: 'Not', label: 'Not' },
        { key: 'Hekim', label: 'Hekim' },
        { key: 'Kilo', label: 'Kilo' },
        { key: 'Ates', label: 'Ateş' }
    ],
    accountEntries: [
        { key: 'MusteriNo', label: 'Müşteri no', hint: 'Müşteriye bağlantı için tercih edilen alan.' },
        { key: 'SahipAdSoyad', label: 'Müşteri ad soyad', hint: 'Müşteri no yoksa telefonla birlikte kullanılır.' },
        { key: 'SahipTelefon', label: 'Müşteri telefon' },
        { key: 'Tarih', label: 'Tarih' },
        { key: 'IslemTuru', label: 'İşlem türü', hint: 'Borç (ücret, fatura) veya tahsilat (ödeme, makbuz).' },
        { key: 'Tutar', label: 'Tutar' },
        { key: 'Aciklama', label: 'Açıklama' },
        { key: 'OdemeSekli', label: 'Ödeme şekli' },
        { key: 'BelgeNo', label: 'Belge no' },
        { key: 'HastaAdi', label: 'Hasta adı' }
    ],
    appointments: [
        ...PET_LINK_FIELDS,
        { key: 'Tarih', label: 'Tarih' },
        { key: 'Saat', label: 'Saat', hint: 'Tarih sütununda saat yoksa zorunlu (SS:dd).' },
        { key: 'Sure', label: 'Süre (dk)' },
        { key: 'Hekim', label: 'Hekim' },
        { key: 'Neden', label: 'Neden' },
        { key: 'RandevuTuru', label: 'Randevu türü' },
        { key: 'Not', label: 'Not' }
    ],
    products: [
        { key: 'Ad', label: 'Ad' },
        { key: 'UrunTuru', label: 'Tür', hint: 'Hizmet, ilaç, aşı veya diğer; boşsa diğer.' },
        { key: 'Kategori', label: 'Kategori' },
        { key: 'Birim', label: 'Birim' },
        { key: 'SatisFiyati', label: 'Satış fiyatı' },
        { key: 'KdvOrani', label: 'KDV oranı', hint: '20, %20 veya 18,5 gibi. Boşsa ya da okunamazsa klinik varsayılanı kullanılır.' },
        { key: 'AlisFiyati', label: 'Alış fiyatı', hint: 'Birim alış fiyatı (₺), bilgi amaçlıdır; stok değeri ve ücret hesabında kullanılmaz. 0 boş sayılır.' },
        { key: 'Barkod', label: 'Barkod' },
        { key: 'StokKodu', label: 'Stok kodu' },
        { key: 'Uretici', label: 'Üretici' },
        { key: 'Aciklama', label: 'Açıklama' }
    ]
};

/** Tek başına zorunlu alanlar; bağlantı koşulları `missingRequired` içindedir. */
const REQUIRED: Readonly<Record<ImportTable, readonly string[]>> = {
    customers: ['AdSoyad'],
    pets: ['HayvanAdi', 'Tur'],
    vaccinations: ['AsiAdi', 'UygulamaTarihi'],
    clinicalRecords: ['Tarih'],
    accountEntries: ['Tarih', 'IslemTuru', 'Tutar'],
    appointments: ['Tarih'],
    products: ['Ad']
};

const PET_LINKED: readonly ImportTable[] = ['vaccinations', 'clinicalRecords', 'appointments'];
const OWNER_LINKED: readonly ImportTable[] = ['pets', 'accountEntries'];

const OWNER_NAME_AND_PHONE = ['SahipAdSoyad', 'SahipTelefon'];
const PET_IDENTITY = ['SahipAdSoyad', 'SahipTelefon', 'HayvanAdi', 'Tur'];

/** Kanonik alan → kaynak sütun. */
export type ImportColumnMap = Record<string, string | null>;
export type ImportColumnMaps = Partial<Record<ImportTable, ImportColumnMap>>;

export function isRequiredField(table: ImportTable, key: string): boolean {
    return REQUIRED[table].includes(key);
}

export function fieldLabel(table: ImportTable, key: string): string {
    return IMPORT_FIELDS[table].find((f) => f.key === key)?.label ?? key;
}

/** Kayıtlı eşleme varsa onu, yoksa güvenilir önerileri başlangıç eşlemesi yapar. */
export function initialColumnMaps(tables: readonly ImportTableInfoDto[]): ImportColumnMaps {
    const maps: ImportColumnMaps = {};

    for (const info of tables) {
        const hasSaved = info.columns.some((c) => c.mapped);
        const map: ImportColumnMap = {};

        for (const col of info.columns) {
            const key = hasSaved ? col.mapped : col.confidence !== 'None' ? col.suggested : null;

            if (key && !map[key]) {
                map[key] = col.source;
            }
        }

        maps[info.table] = map;
    }

    return maps;
}

/** Eşlemede eksik kalan zorunlu alanlar (sözleşme 7.3 ile aynı kurallar; kesin denetim backend'dedir). */
export function missingRequired(table: ImportTable, map: ImportColumnMap): string[] {
    const has = (key: string) => !!map[key];
    const missing = REQUIRED[table].filter((k) => !has(k)).map((k) => fieldLabel(table, k));

    if (OWNER_LINKED.includes(table) && !has('MusteriNo') && !OWNER_NAME_AND_PHONE.every(has)) {
        missing.push('Müşteri no (veya sahip ad soyad + telefon)');
    }

    if (PET_LINKED.includes(table) && !has('HayvanNo') && !PET_IDENTITY.every(has)) {
        missing.push('Hasta no (veya sahip ad soyad + telefon + hasta adı + tür)');
    }

    return missing;
}

export function columnMapsToRequest(maps: ImportColumnMaps, tables: readonly ImportTableInfoDto[]): ImportMappingRequestDto['columns'] {
    const columns: ImportMappingRequestDto['columns'] = {};

    for (const info of tables) {
        const map = maps[info.table] ?? {};

        columns[info.table] = Object.fromEntries(Object.entries(map).filter((e): e is [string, string] => !!e[1]));
    }

    return columns;
}

/** Seçilen kaynak sütunun eşleme güveni: önerilenle aynıysa Kesin/Hazır/Benzer, değilse elle. */
export function mappingConfidence(columns: readonly ImportColumnDto[], source: string | null, key: string): 'Exact' | 'Profile' | 'Alias' | 'Manual' | null {
    if (!source) {
        return null;
    }

    const col = columns.find((c) => c.source === source);

    return !col || col.suggested !== key || col.confidence === 'None' ? 'Manual' : col.confidence;
}
