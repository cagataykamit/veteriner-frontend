/**
 * Backend ile hizalı operation claim sabitleri (tenant yönetim yüzeyi).
 * @see Tenants.InviteCreate — davet + üye yönetimi guard/menü/CTA
 */
export const TENANT_MANAGEMENT_CLAIM = 'Tenants.InviteCreate' as const;

/**
 * Platform yöneticisi (Vetinity'nin kendi yönetimi): izin değil, JWT `platform_admin` claim'i. `AuthService.hasOperationClaim`
 * bu adı claim'e çevirir; menü ve guard'lar izin listesi gibi kullanır (satış ortakları, ADR-037).
 */
export const PLATFORM_ADMIN_CLAIM = 'platform_admin' as const;

/** Abonelik özeti (okuma) */
export const SUBSCRIPTIONS_READ_CLAIM = 'Subscriptions.Read' as const;

/** Paket değişimi, checkout, bekleyen plan — yazma */
export const SUBSCRIPTIONS_MANAGE_CLAIM = 'Subscriptions.Manage' as const;

/** Hatırlatma geçmişi ve ayarlar görüntüleme */
export const REMINDERS_READ_CLAIM = 'Reminders.Read' as const;

/** Hatırlatma ayarları güncelleme */
export const REMINDERS_MANAGE_CLAIM = 'Reminders.Manage' as const;

/** Yeni klinik oluşturma (panel `settings/clinics/new`) */
export const CLINICS_CREATE_CLAIM = 'Clinics.Create' as const;

/** Klinik okuma (çalışma saatleri GET vb.) */
export const CLINICS_READ_CLAIM = 'Clinics.Read' as const;

/** Klinik güncelleme (profil PUT, çalışma saatleri PUT) */
export const CLINICS_UPDATE_CLAIM = 'Clinics.Update' as const;

/** Müşteri modülü okuma/list/detail */
export const CLIENTS_READ_CLAIM = 'Clients.Read' as const;

/** Müşteri oluşturma */
export const CLIENTS_CREATE_CLAIM = 'Clients.Create' as const;

/** Müşteri güncelleme */
export const CLIENTS_UPDATE_CLAIM = 'Clients.Update' as const;

/** Müşteri silme (yumuşak), "Silinenler" listesi ve geri yükleme (ADR-054 K8) */
export const CLIENTS_DELETE_CLAIM = 'Clients.Delete' as const;
/** KVKK silme talebi için geri alınamaz anonimleştirme ve önizlemesi (ADR-055 K7). */
export const CLIENTS_ANONYMIZE_CLAIM = 'Clients.Anonymize' as const;

/** Müşteri kartına görüşme notu yazma; kendi notunu düzenleme ve silme (P4-14, `CLIENT_CONTACT_NOTES_API_CONTRACT.md` §2). Başkasının notu için kural sunucuda (`canEdit`). */
export const CLIENT_CONTACT_NOTES_CREATE_CLAIM = 'ClientContactNotes.Create' as const;
/** Hasta sahibi mesajlarını okuma ve yanıtlama (`MESSAGING_API_CONTRACT.md`). */
export const MESSAGES_READ_CLAIM = 'Messages.Read' as const;
export const MESSAGES_REPLY_CLAIM = 'Messages.Reply' as const;

/** Hasta sahibi portalı: davet iptali, erişimi kapatma, toplu davet, portal gelen kutusu; yönetici düzeyi (ADR-031, `PORTAL_API_CONTRACT.md` §4) */
export const OWNER_PORTAL_MANAGE_CLAIM = 'OwnerPortal.Manage' as const;
/** Hasta sahibi portalı: müşterinin portal durumunu görme ve tek tek davet gönderme; Sekreter ve Veteriner de (2026-12-03, §4) */
export const OWNER_PORTAL_INVITE_CLAIM = 'OwnerPortal.Invite' as const;
/** Portal daveti için biri yeter (sunucudaki `OwnerPortal_InviteAccess` bileşik politikası, §4): yeni müşteri kutusu, Portal erişimi kartı. */
export const OWNER_PORTAL_INVITE_ACCESS_CLAIMS = [OWNER_PORTAL_INVITE_CLAIM, OWNER_PORTAL_MANAGE_CLAIM] as const;

