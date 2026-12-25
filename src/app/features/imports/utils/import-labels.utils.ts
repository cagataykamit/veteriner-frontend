import { HttpErrorResponse } from '@angular/common/http';
import type {
    ImportBatchDto,
    ImportBatchStatus,
    ImportRowStatusFilter,
    ImportJobStatus,
    ImportReminderImpactDto,
    ImportRollbackBlockedItemDto,
    ImportRollbackCountsDto,
    ImportRollbackEntity,
    ImportSourceProfileCode,
    ImportTable,
    ImportValueKind
} from '@/app/features/imports/models/import-api.model';
import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { messageFromHttpError, problemCodeFromHttpError } from '@/app/shared/utils/api-error.utils';
import { IMPORT_TABLE_LABELS } from '@/app/features/imports/utils/import-schema.utils';

export const IMPORT_STATUS_LABELS: Readonly<Record<ImportBatchStatus, string>> = {
    Uploaded: 'Yüklendi',
    Mapped: 'Eşlendi',
    Validating: 'Doğrulanıyor',
    Validated: 'Doğrulandı',
    ValidationFailed: 'Doğrulama başarısız',
    Committing: 'Aktarılıyor',
    Committed: 'Aktarıldı',
    CommitFailed: 'Aktarma başarısız',
    RollingBack: 'Geri alınıyor',
    RolledBack: 'Geri alındı',
    PartiallyRolledBack: 'Kısmen geri alındı',
    RollbackFailed: 'Geri alma başarısız',
    Discarded: 'Silindi',
    Expired: 'Süresi doldu'
};

const STATUS_SEVERITY: Readonly<Record<ImportBatchStatus, StatusTagSeverity>> = {
    Uploaded: 'secondary',
    Mapped: 'secondary',
    Validating: 'info',
    Validated: 'info',
    ValidationFailed: 'danger',
    Committing: 'info',
    Committed: 'success',
    CommitFailed: 'danger',
    RollingBack: 'info',
    RolledBack: 'secondary',
    PartiallyRolledBack: 'warn',
    RollbackFailed: 'danger',
    Discarded: 'secondary',
    Expired: 'secondary'
};

export function importStatusLabel(status: string): string {
    return IMPORT_STATUS_LABELS[status as ImportBatchStatus] ?? status;
}

export function importStatusSeverity(status: string): StatusTagSeverity {
    return STATUS_SEVERITY[status as ImportBatchStatus] ?? 'secondary';
}

/** Silinebilen taslak durumları (sözleşme 7.13). */
const DRAFT_STATUSES: readonly string[] = ['Uploaded', 'Mapped', 'Validated', 'ValidationFailed'];

export function isDiscardable(status: string): boolean {
    return DRAFT_STATUSES.includes(status);
}

/** Arka plan işi süren durumlar (sözleşme 3); iş sürerken eşleme, silme ve uygulama 409 döner. */
const JOB_STATUSES: readonly string[] = ['Validating', 'Committing', 'RollingBack'];

export function isImportJobRunning(status: string): status is ImportJobStatus {
    return JOB_STATUSES.includes(status);
}

/** Doğrulaması bitmiş partide önizleme uçları açıktır (sözleşme 7.6). */
export function isPreviewable(status: string): boolean {
    return ['Validated', 'ValidationFailed', 'Committing', 'Committed', 'CommitFailed', 'RollingBack', 'RolledBack', 'PartiallyRolledBack', 'RollbackFailed'].includes(status);
}

/** Geri alınabilir durumlar (sözleşme 7.12): yeni geri alma bu durumlardan başlatılır. */
const ROLLBACKABLE_STATUSES: readonly string[] = ['Committed', 'CommitFailed', 'PartiallyRolledBack', 'RollbackFailed'];

export function isRollbackable(status: string): boolean {
    return ROLLBACKABLE_STATUSES.includes(status);
}

/**
 * Satırları silinmiş partinin notu (sözleşme 10.1): aktarılmış partide satırlar geri alma süresi dolunca silinir ("kesinleşti"),
 * taslak ise silinirken ya da süresi dolarken.
 */
export function purgedRowsNotice(status: string): string {
    return isRollbackable(status) ? 'Bu aktarma kesinleşti, satır ayrıntısı saklanmıyor; yalnızca sayılar görüntülenebilir.' : 'Satır ayrıntısı saklanmıyor; yalnızca sayılar görüntülenebilir.';
}

/** Geri alma ekranı: geri alınabilir durumlar ve süren geri alma. */
export function isRollbackScreenAvailable(status: string): boolean {
    return isRollbackable(status) || status === 'RollingBack';
}