/** Hayvan modülü okuma/list/detail/history */
export const PETS_READ_CLAIM = 'Pets.Read' as const;

/** Hayvan oluşturma */
export const PETS_CREATE_CLAIM = 'Pets.Create' as const;

/** Hayvan güncelleme */
export const PETS_UPDATE_CLAIM = 'Pets.Update' as const;

/** Hasta silme (yumuşak), "Silinenler" listesi ve geri yükleme (ADR-054 K8) */
export const PETS_DELETE_CLAIM = 'Pets.Delete' as const;

export const APPOINTMENTS_READ_CLAIM = 'Appointments.Read' as const;
export const APPOINTMENTS_CREATE_CLAIM = 'Appointments.Create' as const;
export const APPOINTMENTS_CANCEL_CLAIM = 'Appointments.Cancel' as const;
export const APPOINTMENTS_NOSHOW_CLAIM = 'Appointments.NoShow' as const;
export const APPOINTMENTS_COMPLETE_CLAIM = 'Appointments.Complete' as const;
export const APPOINTMENTS_RESCHEDULE_CLAIM = 'Appointments.Reschedule' as const;
/** Gerekçeyle çakışan, çift, mesai dışı ya da kapalı günde randevu (süreç denetimi bulgu 5/52). */
export const APPOINTMENTS_OVERRIDE_CLAIM = 'Appointments.Override' as const;

/** Online randevu talep kuyruğu: görme, onay, red (ADR-042 K4). */
export const APPOINTMENT_REQUESTS_MANAGE_CLAIM = 'AppointmentRequests.Manage' as const;

export const VISITS_READ_CLAIM = 'Visits.Read' as const;
export const VISITS_CREATE_CLAIM = 'Visits.Create' as const;
export const VISITS_UPDATE_CLAIM = 'Visits.Update' as const;
export const VISITS_CORRECT_CLAIM = 'Visits.Correct' as const;

export const EXAMINATIONS_READ_CLAIM = 'Examinations.Read' as const;
export const EXAMINATIONS_CREATE_CLAIM = 'Examinations.Create' as const;
export const EXAMINATIONS_UPDATE_CLAIM = 'Examinations.Update' as const;
/** Muayene kesinleştirme ve ek not (Veteriner ve yönetim; sekreter yalnız okur). */
export const EXAMINATIONS_FINALIZE_CLAIM = 'Examinations.Finalize' as const;
export const EXAMINATIONS_ADDENDUM_CLAIM = 'Examinations.Addendum' as const;

export const VACCINATIONS_READ_CLAIM = 'Vaccinations.Read' as const;
export const VACCINATIONS_CREATE_CLAIM = 'Vaccinations.Create' as const;
export const VACCINATIONS_UPDATE_CLAIM = 'Vaccinations.Update' as const;

/** Aşı tanımı kataloğu (dropdown / liste) */
export const VACCINE_DEFINITIONS_READ_CLAIM = 'VaccineDefinitions.Read' as const;
/** Kiracı aşı tanımı ve aşı takvimi (TIER-005) yönetimi. */
export const VACCINE_DEFINITIONS_UPDATE_CLAIM = 'VaccineDefinitions.Update' as const;

export const PAYMENTS_READ_CLAIM = 'Payments.Read' as const;
export const PAYMENTS_CREATE_CLAIM = 'Payments.Create' as const;
export const PAYMENTS_UPDATE_CLAIM = 'Payments.Update' as const;
/** Ödeme iptali (yalnız Admin/Owner/ClinicAdmin) — `FINANCE_CORRECTION_API_CONTRACT.md`. */
export const PAYMENTS_CORRECT_CLAIM = 'Payments.Correct' as const;

/** Ücret (Charge) — `docs/CHARGES_API_CONTRACT.md`; Veteriner yalnızca okur. */
export const CHARGES_READ_CLAIM = 'Charges.Read' as const;
export const CHARGES_CREATE_CLAIM = 'Charges.Create' as const;
/** Ücret düzeltme ve iptal (yalnız Admin/Owner/ClinicAdmin) — `FINANCE_CORRECTION_API_CONTRACT.md`. */
export const CHARGES_CORRECT_CLAIM = 'Charges.Correct' as const;