type RollbackWindow = Pick<ImportBatchDto, 'status' | 'canRollback' | 'rollbackDeadlineUtc'>;

/** Geri alma şu an başlatılabilir mi (sözleşme 9.1). Kural sunucudadır (`canRollback`); alanı göndermeyen eski sunucuda yalnız durum. */
export function canStartRollback(b: RollbackWindow): boolean {
    return b.canRollback ?? isRollbackable(b.status);
}

/** Geri alma süresi dolmuş: aktarma kesinleşti (sözleşme 9.1). */
export function isRollbackFinal(b: RollbackWindow): boolean {
    return !!b.rollbackDeadlineUtc && b.canRollback === false;
}

export const IMPORT_VALUE_KIND_LABELS: Readonly<Record<ImportValueKind, string>> = {
    species: 'Tür',
    breed: 'Irk',
    vaccine: 'Aşı',
    color: 'Renk',
    pet: 'Hasta'
};

/** Satır durumu ve satır listesi filtresi etiketleri; doğrulama sonucunun üç sonucuyla aynı ad (`Error` aktarılmaz, `WillSkip` bilerek atlanır, uyarılı satır aktarılır). */
export const IMPORT_ROW_STATUS_LABELS: Readonly<Record<ImportRowStatusFilter, string>> = {
    Error: 'Aktarılamayacak',
    WillSkip: 'Bilerek atlanacak',
    Warning: 'Aktarılacak, göz atın',
    Valid: 'Aktarılacak'
};

/**
 * Satır sorunu ve dosya düzeyi neden kodları için sade Türkçe metinler (sözleşme 6.4): etiket ya da [etiket, açıklama].
 * Açıklama, doğrulama sonucundaki neden listesinde etiketin altında görünür; ne olacağını ya da ne yapılacağını tek cümleyle söyler.
 */
const ISSUE_TEXTS: Readonly<Record<string, string | readonly [label: string, note: string]>> = {
    'Imports.RequiredMissing': ['Zorunlu alan boş', 'Ad gibi zorunlu bir alan dosyada boş.'],
    'Imports.ShortNameCustomerKept': 'Ad çok kısa; yer tutucu adla aktarılır, kontrol edin',
    'Imports.ShortNameCustomerSkipped': 'Adı çok kısa ve bağlı kaydı olmayan müşteri (deneme kaydı); atlanır',
    'Imports.NameTooShort': ['Ad çok kısa', 'Ad en az iki harf olmalı.'],
    'Imports.FieldTooLong': 'Alan çok uzun',
    'Imports.PhoneInvalid': ['Telefon cep numarası değil; numara müşteri notuna yazılır', 'Sabit hat ya da yurt dışı numara telefon alanına girmez, kaybolmaz.'],
    'Imports.EmailInvalid': 'E-posta geçerli değil; e-postasız aktarılır',
    'Imports.DateInvalid': 'Tarih okunamadı',
    'Imports.DateFormatAmbiguous': 'Tarih biçimi belirsiz (gg.aa.yyyy kullanın)',
    'Imports.DateOutOfRange': 'Tarih kabul edilen aralığın dışında',
    'Pets.BirthDateInFuture': 'Doğum tarihi gelecekte; doğum tarihsiz aktarılır',
    'Imports.BirthDateImplausible': 'Doğum tarihi çok eski',
    'Imports.BirthDateIgnored': 'Doğum tarihi okunamadı; doğum tarihsiz aktarılır',
    'Vaccinations.AppliedAtMustNotBeFuture': 'Uygulama tarihi gelecekte',
    'Vaccinations.DueAtMustBeAfterAppliedAt': 'Sonraki aşı tarihi uygulama tarihinden sonra olmalı',
    'Vaccinations.DueTooFarInFuture': 'Sonraki aşı tarihi 5 yıldan uzak; tarih alınmaz, aşı aktarılır',
    'Imports.AppliedBeforeBirth': 'Aşı, doğum tarihinden önce görünüyor',
    'Imports.MicrochipInvalid': 'Mikroçip numarası geçersiz; nota yazılır',
    'Imports.MicrochipScientificNotation': 'Mikroçip bilimsel gösterimde; mikroçipsiz aktarılır (hücreyi metin yapın)',
    'Imports.MicrochipLength': 'Mikroçip 15 haneli değil',
    'Imports.MicrochipConflict': 'Aynı mikroçip başka bir hastada var',
    'Imports.SpeciesUnmapped': ['Tür sistemde bulunamadı', 'Yukarıda karşılığını seçince düzelir.'],
    'Imports.VaccineUnmapped': ['Aşı adı sistemde bulunamadı', 'Yukarıda karşılığını seçince düzelir.'],
    'Imports.ValueSkipped': ['Atladığınız değer (ör. tür); satır atlanır', '"Atla" dediğiniz tür ya da aşıya bağlı satırlar.'],
    'Imports.ParentSkipped': 'Bağlı olduğu hasta atlandığı için atlanır',
    'Imports.BreedFreeText': 'Irk sistemde yok; metin olarak aktarılır',
    'Imports.ColorFreeText': 'Renk sistemde yok; nota eklenir',
    'Pets.BreedSpeciesMismatch': 'Seçilen ırk bu türe ait değil; ırk metin olarak aktarılır',
    'VaccineDefinitions.InvalidSpecies': 'Seçilen aşı bu türe uygun değil',
    'Imports.SpeciesFromVaccines': ['Türü aşılarından çıkarıldı', 'Dosyada türü yok (ya da "Diğer"); aşılarının hepsi aynı türe ait olduğu için o türle aktarılır.'],
    'Imports.VaccineSpeciesUnverified': ['Hastanın türü bilinmiyor; aşı tür denetlenmeden aktarılır', 'Türü dosyada yok ve aşıları farklı türleri gösteriyor; aşılar reddedilmez.'],
    'Imports.GenderUnrecognized': 'Cinsiyet tanınmadı',
    'Imports.NeuteredUnrecognized': 'Kısır değeri tanınmadı',
    'Imports.WeightInvalid': 'Ağırlık geçersiz; boş aktarılır',
    'Imports.DuplicateReference': 'Müşteri veya hasta numarası dosyada tekrar ediyor',
    'Imports.DuplicateInFile': ['Dosyada aynı kayıt daha önce geçiyor', 'Bir kez aktarılır; tekrarı atlanır.'],
    'Imports.DuplicateClient': 'Aynı müşteri sistemde zaten var',
    'Imports.MatchedExisting': 'Sistemdeki kayıtla eşleşti',
    'Imports.MatchedBySourceId': ['Önceki aktarmadaki kayıtla eşleşti', 'Eski programdaki numarasıyla bulundu; adı ya da telefonu değişmiş olsa da yeni kayıt açılmaz.'],
    'Imports.SharedPhone': 'Telefon başka bir müşteriyle ortak',
    'Imports.PossibleDuplicate': 'Aynı adlı müşteri zaten var; ayrı kayıt oluşur',
    'Imports.OwnerNotFound': 'Müşteri bulunamadı',
    'Imports.OwnerlessPetSkipped': 'Sahibi ve kaydı olmayan hasta (eski programda müşteri kartı silinmiş); atlanır',
    'Imports.AmbiguousPet': ['Kayıtların hangi hastaya ait olduğu seçilmedi (aynı sahipte aynı adlı birden çok hasta)', 'Yukarıda seçim yapınca düzelir.'],
    'Imports.AmbiguousPetSkipped': 'Hangi hastaya ait olduğu sorusunda "atla" seçildi; atlanır',
    'Imports.PetMergedByChoice': 'Seçiminizle aynı adlı öbür hastayla tek hasta sayıldı; ayrı aktarılmaz',
    'Imports.OwnerRowInvalid': ['Sahibi aktarılamadığı için aktarılamaz', 'Önce müşteri satırı düzeltilmeli.'],
    'Imports.PetNotFound': ['Satırın hastası bulunamadı', 'Hasta dosyada yok ya da aynı sahipte aynı adlı birden çok hasta var.'],
    'Imports.PetRowInvalid': ['Hastası aktarılamadığı için aktarılamaz', 'Önce hasta satırı düzeltilmeli.'],
    'Imports.DuplicateVaccination': 'Aynı aşı zaten kayıtlı; atlanır',
    'Imports.ScheduledVaccinationOverdue': ['Eski programda yapılmamış, tarihi geçmiş aşı; gecikmiş aşı olarak gelir', 'Hasta kartında ve gecikmiş aşı listesinde (1 aydan eski dahil) görünür.'],
    'Imports.PlannedVaccineCovered': 'Bu aşı sistemde planlanan günde ya da sonra yapılmış; plan aktarılmaz',
    'Imports.SourceRowNotTransferred': ['Eski programdaki kayıt aktarılmaz (nedeni satırda)', 'Ör. aynı aşının daha erken bir planı aktarıldı ya da plan sonradan yapılmış; listesini indirip eski programla karşılaştırabilirsiniz.'],
    'Imports.BalanceMergedFromDuplicate': 'Mükerrer kartın bakiyesi aynı müşterinin bakiyesine eklendi',
    'Imports.OwnerLinkUnavailable': ['Hastalar veya hesap hareketleri müşterilere bağlanamıyor (müşteri tablosu veya müşteri no eksik)', 'Eşleme adımında müşteri no sütununu seçin.'],
    'Imports.PetLinkUnavailable': ['Aşı, klinik geçmiş veya randevu satırları hastalara bağlanamıyor (hasta tablosu veya hasta no eksik)', 'Eşleme adımında hasta no sütununu seçin.'],
    'Imports.NoImportableRows': ['Aktarılabilecek geçerli satır yok', 'Dosyadaki satırların hiçbiri aktarılabilir değil; nedenleri aşağıda.'],
    'Imports.OwnerUnitFailed': 'Aynı müşterinin başka bir satırı aktarılamadığı için bu satır da aktarılmadı',
    'Imports.MatchedAtCommit': 'Aktarma sırasında sistemde aynı kayıt bulundu; yeni kayıt açılmadı, mevcutla eşleşti',
    'Imports.ApplyFailed': 'Kayıt yazılırken bir çakışma oluştu; satır aktarılamadı',
    // Tam geçiş (sözleşme 12)
    'Imports.ClinicRequired': 'Bu kayıtlar için klinik seçilmemiş',
    // Eski partilerde kalan kod; eksi bakiye artık devir alacağı olarak aktarılır (ADR-048 T3).
    'Imports.CreditBalanceNotImported': 'Alacak (eksi) bakiye aktarılmadı; müşteri bakiyesiz aktarıldı',
    'Imports.AmountInvalid': 'Tutar okunamadı veya geçersiz',
    'Imports.EntryAmountInvalid': 'Tutar okunamadı, sıfır ya da geçersiz; hareket aktarılmaz',
    'Imports.BalanceNotAppliedToExisting': 'Müşteri dosyada tekrar ediyor; açık bakiye eklenmez',
    'Imports.BalanceDifference': ['Bakiye sistemdekinden farklı', 'Onay adımında farkı devir olarak açabilir ya da atlayabilirsiniz.'],
    'Imports.BalanceDateIgnored': 'Bakiye tarihi okunamadı; açıklamaya yazılmaz',
    'Imports.DateInFuture': ['Tarih gelecekte', 'Yapılmış bir işlemin tarihi ileri olamaz.'],
    'Imports.RecordBeforeBirth': 'Kayıt, doğum tarihinden önce görünüyor',
    'Imports.TemperatureInvalid': 'Ateş değeri geçersiz; boş aktarılır',
    'Imports.ClinicalRecordEmpty': ['Boş muayene satırı', 'İçinde bilgi yok ve hastası ya da tarihi okunamadı; sorun değil.'],
    'Imports.ClinicalRecordArrival': ['Boş muayene satırı geliş olarak aktarılacak', 'Satırda tarih, hekim ve hasta var; hastanın geçmişinde o gün geliş olarak görünür.'],
    'Imports.BlankExaminationSameDay': 'Aynı gün başka kaydı var; geliş o kayıtla görünüyor',
    'Imports.DuplicateClinicalRecord': 'Dosyada aynı satır iki kez var; biri aktarılıyor',
    'Imports.ClinicalRecordImportedBefore': 'Bu kayıt daha önceki bir aktarmada geldi; tekrar eklenmiyor',
    'Imports.EntryKindUnrecognized': 'İşlem türü tanınmadı (borç veya tahsilat yazın)',
    'Imports.DuplicateAccountEntry': 'Aynı hesap hareketi zaten var; atlanır',
    'Imports.TimeInvalid': 'Randevu saati okunamadı',
    'Imports.DurationInvalid': 'Süre geçersiz; 30 dakika alınır',
    'Imports.VeterinarianUnmatched': 'Hekim bir kullanıcıyla eşleşmedi; adı nota yazılır',
    'Imports.ReasonFreeText': 'Randevu nedeni sistemde yok; nota yazılır',
    'Imports.AppointmentTypeDefaulted': 'Randevu türü tanınmadı; "Diğer" alınır',
    'Imports.PastAppointmentSkipped': ['Geçmiş randevu; aktarılmaz', 'Yalnız gelecek randevular aktarılır.'],
    'Imports.DuplicateAppointment': 'Aynı randevu zaten var; atlanır',
    'Imports.ProductKindDefaulted': 'Ürün türü tanınmadı; "Diğer" alınır',
    'Imports.CategoryUnmapped': 'Kategori sistemde yok; kategorisiz aktarılır',
    // E-vet yedeği (sözleşme 13)
    'Imports.TaxIdInvalid': 'Kimlik / vergi no geçersiz; fatura bilgisi boş aktarılır',
    'Imports.StatusUnrecognized': 'Durum tanınmadı; aktif aktarılır',
    'Imports.InactiveClient': 'Eski programda pasif müşteri; hatırlatma gönderilmez',
    'Imports.DeceasedDateIgnored': 'Vefat tarihi okunamadı veya geçersiz; tarihsiz vefat aktarılır',
    // Eksik alanlar (sözleşme 0, 2026-11-12)
    'Imports.VatRateInvalid': 'KDV oranı okunamadı; ürün klinik varsayılan KDV oranıyla aktarılır',
    'Imports.PurchasePriceInvalid': 'Alış fiyatı okunamadı; boş aktarılır'
};