/** Günlük kasa sayımı (TIER-008) — `CASH_COUNT_API_CONTRACT.md` §6; düzeltme ve iptal yalnız Admin/Owner/ClinicAdmin. */
export const CASH_COUNTS_READ_CLAIM = 'CashCounts.Read' as const;
export const CASH_COUNTS_CREATE_CLAIM = 'CashCounts.Create' as const;
export const CASH_COUNTS_CORRECT_CLAIM = 'CashCounts.Correct' as const;
/** Kasalar, gelir/gider türleri, kasa hareketleri ve raporu görme (TIER-008); ödeme ekranında kasa seçimi için de gerekir. */
export const CASH_REGISTERS_READ_CLAIM = 'CashRegisters.Read' as const;
/** Kasa ve gelir/gider türü tanımı (yönetici düzeyi). */
export const CASH_REGISTERS_MANAGE_CLAIM = 'CashRegisters.Manage' as const;
export const CASH_MOVEMENTS_CREATE_CLAIM = 'CashMovements.Create' as const;
/** Kasa hareketi ve aktarım iptali (yönetici düzeyi, ADR-012 K2). */
export const CASH_MOVEMENTS_VOID_CLAIM = 'CashMovements.Void' as const;

/** Gider kaydı (M1) — `EXPENSES_API_CONTRACT.md` §7; liste, gelir-gider raporu, yeni gider ve belge, iptal. Admin/Owner/ClinicAdmin, her pakette. */
export const EXPENSES_READ_CLAIM = 'Expenses.Read' as const;
export const EXPENSES_CREATE_CLAIM = 'Expenses.Create' as const;
export const EXPENSES_VOID_CLAIM = 'Expenses.Void' as const;

/** Dış API anahtarları (TIER-009) — `EXTERNAL_API_CONTRACT.md` §6; oluşturma, liste ve iptal. Yalnız Admin/Owner. */
export const API_KEYS_MANAGE_CLAIM = 'ApiKeys.Manage' as const;

/** Tüm veri dışa aktarma — `DATA_EXPORT_API_CONTRACT.md` §2; talep, liste ve indirme. Yalnız Admin/Owner, salt okunur abonelikte de açık. */
export const DATA_EXPORT_MANAGE_CLAIM = 'DataExport.Manage' as const;

/** Size özel geliştirme talepleri (TIER-010) — `CUSTOM_DEVELOPMENT_REQUESTS_API_CONTRACT.md` §7; liste ve yeni talep. Yalnız Admin/Owner. */
export const CUSTOM_DEVELOPMENT_REQUESTS_MANAGE_CLAIM = 'CustomDevelopmentRequests.Manage' as const;

/** Doğrudan ürün satışı — `DIRECT_SALE_API_CONTRACT.md` §5; iptal yalnız Admin/Owner/ClinicAdmin. */
export const SALES_READ_CLAIM = 'Sales.Read' as const;
export const SALES_CREATE_CLAIM = 'Sales.Create' as const;
export const SALES_CORRECT_CLAIM = 'Sales.Correct' as const;

/** e-belge (`E_DOCUMENTS_API_CONTRACT.md`): okuma ve PDF; kesme (yeniden dene, vazgeç dahil); iptal. */
export const EDOCUMENTS_READ_CLAIM = 'EDocuments.Read' as const;
export const EDOCUMENTS_ISSUE_CLAIM = 'EDocuments.Issue' as const;
export const EDOCUMENTS_CANCEL_CLAIM = 'EDocuments.Cancel' as const;

export const TREATMENTS_READ_CLAIM ='Treatments.Read' as const;
export const TREATMENTS_CREATE_CLAIM = 'Treatments.Create' as const;
export const TREATMENTS_UPDATE_CLAIM = 'Treatments.Update' as const;

export const PRESCRIPTIONS_READ_CLAIM = 'Prescriptions.Read' as const;
export const PRESCRIPTIONS_CREATE_CLAIM = 'Prescriptions.Create' as const;
export const PRESCRIPTIONS_UPDATE_CLAIM = 'Prescriptions.Update' as const;

/** Uygulama kaydı (stok düşer) — `docs/ADMINISTRATIONS_API_CONTRACT.md` §2; Sekreter yalnız okur. */
export const ADMINISTRATIONS_READ_CLAIM = 'Administrations.Read' as const;
export const ADMINISTRATIONS_CREATE_CLAIM = 'Administrations.Create' as const;
/** Uygulama iptali (gerekçeli; stok geri verilir). */
export const ADMINISTRATIONS_CORRECT_CLAIM = 'Administrations.Correct' as const;