export function importIssueLabel(code: string, fallback?: string): string {
    const text = ISSUE_TEXTS[code];

    return (typeof text === 'string' ? text : text?.[0]) ?? fallback ?? code;
}

/** Neden listesinde etiketin altındaki tek cümlelik açıklama; yoksa null. */
export function importIssueNote(code: string): string | null {
    const text = ISSUE_TEXTS[code];

    return typeof text === 'string' || !text ? null : text[1];
}

/** Sunucu mesajı satıra özgü ayrıntı taşıyan kodlar: çakışan satır, sistemdeki kayıt, zincirleme düşen satırın asıl nedeni ya da alınmayan dosya değeri (sözleşme 6.4). */
const ISSUE_DETAIL_CODES: ReadonlySet<string> = new Set([
    'Imports.MicrochipConflict',
    'Imports.DuplicateInFile',
    'Imports.OwnerRowInvalid',
    'Imports.PetRowInvalid',
    'Imports.PetNotFound',
    'Imports.SourceRowNotTransferred',
    'Imports.BalanceMergedFromDuplicate',
    // Alınmayan alan değeri: mesaj dosyadaki değeri söyler (değer hastanın / kaydın notuna yazılır).
    'Pets.BirthDateInFuture',
    'Imports.BirthDateIgnored',
    'Imports.GenderUnrecognized',
    'Imports.NeuteredUnrecognized',
    'Imports.StatusUnrecognized',
    'Imports.WeightInvalid',
    'Imports.SpeciesFromVaccines',
    'Imports.TemperatureInvalid',
    'Imports.DeceasedDateIgnored',
    'Imports.MicrochipInvalid',
    'Imports.MicrochipScientificNotation'
]);

/** Satır listesinde etiketin altında gösterilecek ayrıntı: yalnız ayrıntı taşıyan kodlarda ve etiketten farklıysa. */
export function importIssueDetail(code: string, message?: string | null): string | null {
    const text = message?.trim();

    return text && ISSUE_DETAIL_CODES.has(code) && text !== importIssueLabel(code) ? text : null;
}

/** E-vet yedeğinde geçmiş görevden oluşan klinik geçmiş satırının numarası: bu değer + Randevu Listesi Excel satırı (sözleşme 13.2). */
export const EVET_TASK_ROW_OFFSET = 1_000_000;

/** Satırın yeri: "Klinik geçmiş · satır 12"; E-vet geçmiş görevinde "Klinik geçmiş · Randevu Listesi satır 245". */
export function importRowPlace(table: ImportTable, rowNumber: number, sourceProfile?: ImportSourceProfileCode): string {
    const label = IMPORT_TABLE_LABELS[table] ?? table;

    return sourceProfile === 'EVet' && table === 'clinicalRecords' && rowNumber > EVET_TASK_ROW_OFFSET ? `${label} · Randevu Listesi satır ${rowNumber - EVET_TASK_ROW_OFFSET}` : `${label} · satır ${rowNumber}`;
}

const PROBLEM_MESSAGES: Readonly<Record<string, string>> = {
    'Imports.UnsupportedFile': 'Dosya biçimi desteklenmiyor. Şablondaki .xlsx veya .csv dosyasını kullanın.',
    'Imports.FileTooLarge': 'Dosya çok büyük (en fazla 10 MB).',
    'Imports.TooManyRows': 'Dosyada çok fazla satır var (tabloda en fazla 50.000, toplamda 100.000).',
    'Imports.EmptyFile': 'Dosya boş veya içinde okunacak veri yok.',
    'Imports.ClinicRequired': 'Aşı, klinik geçmiş, hesap hareketi veya randevu kayıtları için klinik seçmelisiniz.',
    'Imports.MappingIncomplete': 'Zorunlu alanlar eşlenmemiş. Eşlemeyi tamamlayın.',
    'Imports.MappingUnknownColumn': 'Eşlemede dosyada olmayan bir sütun var. Sayfayı yenileyip tekrar deneyin.',
    'Imports.MappingSourceReused': 'Aynı sütun iki alana eşlenemez.',
    'Imports.ValueMappingTargetInvalid': 'Seçtiğiniz karşılık kullanılamıyor (pasif veya uyumsuz). Başka bir karşılık seçin.',
    'Imports.BatchNotFound': 'İçe aktarma kaydı bulunamadı.',
    'Imports.DuplicateFile': 'Bu dosya daha önce yüklenmiş.',
    'Imports.RequestIdConflict': 'Bu yükleme farklı bilgilerle daha önce başlatılmış. Sayfayı yenileyip tekrar deneyin.',
    'Imports.AnotherJobRunning': 'Şu anda başka bir içe aktarma işlemi sürüyor. Bitmesini bekleyin.',
    'Imports.PayloadPurged': 'Satır ayrıntısı saklanmıyor (aktarma kesinleşti ya da taslak silindi).',
    'Imports.InvalidState': 'Bu işlem içe aktarmanın şu anki durumunda yapılamaz. Sayfayı yenileyin.',
    'Imports.ConcurrencyConflict': 'Kayıt aynı anda başka bir yerde değişti. Sayfayı yenileyip tekrar deneyin.',
    'Imports.TooManyOpenDrafts': 'En fazla 5 açık taslak olabilir. Eski bir taslağı silin veya tamamlayın.',
    'Imports.ClinicContextMismatch': 'Seçilen klinik, çalıştığınız klinikle uyuşmuyor.',
    'Imports.ValidationStale': 'Doğrulama sonucu eskidi. Yeniden doğrulayın.',
    'Imports.HasErrorRows': 'Hatalı satırlar var; bu seçenekle aktarılamaz.',
    'Imports.ReminderImpactChanged': 'E-posta sayısı değişti. Güncel sayıyı görüp tekrar onaylayın.',
    'Imports.CommitBlocked': 'Aktarma şu an başlatılamıyor. Doğrulama sonucundaki engelleri giderip yeniden doğrulayın.',
    'Imports.AccessDenied': 'Bu işlem için gerekli yetkiniz yok (müşteri, hasta, aşı, muayene, ücret, randevu veya ürün ekleme yetkisi). Yöneticinizle görüşün.',
    'Imports.RollbackBlocked': 'Bağlı kaydı olan kayıtlar var; hiçbir şey silinmedi. Aşağıdaki listeye bakın.',
    'Imports.RollbackWindowClosed': 'Geri alma süresi doldu; aktarma kesinleşti. Aktarmalar yalnız geri alma süresi içinde geri alınabilir.'
};