export const LAB_RESULTS_READ_CLAIM = 'LabResults.Read' as const;
export const LAB_RESULTS_CREATE_CLAIM = 'LabResults.Create' as const;
export const LAB_RESULTS_UPDATE_CLAIM = 'LabResults.Update' as const;

/** Görüntüleme kaydı ve dosyaları — `docs/IMAGING_API_CONTRACT.md` §3; Sekreter yalnız okur. Dosya yükleme `Create` ister. */
export const IMAGING_READ_CLAIM = 'Imaging.Read' as const;
export const IMAGING_CREATE_CLAIM = 'Imaging.Create' as const;
export const IMAGING_UPDATE_CLAIM = 'Imaging.Update' as const;
export const IMAGING_CANCEL_CLAIM = 'Imaging.Cancel' as const;

/** Cihaz köprüsü ekleme, anahtar döndürme ve iptal — `DEVICE_INTEGRATION_API_CONTRACT.md` §3; Admin, Owner, ClinicAdmin. */
export const DEVICE_BRIDGES_MANAGE_CLAIM = 'DeviceBridges.Manage' as const;
/** Eşleşmeyen cihaz sonuçları kutusu, hastaya bağlama ve yok sayma (§5); yöneticiler ve Veteriner. Hasta bazlı okuma lab ya da görüntüleme okumasıyla. */
export const DEVICE_RESULTS_MANAGE_CLAIM = 'DeviceResults.Manage' as const;

export const HOSPITALIZATIONS_READ_CLAIM = 'Hospitalizations.Read' as const;
export const HOSPITALIZATIONS_CREATE_CLAIM = 'Hospitalizations.Create' as const;
export const HOSPITALIZATIONS_UPDATE_CLAIM = 'Hospitalizations.Update' as const;
export const HOSPITALIZATIONS_DISCHARGE_CLAIM = 'Hospitalizations.Discharge' as const;

export const CARE_INSTRUCTIONS_READ_CLAIM = 'CareInstructions.Read' as const;
export const CARE_INSTRUCTIONS_CREATE_CLAIM = 'CareInstructions.Create' as const;
export const CARE_INSTRUCTIONS_UPDATE_CLAIM = 'CareInstructions.Update' as const;

export const VITAL_MEASUREMENTS_READ_CLAIM = 'VitalMeasurements.Read' as const;
export const VITAL_MEASUREMENTS_CREATE_CLAIM = 'VitalMeasurements.Create' as const;
/** Düzenleme ve gerekçeli iptal. */
export const VITAL_MEASUREMENTS_UPDATE_CLAIM = 'VitalMeasurements.Update' as const;

/** Ürün kategorileri — liste/detay */
export const PRODUCT_CATEGORIES_READ_CLAIM = 'ProductCategories.Read' as const;

/** Ürün kategorisi oluşturma */
export const PRODUCT_CATEGORIES_CREATE_CLAIM = 'ProductCategories.Create' as const;

/** Ürün kategorisi güncelleme */
export const PRODUCT_CATEGORIES_UPDATE_CLAIM = 'ProductCategories.Update' as const;

/** Ürün kategorisi pasifleştirme */
export const PRODUCT_CATEGORIES_DEACTIVATE_CLAIM = 'ProductCategories.Deactivate' as const;

/** Ürün modülü okuma/liste/detay */
export const PRODUCTS_READ_CLAIM = 'Products.Read' as const;

/** Ürün oluşturma */
export const PRODUCTS_CREATE_CLAIM = 'Products.Create' as const;

/** Ürün güncelleme */
export const PRODUCTS_UPDATE_CLAIM = 'Products.Update' as const;

/** Ürün pasifleştirme */
export const PRODUCTS_DEACTIVATE_CLAIM = 'Products.Deactivate' as const;

/** Stok hareketleri okuma */
export const STOCK_MOVEMENTS_READ_CLAIM = 'StockMovements.Read' as const;

/** Stok hareketi oluşturma */
export const STOCK_MOVEMENTS_CREATE_CLAIM = 'StockMovements.Create' as const;