/**
 * Sunucu açıklaması dosyaya özgü olan kodlar: hangi dosyanın tanınmadığını, hangi dosyanın iki kez yüklendiğini ya da hangi tablonun
 * sınırı aştığını söyler (ör. "muayeneler.xlsx Kolayvet dışa aktarması olarak tanınmadı…"). Açıklama varsa o, yoksa genel metin gösterilir.
 */
const SERVER_DETAIL_CODES: ReadonlySet<string> = new Set(['Imports.UnsupportedFile', 'Imports.TooManyRows', 'Imports.EmptyFile']);

/** Sayfada gösterilecek Türkçe hata; içe aktarma kodları önce, sonra genel panel eşlemesi. */
export function importErrorMessage(err: unknown, fallback: string): string {
    if (!(err instanceof HttpErrorResponse)) {
        return err instanceof Error && err.message ? err.message : fallback;
    }

    const code = problemCodeFromHttpError(err);
    const body = err.error as { detail?: unknown } | null;

    if (code && SERVER_DETAIL_CODES.has(code) && err.status < 500 && typeof body?.detail === 'string' && body.detail.trim()) {
        return body.detail.trim();
    }

    return messageFromHttpError(err, fallback, PROBLEM_MESSAGES);
}

/** Hata gövdesindeki problem kodu (örn. `Imports.DuplicateFile`). */
export function importErrorCode(err: unknown): string | null {
    return err instanceof HttpErrorResponse ? problemCodeFromHttpError(err) : null;
}

/** 409 `Imports.DuplicateFile` yanıtındaki mevcut parti kimliği (`extensions.batchId`). */
export function duplicateBatchId(err: unknown): string | null {
    if (!(err instanceof HttpErrorResponse) || problemCodeFromHttpError(err) !== 'Imports.DuplicateFile') {
        return null;
    }

    const body = err.error as Record<string, unknown> | null;
    const ext = body && typeof body === 'object' ? (body['extensions'] as Record<string, unknown> | undefined) : undefined;
    const id = ext?.['batchId'] ?? body?.['batchId'];

    return typeof id === 'string' && id.trim() ? id.trim() : null;
}