/** Tür (species) referansı — liste/okuma */
export const SPECIES_READ_CLAIM = 'Species.Read' as const;

/** Tür oluşturma */
export const SPECIES_CREATE_CLAIM = 'Species.Create' as const;

/** Tür güncelleme */
export const SPECIES_UPDATE_CLAIM = 'Species.Update' as const;

/** Irk (breed) referansı — liste/okuma */
export const BREEDS_READ_CLAIM = 'Breeds.Read' as const;

/** Irk oluşturma */
export const BREEDS_CREATE_CLAIM = 'Breeds.Create' as const;

/** Irk güncelleme */
export const BREEDS_UPDATE_CLAIM = 'Breeds.Update' as const;

/** Tanı/şikâyet sözlüğü — liste/arama (muayene alanlarında seçim) */
export const CLINICAL_TERMS_READ_CLAIM = 'ClinicalTerms.Read' as const;

/** İlaç rehberi — ruhsatlı ürün kataloğu arama/okuma; her rolde (REF-001) */
export const DRUG_GUIDE_READ_CLAIM = 'DrugGuide.Read' as const;

/** Sözlüğe kliniğe özel terim ekleme */
export const CLINICAL_TERMS_CREATE_CLAIM = 'ClinicalTerms.Create' as const;

/** Kliniğe özel terimin adını düzeltme */
export const CLINICAL_TERMS_UPDATE_CLAIM = 'ClinicalTerms.Update' as const;

/** Kliniğe özel terimi pasifleştirme / etkinleştirme */
export const CLINICAL_TERMS_DEACTIVATE_CLAIM = 'ClinicalTerms.Deactivate' as const;

/** Muayene şablonu — liste/arama (uygulama seçicisi ve yönetim) */
export const EXAMINATION_TEMPLATES_READ_CLAIM = 'ExaminationTemplates.Read' as const;

/** Kliniğe özel muayene şablonu ekleme (kopyala ve düzenle dahil) */
export const EXAMINATION_TEMPLATES_CREATE_CLAIM = 'ExaminationTemplates.Create' as const;

/** Kliniğe özel muayene şablonunu düzenleme */
export const EXAMINATION_TEMPLATES_UPDATE_CLAIM = 'ExaminationTemplates.Update' as const;

/** Kliniğe özel muayene şablonunu pasifleştirme / etkinleştirme */
export const EXAMINATION_TEMPLATES_DEACTIVATE_CLAIM = 'ExaminationTemplates.Deactivate' as const;

/** Şablonu muayeneye uygulama; ayrıca `Examinations.Update` + `Administrations.Create` gerekir */
export const EXAMINATION_TEMPLATES_APPLY_CLAIM = 'ExaminationTemplates.Apply' as const;

/** Klinik metin parçaları — liste (muayene metin alanında `#` seçicisi ve yönetim) */
export const CLINICAL_SNIPPETS_READ_CLAIM = 'ClinicalSnippets.Read' as const;

/** Metin parçası ekleme */
export const CLINICAL_SNIPPETS_CREATE_CLAIM = 'ClinicalSnippets.Create' as const;

/** Metin parçasını düzenleme */
export const CLINICAL_SNIPPETS_UPDATE_CLAIM = 'ClinicalSnippets.Update' as const;

/** Metin parçasını pasifleştirme / etkinleştirme */
export const CLINICAL_SNIPPETS_DEACTIVATE_CLAIM = 'ClinicalSnippets.Deactivate' as const;

/** Veri içe aktarma: parti listesi, önizleme ve şablon (yönetici düzeyi) */
export const IMPORTS_READ_CLAIM = 'Imports.Read' as const;

/** Veri içe aktarma: yükleme, eşleme, doğrulama ve taslağı silme */
export const IMPORTS_MANAGE_CLAIM = 'Imports.Manage' as const;

/** Veri içe aktarma: onaylayıp uygulama ve hatırlatmaları açma */
export const IMPORTS_COMMIT_CLAIM = 'Imports.Commit' as const;

/** Yapay zekâ özelliklerini kullanma (`AI_HISTORY_SUMMARY_API_CONTRACT.md` §0); sekretere verilmez. Yoksa AI girişleri hiç görünmez. */
export const AI_USE_CLAIM = 'Ai.Use' as const;