/** Hata gövdesindeki ek alan (`extensions.<key>` ya da düz alan); yoksa undefined. Yalnız kod ve sayı gibi kişisel olmayan alanlar için. */
export function importErrorExtension(err: unknown, key: string): unknown {
    if (!(err instanceof HttpErrorResponse)) {
        return undefined;
    }

    const body = err.error as Record<string, unknown> | null;

    if (!body || typeof body !== 'object') {
        return undefined;
    }

    const ext = body['extensions'];
    const fromExt = ext && typeof ext === 'object' ? (ext as Record<string, unknown>)[key] : undefined;

    return fromExt ?? body[key];
}

/** 409 `Imports.CommitBlocked` yanıtındaki engel kodları (`extensions.blockers`). */
export function importCommitBlockers(err: unknown): string[] {
    const v = importErrorExtension(err, 'blockers');

    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/** 409 `Imports.ReminderImpactChanged` yanıtındaki güncel e-posta sayısı (aşı + randevu; eski sunucuda yalnız aşı). */
export function reminderImpactCurrentCount(err: unknown): number | null {
    const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    const total = importErrorExtension(err, 'totalEmailsWithinReminderWindow');

    if (isCount(total)) {
        return total;
    }

    const v = importErrorExtension(err, 'emailsWithinReminderWindow');

    return isCount(v) ? v : null;
}

/** Onaylanacak e-posta sayısı (sözleşme 12.6): aşı + randevu; eski sunucuda yalnız aşı. */
export function reminderEmailTotal(impact: ImportReminderImpactDto): number {
    return impact.totalEmailsWithinReminderWindow ?? impact.emailsWithinReminderWindow;
}

/**
 * Uç dağıtılmamış ortamlarda yedek davranış (B4 sonrası yalnız bu durumda): yönlendirme bulunamadı (gövdesiz 404), 405 veya 501.
 * Gerçek "kayıt yok" yanıtı problem koduyla gelir (`Imports.BatchNotFound`) ve bu sayılmaz.
 */
export function isEndpointUnavailable(err: unknown): boolean {
    if (!(err instanceof HttpErrorResponse)) {
        return false;
    }

    if (err.status === 405 || err.status === 501) {
        return true;
    }

    return err.status === 404 && !problemCodeFromHttpError(err);
}

/** Geri alma engeli (`Kept`) neden kodları için sade Türkçe (sözleşme 9, B5 tablosu). */
const ROLLBACK_REASON_LABELS: Readonly<Record<string, string>> = {
    LinkedToExamination: 'Aşı bir muayeneye bağlanmış',
    HasAdministration: 'Aşıya bağlı uygulama kaydı var',
    VaccinationModified: 'Aşı sonradan düzenlenmiş',
    HasAppointments: 'Bağlı randevu var',
    HasVisits: 'Bağlı geliş var',
    HasExaminations: 'Bağlı muayene var',
    HasTreatments: 'Bağlı tedavi var',
    HasPrescriptions: 'Bağlı reçete var',
    HasLabResults: 'Bağlı laboratuvar sonucu var',
    HasHospitalizations: 'Bağlı yatış var',
    HasAdministrations: 'Bağlı uygulama kaydı var',
    HasCharges: 'Bağlı ücret var',
    HasPayments: 'Bağlı ödeme var',
    HasSales: 'Bağlı satış var',
    HasContactNotes: 'Bağlı görüşme notu var',
    HasConversations: 'Bağlı portal yazışması var',
    HasCareInstructions: 'Bağlı bakım talimatı var',
    HasChargeSuggestions: 'Bağlı ücret önerisi var',
    HasExaminationTemplates: 'Muayene şablonunda kullanılıyor',
    HasOtherVaccinations: 'Elle ya da başka aktarmayla eklenmiş aşı var',
    HasKeptVaccinations: 'Aşılarından bazıları silinemediği için kalıyor',
    ClientModified: 'Müşteri sonradan düzenlenmiş',
    HasOtherPets: 'Başka yolla eklenmiş hastası var',
    HasKeptPets: 'Hastalarından bazıları silinemediği için kalıyor',
    OwnerUnitBlocked: 'Aynı müşterinin başka bir kaydı silinemediği için bırakıldı',
    // Tam geçiş (sözleşme 12.9)
    AppointmentChanged: 'Randevu sonradan değiştirilmiş veya tamamlanmış',
    ProductModified: 'Ürün sonradan düzenlenmiş',
    HasStock: 'Üründe stok veya stok hareketi var',
    HasVaccineDefinitions: 'Ürüne bağlı aşı tanımı var',
    HasOtherClinicalRecords: 'Başka aktarmayla eklenmiş klinik geçmiş kaydı var',
    HasKeptAppointments: 'Randevularından bazıları silinemediği için kalıyor',
    OpeningBalanceChanged: 'Devir bakiyesine tahsilat bağlanmış veya ücret iptal edilmiş',
    HasOtherAccountEntries: 'Başka aktarmayla eklenmiş hesap hareketi var'
};

export function rollbackReasonLabel(code: string): string {
    return ROLLBACK_REASON_LABELS[code] ?? code;
}

/** Geri alma sayılarının sırası ve birimi; ilk üçü her zaman, yenileri (sözleşme 12.9) yalnız doluysa yazılır. */
const ROLLBACK_COUNT_PARTS: readonly (readonly [keyof ImportRollbackCountsDto, string, boolean])[] = [
    ['clients', 'müşteri', true],
    ['pets', 'hasta', true],
    ['vaccinations', 'aşı', true],
    ['clinicalRecords', 'klinik kayıt', false],
    ['accountEntries', 'hesap hareketi', false],
    ['appointments', 'randevu', false],
    ['products', 'ürün', false],
    ['openingBalances', 'devir bakiyesi', false]
];

export function rollbackCountsText(c: ImportRollbackCountsDto): string {
    return ROLLBACK_COUNT_PARTS.filter(([key, , always]) => always || (c[key] ?? 0) > 0)
        .map(([key, unit]) => `${c[key] ?? 0} ${unit}`)
        .join(' · ');
}

export function rollbackCountsTotal(c: ImportRollbackCountsDto): number {
    return ROLLBACK_COUNT_PARTS.reduce((sum, [key]) => sum + (c[key] ?? 0), 0);
}

export const ROLLBACK_ENTITY_LABELS: Readonly<Record<ImportRollbackEntity, string>> = {
    Client: 'Müşteri',
    Pet: 'Hasta',
    Vaccination: 'Aşı',
    ClinicalRecord: 'Klinik geçmiş kaydı',
    AccountEntry: 'Hesap hareketi',
    Appointment: 'Randevu',
    Product: 'Ürün'
};

/** Tablo adlarının tek kaynağı şema dosyasıdır; geri alma ekranı için buradan da verilir. */
export { IMPORT_TABLE_LABELS };

/** Geri alma önizlemesi uyarıları (sözleşme 7.11). */
const ROLLBACK_WARNING_LABELS: Readonly<Record<string, string>> = {
    'Imports.PetEditsNotTracked': 'Hastalarda sonradan yapılan düzenlemeler izlenemiyor; aktarılan hastalar, sonradan düzenlenmiş olsalar bile silinir.',
    'Imports.RemindersAlreadyReleased': 'Aşı ve randevu hatırlatmaları açılmış; gönderilmiş e-postalar geri alınamaz.'
};

export function rollbackWarningLabel(code: string): string {
    return ROLLBACK_WARNING_LABELS[code] ?? code;
}

/** 409 `Imports.RollbackBlocked` yanıtındaki engelli kayıtlar (`extensions.blockedItems`, en çok 50); yalnız kimlik/satır/neden alanları alınır. */
export function rollbackBlockedItems(err: unknown): ImportRollbackBlockedItemDto[] {
    const v = importErrorExtension(err, 'blockedItems');

    if (!Array.isArray(v)) {
        return [];
    }

    return v
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x) => ({
            entity: x['entity'] as ImportRollbackEntity,
            id: String(x['id'] ?? ''),
            table: x['table'] as ImportTable,
            rowNumber: Number(x['rowNumber'] ?? 0),
            reasons: Array.isArray(x['reasons']) ? x['reasons'].filter((r): r is string => typeof r === 'string') : []
        }));
}

export const IMPORT_MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Yükleme öncesi ön kontrol; backend imzaya bakar, burada yalnız uzantı/boyut/boşluk denetlenir. Sorun yoksa `null`. */
export function precheckImportFile(file: File, extension: '.xlsx' | '.csv'): string | null {
    const name = file.name.toLowerCase();

    if (!name.endsWith(extension)) {
        return extension === '.xlsx' ? 'Yalnızca .xlsx dosyası yüklenebilir (.xls ve makrolu dosyalar desteklenmez).' : 'Yalnızca .csv dosyası yüklenebilir.';
    }

    if (file.size === 0) {
        return 'Dosya boş.';
    }

    if (file.size > IMPORT_MAX_FILE_BYTES) {
        return 'Dosya 10 MB sınırını aşıyor.';
    }

    return null;
}
