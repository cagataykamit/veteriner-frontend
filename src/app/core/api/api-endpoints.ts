/**
 * Backend Veteriner API (OpenAPI 3) — Swagger ile uyumlu tam path'ler.
 * @see https://localhost:7173/swagger/index.html
 * @see ../../../../docs/BACKEND-INTEGRATION.md — query/create varsayımları ve notlar.
 */
export const ApiEndpoints = {
    auth: {
        login: () => `/api/v1/Auth/login`,
        refresh: () => `/api/v1/Auth/refresh`,
        selectClinic: () => `/api/v1/auth/select-clinic`,
        logout: () => `/api/v1/Auth/logout`,
        logoutAll: () => `/api/v1/Auth/logout-all`
    },
    me: {
        clinics: () => `/api/v1/me/clinics`,
        accountSummary: () => `/api/v1/me/account-summary`,
        changePassword: () => `/api/v1/me/change-password`,
        /** PUT; gövde `{ displayName: string | null }`, boş değer adı temizler, `204`. */
        displayName: () => `/api/v1/me/display-name`,
        /** PUT; gövde `{ title, diplomaNumber, chamberRegistrationNumber }` (tam değiştirme), `204` (`PRINTOUTS_API_CONTRACT.md` §2.1). */
        professionalIdentity: () => `/api/v1/me/professional-identity`,
        /** GET bekleyen hukuki kabuller, POST kabul (Veteriner `docs/LEGAL_ACCEPTANCE_API_CONTRACT.md` §4–5). */
        legalAcceptances: () => `/api/v1/me/legal-acceptances`
    },
    /** Kiracı firma / fatura profili — panel JWT kiracı bağlamında. */
    organization: {
        billingProfile: () => `/api/v1/organization/billing-profile`
    },
    password: {
        requestReset: () => `/api/v1/password/request-reset`,
        confirmReset: () => `/api/v1/password/confirm`
    },
    /** Panel JWT kiracı bağlamında klinik rehberi; `me.clinics` kişisel üyelik listesidir. */
    clinics: {
        list: () => `/api/v1/clinics`,
        byId: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}`,
        activate: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/activate`,
        deactivate: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/deactivate`,
        /** Çıktı başlığı ve logosu; kliniğe erişen her personel (`PRINTOUTS_API_CONTRACT.md` §2.3). */
        printHeader: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/print-header`,
        printHeaderLogo: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/print-header/logo`,
        workingHours: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/working-hours`,
        appointmentSettings: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/appointment-settings`,
        /** KVKK açık rıza formu şablonu; GET `Clinics.Read` | `Clinics.Update` | `Clients.Read`, PUT `Clinics.Update` (`KVKK_CONSENT_API_CONTRACT.md` §2). */
        kvkkFormTemplate: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/kvkk-form-template`,
        /** GET `Clinics.Read`, PUT `Clinics.Update` `{ isEnabled }`; kayıt yoksa açık (`PORTAL_API_CONTRACT.md` §12). */
        portalSettings: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/portal-settings`,
        /** GET `OwnerPortal.Invite` ya da `Manage`; klinikten davet gidebilir mi (paket, portal ayarı) — yeni müşteri formu (`PORTAL_API_CONTRACT.md` §4.5). */
        portalInviteAvailability: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/portal-invites/availability`,
        /** GET `OwnerPortal.Manage`; toplu davet özeti (§4.5). */
        portalBulkInvitePreview: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/portal-invites/bulk-preview`,
        /** POST `OwnerPortal.Manage`; toplu davet, en çok 200/istek, tekrar çalıştırılabilir (§4.5). */
        portalBulkInvite: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/portal-invites/bulk`,
        /** GET `Clinics.Read`, PUT `Clinics.Update` `{ isEnabled, acknowledgementVersion? }`; kayıt yoksa kapalı (`AI_HISTORY_SUMMARY_API_CONTRACT.md` §3a). */
        aiSettings: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/ai-settings`,
        /** GET `Clinics.Read`; Ayarlar kartlarının durumu tek çağrıda (`CLINIC_FEATURE_STATUS_API_CONTRACT.md`). */
        featureStatus: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/feature-status`,
        /** KVKK aydınlatma metni şablonu; açık rıza şablonuyla aynı sözleşme ve izinler (`KVKK_CONSENT_API_CONTRACT.md` §2b). */
        kvkkDisclosureTemplate: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/kvkk-disclosure-template`,
        /** Mükellef ayarları; GET `Clinics.Read`, PUT `Clinics.Update` (`INVOICING_IDENTITY_API_CONTRACT.md` §3). */
        taxpayerSettings: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/taxpayer-settings`,
        /** e-belge entegratör bağlantısı; GET `Clinics.Read`, DELETE ve alt uçlar `Clinics.Update` (`E_DOCUMENTS_API_CONTRACT.md` §3). */
        eDocumentConnection: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/e-document-connection`,
        /** POST `{ provider, apiKey }` → bağlantı; API anahtarıyla bağlanan entegratör (anahtar yanıtta dönmez). */
        eDocumentConnectionCredentials: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/e-document-connection/credentials`,
        /** POST; bağlantıyı sınar. */
        eDocumentConnectionVerify: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/e-document-connection/verify`,
        /** GET `Clinics.Read`, PUT `Clinics.Update`: otomatik e-belge, gün sonu saati, ödeme ekranı varsayılanı, belge türü özeti. */
        eDocumentSettings: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/e-document-settings`,
        /** WhatsApp (Meta Cloud API) bağlantısı; GET `Clinics.Read`, DELETE ve yazma alt uçları `Clinics.Update` (`WHATSAPP_API_CONTRACT.md` §2). */
        whatsAppConnection: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection`,
        /** POST `{ phoneNumberId, businessAccountId, accessToken, appSecret }`; belirteç ve gizli anahtar yanıtta dönmez. */
        whatsAppConnectionCredentials: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection/credentials`,
        /** POST; numarayı Meta'dan yeniden okur. */
        whatsAppConnectionVerify: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection/verify`,
        /** PUT `{ sendingEnabled, appointmentTemplateName?, vaccinationTemplateName?, templateLanguage? }`. */
        whatsAppSettings: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection/settings`,
        /** GET şablonların Meta durumu (§3). */
        whatsAppTemplates: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection/templates`,
        /** POST; Meta'da olmayan şablonları onaya gönderir. */
        whatsAppTemplatesSubmit: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection/templates/submit`,
        /** POST `{ recipientPhone, template }` deneme iletisi (§4.1). */
        whatsAppTestMessage: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection/test-message`,
        /** GET `?status=&page=&pageSize=` gönderim geçmişi (§4.2). */
        whatsAppMessages: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/whatsapp-connection/messages`,
        /** Geliş formundaki sorumlu hekim seçimi (`Visits.Create`). */
        veterinarians: (id: string) => `/api/v1/clinics/${encodeURIComponent(id)}/veterinarians`
    },
    visits: {
        /** Geliş kaydı (POST). */
        create: () => `/api/v1/visits`,
        /** Query: `clinicId`, `localDate` (İstanbul günü, `yyyy-MM-dd`), `voided`. */
        today: () => `/api/v1/visits/today`,
        /** Bugün açık iş sayısının arkasındaki ziyaretler (`OPEN_ITEMS_API_CONTRACT.md` §10). Query: `clinicId`. */
        openItems: (kind: 'uncharged' | 'incomplete') => `/api/v1/visits/open-items/${kind}`,
        /** Bugün "Tekrar ara" listesi (`OPEN_ITEMS_API_CONTRACT.md` madde 11). */
        openItemFollowUps: () => '/api/v1/visits/open-items/follow-ups',
        byId: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}`,
        start: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}/start`,
        complete: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}/complete`,
        /** "Hesabı kapat" paneli okuması (BE `VISIT_CHECKOUT_API_CONTRACT.md`). */
        checkoutSummary: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}/checkout-summary`,
        corrections: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}/corrections`,
        restore: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}/restore`,
        urgency: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}/urgency`,
        preparation: (id: string) => `/api/v1/visits/${encodeURIComponent(id)}/preparation`
    },
    charges: {
        /** GET (Query: `page`, `pageSize`, `clinicId`, `clientId`, `petId`, `visitId`, `examinationId`) ve POST. */
        list: () => `/api/v1/charges`,
        /** GET; PUT = düzeltme (`Charges.Correct`, gerekçe zorunlu). */
        byId: (id: string) => `/api/v1/charges/${encodeURIComponent(id)}`,
        /** POST `{ reason }`; 204. */
        void: (id: string) => `/api/v1/charges/${encodeURIComponent(id)}/void`,
        /** POST (`Charges.Create`) çok kalemli ücret `{ clientId, …, requestId, lines[] }`; 200 `{ created, charges, totalAmount }` (ADR-056 K2). */
        batch: () => `/api/v1/charges/batch`,
        /** PUT (`Charges.Create`) `{ chargeIds, dueDate }` aynı müşterinin ücretlerine vade verir/kaldırır (M7, `CHARGE_DUE_DATE_API_CONTRACT.md`). */
        dueDate: () => `/api/v1/charges/due-date`
    },
    /** Günlük kasa kontrolü (TIER-008, `CASH_COUNT_API_CONTRACT.md`): tek klinik zorunlu. */
    cashCounts: {
        /** GET `?date=&clinicId=`; beklenen nakit, geçerli sayım, önceki sayım ve günün düzeltme izi. */
        day: () => `/api/v1/cash-counts/day`,
        /** GET geçmiş (`from`, `to`, `clinicId`, `includeVoided`, `page`, `pageSize`); POST yeni sayım. */
        list: () => `/api/v1/cash-counts`,
        /** POST `{ openingAmount, countedAmount, expectedCashAmount, note, reason }`; yerine geçen kaydı döner. */
        correct: (id: string) => `/api/v1/cash-counts/${encodeURIComponent(id)}/correct`,
        /** POST `{ reason }`; 204. */
        void: (id: string) => `/api/v1/cash-counts/${encodeURIComponent(id)}/void`
    },
    /** Kasalar ve kasa hareketleri raporu (TIER-008, `CASH_REGISTERS_API_CONTRACT.md`): tek klinik zorunlu. */
    cashRegisters: {
        /** GET `?clinicId=&includeInactive=`; POST `{ clinicId, code, name }`. */
        list: () => `/api/v1/cash-registers`,
        /** PUT `{ code, name, isActive }`; Ana kasa pasife alınamaz. */
        byId: (id: string) => `/api/v1/cash-registers/${encodeURIComponent(id)}`,
        /** GET `?from=&to=&clinicId=&cashRegisterId=`; devreden, hareketler, dönem sonu. */
        report: () => `/api/v1/cash-registers/report`,
        reportExport: () => `/api/v1/cash-registers/report/export`,
        reportExportXlsx: () => `/api/v1/cash-registers/report/export-xlsx`
    },
    /** Kasa giriş/çıkışı, aktarım ve gelir/gider türleri (TIER-008). */
    cashMovements: {
        /** GET liste (`from`, `to`, `clinicId`, `cashRegisterId`, `includeVoided`, sayfa); POST giriş/çıkış. */
        list: () => `/api/v1/cash-movements`,
        /** POST `{ clinicId, sourceCashRegisterId, targetCashRegisterId, businessDate, amount, description }`. */
        transfers: () => `/api/v1/cash-movements/transfers`,
        /** POST `{ reason }`; 204. Aktarımda iki bacak birlikte. */
        void: (id: string) => `/api/v1/cash-movements/${encodeURIComponent(id)}/void`,
        /** GET `?includeInactive=`; POST `{ name }`. */
        categories: () => `/api/v1/cash-movements/categories`,
        /** PUT `{ name, isActive }`. */
        categoryById: (id: string) => `/api/v1/cash-movements/categories/${encodeURIComponent(id)}`
    },
    /** Gider kaydı (M1, `EXPENSES_API_CONTRACT.md`): her pakette; tek klinik, en çok 366 gün. */
    expenses: {
        /** GET `?from&to&clinicId&categoryId&method&supplierId&includeVoided&page&pageSize` (`ExpenseListDto`); POST yeni gider. */
        list: () => `/api/v1/expenses`,
        byId: (id: string) => `/api/v1/expenses/${encodeURIComponent(id)}`,
        /** POST `{ reason }`; 204. Nakit giderin kasa çıkışı birlikte iptal edilir. */
        void: (id: string) => `/api/v1/expenses/${encodeURIComponent(id)}/void`,
        /** Belge eklerinin sahip kökü (`/files`, `/files/{fileId}/content`, `/files/{fileId}/access-url`). */
        filesOwner: (id: string) => `/api/v1/expenses/${encodeURIComponent(id)}`
    },
    /** Tedarikçi cari (M5, `SUPPLIERS_API_CONTRACT.md`): gider izinleri, her pakette. Ödeme `expenses.list` POST ile (`supplierId`). */
    suppliers: {
        /** GET `?search&status&withBalanceOnly&clinicId&page&pageSize` (`SupplierListDto`); POST yeni tedarikçi. */
        list: () => `/api/v1/suppliers`,
        /** GET kart; PUT tüm alanlar + `isActive`. */
        byId: (id: string) => `/api/v1/suppliers/${encodeURIComponent(id)}`,
        /** POST elle alış (borç). */
        bills: (id: string) => `/api/v1/suppliers/${encodeURIComponent(id)}/bills`,
        /** POST `{ reason }`; 204. Ödemesi yapılmış alış 409. */
        voidBill: (billId: string) => `/api/v1/suppliers/bills/${encodeURIComponent(billId)}/void`,
        /** GET `?from&to`; `/pdf` ve `/export-xlsx` aynı dönemle. */
        statement: (id: string) => `/api/v1/suppliers/${encodeURIComponent(id)}/statement`,
        statementPdf: (id: string) => `/api/v1/suppliers/${encodeURIComponent(id)}/statement/pdf`,
        statementXlsx: (id: string) => `/api/v1/suppliers/${encodeURIComponent(id)}/statement/export-xlsx`
    },
    /** Dış API anahtarları (TIER-009, `EXTERNAL_API_CONTRACT.md` §6): `ApiKeys.Manage`. */
    apiKeys: {
        /** GET liste; POST `{ name, scopes }`, açık anahtar yalnız bu yanıtta döner. */
        list: () => `/api/v1/api-keys`,
        /** POST; 204. Geri alınmaz. */
        revoke: (id: string) => `/api/v1/api-keys/${encodeURIComponent(id)}/revoke`
    },
    /** Klinik köprüsü (`DEVICE_INTEGRATION_API_CONTRACT.md` §3): `DeviceBridges.Manage`. */
    deviceBridges: {
        /** GET `?clinicId=`; POST `{ clinicId?, name }`, açık anahtar yalnız bu yanıtta döner. */
        list: () => `/api/v1/device-bridges`,
        /** POST; yeni anahtar döner, eskisi hemen geçersiz olur. */
        rotateKey: (id: string) => `/api/v1/device-bridges/${encodeURIComponent(id)}/rotate-key`,
        /** POST; 204. Geri alınmaz. */
        revoke: (id: string) => `/api/v1/device-bridges/${encodeURIComponent(id)}/revoke`
    },
    /** Cihaz sonuçları (§5): kutu `DeviceResults.Manage`; `petId` verilince lab ya da görüntüleme okuması yeter. */
    deviceResults: {
        /** Query: `clinicId`, `status`, `petId`, `page`, `pageSize`. */
        list: () => `/api/v1/device-results`,
        byId: (id: string) => `/api/v1/device-results/${encodeURIComponent(id)}`,
        /** PNG önizleme; yalnız kimlikli istekle (blob), yoksa 404 `DeviceResults.NoPreview`. */
        preview: (id: string) => `/api/v1/device-results/${encodeURIComponent(id)}/preview`,
        /** Ham mesaj ya da orijinal DICOM (indirme). */
        raw: (id: string) => `/api/v1/device-results/${encodeURIComponent(id)}/raw`,
        /** POST `{ petId, rowVersion? }`. */
        link: (id: string) => `/api/v1/device-results/${encodeURIComponent(id)}/link`,
        /** POST `{ note?, rowVersion? }`. */
        dismiss: (id: string) => `/api/v1/device-results/${encodeURIComponent(id)}/dismiss`
    },
    /** Tüm veri dışa aktarma (`DATA_EXPORT_API_CONTRACT.md` §4): `DataExport.Manage`. */
    dataExports: {
        /** GET özet ve son işler; POST yeni talep (202). */
        list: () => `/api/v1/data-exports`,
        /** GET ZIP; yalnız kimlikli istekle. */
        download: (id: string) => `/api/v1/data-exports/${encodeURIComponent(id)}/download`
    },
    /** Size özel geliştirme talepleri (TIER-010, `CUSTOM_DEVELOPMENT_REQUESTS_API_CONTRACT.md` §3): `CustomDevelopmentRequests.Manage`. */
    customDevelopmentRequests: {
        /** GET liste ve açık talep sınırı; POST yeni talep (Kurumsal). */
        list: () => `/api/v1/custom-development-requests`,
        /** GET talepler, ücret bilgisi ve görüşme süresi; POST yeni geçiş desteği talebi (TIER-021, §11; her pakette). */
        migrationSupport: () => `/api/v1/custom-development-requests/migration-support`
    },
    /** Bekleme listesi (TIER-018, Veteriner `docs/WAITLIST_API_CONTRACT.md` §2): okuma `Appointments.Read`, yazma `Appointments.Create`. */
    waitlistEntries: {
        /** GET (query: `clinicId`, `veterinarianUserId`, `status`); POST yeni kayıt (Profesyonel, Kurumsal). */
        list: () => `/api/v1/waitlist-entries`,
        /** GET kayıt, geçmiş ve teklifler. */
        detail: (id: string) => `/api/v1/waitlist-entries/${encodeURIComponent(id)}`,
        /** POST `{ reason }`: kaydı kapatır, açık teklif geri çekilir. */
        close: (id: string) => `/api/v1/waitlist-entries/${encodeURIComponent(id)}/close`,
        /** POST `{ direction: 'Up' | 'Down' }`. */
        move: (id: string) => `/api/v1/waitlist-entries/${encodeURIComponent(id)}/move`,
        /** POST `{ sourceAppointmentId }`: elle teklif. */
        offers: (id: string) => `/api/v1/waitlist-entries/${encodeURIComponent(id)}/offers`,
        /** GET iptal edilen randevunun boşalttığı saat ve uyan kayıtlar. */
        slot: (appointmentId: string) => `/api/v1/waitlist-entries/slots/${encodeURIComponent(appointmentId)}`,
        /** GET (query: `clinicId`): Bugün ekranı bilgisi. */
        today: () => `/api/v1/waitlist-entries/today`
    },
    /** Ücret bekleyen kalemler (ADR-018). */
    chargeSuggestions: {
        /** GET (`Charges.Read`; query: `page`, `pageSize`, `clinicId`, `petId`, `examinationId`, `visitId`; yalnız `Pending`). */
        list: () => `/api/v1/charge-suggestions`,
        /** POST (`Charges.Create`); gövde opsiyonel `{ description, quantity, unitPrice, requestId }`; 201 yeni ücret, 200 aynı `requestId`. */
        convert: (id: string) => `/api/v1/charge-suggestions/${encodeURIComponent(id)}/convert`,
        /** POST (`Charges.Create`) `{ reason }` (5–500); 200 kalem. */
        waive: (id: string) => `/api/v1/charge-suggestions/${encodeURIComponent(id)}/waive`,
        /** POST (`Charges.Create`) `{ ids, requestId }` (1–200); atomik toplu çevirme, 200 `{ charges, totalAmount }` (ADR-056 K1). */
        convertBatch: () => `/api/v1/charge-suggestions/convert-batch`
    },
    clients: {
        /** Query: `Page`, `PageSize`, `Search`, `Sort`, `Order` (canonical — @see docs/BACKEND-INTEGRATION.md). */
        list: () => `/api/v1/clients`,
        /** GET `Clients.Read`; `page`, `pageSize`, `search`, `allowed`, `preferredWhatsAppOnly` — WhatsApp izni toplu işaretleme listesi (`WHATSAPP_API_CONTRACT.md` §8.2). */
        whatsAppConsent: () => `/api/v1/clients/whatsapp-consent`,
        /** POST `Clients.Update`; `{ clientIds, declarationAccepted }`, en çok 200 (§8.3). */
        whatsAppConsentBulk: () => `/api/v1/clients/whatsapp-consent/bulk`,
        /** GET; DELETE `Clients.Delete` yumuşak siler, hastaları da (`CLIENT_PET_DELETION_API_CONTRACT.md` §2). */
        byId: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}`,
        /** POST `Clients.Delete`; 204, birlikte silinen hastalar da geri gelir (§2). */
        restore: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/restore`,
        /** GET `Clients.Delete`; `page`, `pageSize`, `search`; en son silinen önce (§2). */
        deleted: () => `/api/v1/clients/deleted`,
        /** GET `Clients.Delete`: silme penceresinin ön kontrolü (engeller, borç, en yakın randevu, açık KVKK talebi; süreç denetimi bulgu 53). */
        deletionCheck: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/deletion-check`,
        /** GET `Clients.Anonymize`: KVKK anonimleştirme önizlemesi (ADR-055 K4, birinci adım). */
        anonymizationPreview: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/anonymization-preview`,
        /** POST `Clients.Anonymize`: geri alınamaz anonimleştirme (ikinci adım; `CLIENT_ANONYMIZATION_API_CONTRACT.md`). */
        anonymize: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/anonymize`,
        /** POST: müşteri + hayvan tek işlemde (`Clients.Create` ve `Pets.Create`); Visit açmaz. */
        quickRegister: () => `/api/v1/clients/quick-register`,
        recentSummary: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/recent-summary`,
        paymentSummary: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/payment-summary`,
        /** `Charges.Read`; yalnız açık ücretler, hayvan ve ziyaret kırılımıyla (`CLIENT_BALANCE_API_CONTRACT.md`). */
        balance: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/balance`,
        /** PUT; `Clients.Update`, `rowVersion` zorunlu (`KVKK_CONSENT_API_CONTRACT.md` §1). */
        kvkkConsent: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/kvkk-consent`,
        /** GET; `Clients.Read`, salt okunur KVKK veri kopyası; her çağrı audit'e yazılır (`CLIENT_DATA_EXPORT_API_CONTRACT.md`). */
        dataExport: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/data-export`,
        /** GET; `Clients.Update`, düzenleme formu için tam TCKN/VKN (`INVOICING_IDENTITY_API_CONTRACT.md` §2); audit'e yazılır. */
        invoicingIdentity: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/invoicing-identity`,
        /** GET; `OwnerPortal.Invite` ya da `Manage`, bağ durumu + son 20 davet (`PORTAL_API_CONTRACT.md` §4.1). */
        portalAccess: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/portal-access`,
        /** POST; gövde opsiyonel `{ clinicId }`, klinik context-first (§4.2). */
        portalInvites: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/portal-invites`,
        /** POST; 204, yalnız bekleyen davet (§4.3). */
        portalInviteRevoke: (id: string, inviteId: string) => `/api/v1/clients/${encodeURIComponent(id)}/portal-invites/${encodeURIComponent(inviteId)}/revoke`,
        /** POST; 204, bağ `Closed` olur, silinmez (§4.4). */
        portalLinkClose: (id: string, linkId: string) => `/api/v1/clients/${encodeURIComponent(id)}/portal-links/${encodeURIComponent(linkId)}/close`,
        /** GET `Charges.Read`; `?includeClosed=true` tüm krediler (`CLIENT_CREDIT_API_CONTRACT.md` §7). */
        credits: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/credits`,
        /** POST `Payments.Create`; krediden ücretlere mahsup, en eski kredi önce (§4). */
        creditsApply: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/credits/apply`,
        /** POST `Payments.Correct`; gövde `{ reason }`, 204 (§5). */
        creditApplicationReverse: (id: string, applicationId: string) => `/api/v1/clients/${encodeURIComponent(id)}/credits/applications/${encodeURIComponent(applicationId)}/reverse`,
        /** POST `Payments.Correct`; gövde `{ reason, method }`, kalanın tamamı iade (§6). */
        creditRefund: (id: string, creditId: string) => `/api/v1/clients/${encodeURIComponent(id)}/credits/${encodeURIComponent(creditId)}/refund`,
        /** GET `Clients.Read`; `?kind=PortalInvite|AppointmentReminder|VaccinationReminder|BalanceSummary&targetId=` wa.me bağlantısı (`PORTAL_API_CONTRACT.md` §13.2). */
        whatsappLink: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/whatsapp-link`,
        /** GET `Charges.Read`; eski programdan aktarılan salt okunur hareketler + `totals` (`IMPORT_API_CONTRACT.md` §12.8); bakiyeyi etkilemez. */
        importedAccountEntries: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/imported-account-entries`,
        /** GET `Charges.Read` + `Payments.Read`; `?from&to` hesap ekstresi, yürüyen bakiye (`CLIENT_STATEMENT_API_CONTRACT.md` §3). */
        statement: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/statement`,
        /** GET; aynı ekstre PDF (§4). */
        statementPdf: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/statement/pdf`,
        /** POST; gövde `{ from?, to? }`, PDF ekli e-posta müşterinin kayıtlı adresine (§5). */
        statementSendEmail: (id: string) => `/api/v1/clients/${encodeURIComponent(id)}/statement/send-email`
    },
    pets: {
        /** Query: `Page`, `PageSize`, `Search`, `Sort`, `Order`, `SpeciesId`, `ClientId`, `Status` (+ opsiyonel legacy `Species` — @see docs/BACKEND-INTEGRATION.md). */
        list: () => `/api/v1/pets`,
        /** GET; DELETE `Pets.Delete` yumuşak siler (`CLIENT_PET_DELETION_API_CONTRACT.md` §3). */
        byId: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}`,
        /** POST `Pets.Delete`; 204, müşterisi silinmişse 409 `Pets.ClientDeleted` (§3). */
        restore: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/restore`,
        /** GET `Pets.Delete`; `page`, `pageSize`, `search` (yalnız hasta alanları); en son silinen önce (§3). */
        deleted: () => `/api/v1/pets/deleted`,
        /** PUT: aktif/vefat (`rowVersion` zorunlu; `PET_STATUS_CLIENT_CONTACT_API_CONTRACT.md` §1). */
        status: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/status`,
        historySummary: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/history-summary`,
        /** Bölüm bazlı durumlu özet kartı (`docs/PET_TIMELINE_API_CONTRACT.md`). */
        summary: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/summary`,
        /** GET `Vaccinations.Read`; uygulanan ve vadeli aşılar + imza (`PRINTOUTS_API_CONTRACT.md` §2.2). */
        vaccinationCard: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/vaccination-card`,
        /** Hasta kartı "Yapılacaklar" (`docs/PET_OPEN_ITEMS_API_CONTRACT.md`); bölüm bazlı durumlu. */
        openItems: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/open-items`,
        /** Query: `types` (tekrarlı), `fromUtc`, `toUtc`, `clinicId`, `includeVoided`, `limit` (≤50), `cursor` (opak). */
        timeline: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/timeline`,
        /** GET `Examinations.Read`; eski programdan aktarılan salt okunur klinik kayıtlar (`IMPORT_API_CONTRACT.md` §12.8). */
        importedClinicalRecords: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/imported-clinical-records`,
        /** GET `LabResults.Read` (yoksa `null`), POST `LabResults.Create` (varsa aynısı): kalıcı cihaz numarası (`DEVICE_INTEGRATION_API_CONTRACT.md` §6). */
        deviceCode: (id: string) => `/api/v1/pets/${encodeURIComponent(id)}/device-code`
    },
    species: {
        /** Query: opsiyonel `isActive` (`true` → yalnız aktif türler; lookup). Parametre yok → tümü. */
        list: () => `/api/v1/species`,
        byId: (id: string) => `/api/v1/species/${encodeURIComponent(id)}`
    },
    breeds: {
        /** Query: isteğe bağlı `isActive` (`true` → aktif ırklar), `speciesId`, `search`. */
        list: () => `/api/v1/breeds`,
        byId: (id: string) => `/api/v1/breeds/${encodeURIComponent(id)}`
    },
    /** Ref-data — PetColors; path Swagger ile teyit edilmeli. */
    petColors: {
        list: () => `/api/v1/pet-colors`
    },
    appointments: {
        /** Query: `Page`, `PageSize`, `Search`, `Status`, `dateFromUtc`, `dateToUtc` (iki uç dahil), `Sort`, `Order` (+ `clinicId`, `PetId`, `ClientId`). */
        list: () => `/api/v1/appointments`,
        calendar: () => `/api/v1/appointments/calendar`,
        /** Ay görünümü gün özeti; `calendar` ile aynı parametreler (BE sözleşmesi §7). */
        calendarSummary: () => `/api/v1/appointments/calendar/summary`,
        /** Ay görünümü doluluğu: günlük kapasite (BE sözleşmesi §8.4). */
        calendarCapacity: () => `/api/v1/appointments/calendar/capacity`,
        byId: (id: string) => `/api/v1/appointments/${encodeURIComponent(id)}`,
        cancel: (id: string) => `/api/v1/appointments/${encodeURIComponent(id)}/cancel`,
        /** İptali kısa süre içinde geri alır ("Geri al"; APPOINTMENT_CANCEL_UNDO_API_CONTRACT.md). */
        cancelRevert: (id: string) => `/api/v1/appointments/${encodeURIComponent(id)}/cancel/revert`,
        /** POST: iptal edilmiş randevuyu sahibine e-postayla bildirir (süreç denetimi 68). */
        cancellationNotice: (id: string) => `/api/v1/appointments/${encodeURIComponent(id)}/cancellation-notice`,
        complete: (id: string) => `/api/v1/appointments/${encodeURIComponent(id)}/complete`,
        noShow: (id: string) => `/api/v1/appointments/${encodeURIComponent(id)}/no-show`,
        noShowRevert: (id: string) => `/api/v1/appointments/${encodeURIComponent(id)}/no-show/revert`
    },
    reminders: {
        settings: () => `/api/v1/reminders/settings`,
        clinicRules: (clinicId: string) => `/api/v1/reminders/clinics/${encodeURIComponent(clinicId)}/rules`,
        /** Ticari ileti kapısı (ADR-046); PUT { isEnabled, iysDeclarationAccepted }. */
        marketingGate: (clinicId: string) => `/api/v1/reminders/clinics/${encodeURIComponent(clinicId)}/marketing-gate`,
        logs: () => `/api/v1/reminders/logs`,
        /** WhatsApp hatırlatma listesi (Veteriner `docs/WHATSAPP_REMINDERS_API_CONTRACT.md` §2). */
        whatsapp: () => `/api/v1/reminders/whatsapp`,
        /** POST: hazır metinli WhatsApp bağlantısı + "gönderildi" kaydı (§3). */
        whatsappSends: () => `/api/v1/reminders/whatsapp/sends`
    },
    examinations: {
        /** Query: `Page`, `PageSize`, `Search`, `dateFromUtc`, `dateToUtc`, `Sort`, `Order` (+ `clinicId`, `PetId`, `ClientId`, `appointmentId`); `FromDate`/`ToDate` yok. */
        list: () => `/api/v1/examinations`,
        byId: (id: string) => `/api/v1/examinations/${encodeURIComponent(id)}`,
        relatedSummary: (id: string) => `/api/v1/examinations/${encodeURIComponent(id)}/related-summary`,
        /** Muayene ücreti (ADR-056 K4): GET varsayılan (`clinicId`, `appointmentId`, `visitId`), GET/PUT muayenenin ücreti. */
        feeDefault: () => `/api/v1/examinations/fee-default`,
        fee: (id: string) => `/api/v1/examinations/${encodeURIComponent(id)}/fee`,
        finalize: (id: string) => `/api/v1/examinations/${encodeURIComponent(id)}/finalize`,
        addenda: (id: string) => `/api/v1/examinations/${encodeURIComponent(id)}/addenda`,
        /** POST `{ templateId, rowVersion }` (muayenenin sürümü). */
        applyTemplate: (id: string) => `/api/v1/examinations/${encodeURIComponent(id)}/apply-template`,
        /** GET `Examinations.Read`: muayeneye bağlı hasta sahibine açıklamalar (AI-003, yeniden eskiye; `AI_DRAFTS_API_CONTRACT.md` §7.2). */
        ownerExplanations: (id: string) => `/api/v1/examinations/${encodeURIComponent(id)}/owner-explanations`
    },
    vaccinations: {
        /** Query: `Page`, `PageSize`, `Search`, `Status`, `dateFromUtc`, `dateToUtc` (iki uç dahil), `OnlyOverdue`, `Sort` (`dueAtUtc` | `appliedAtUtc`), `Order` (+ `clinicId`, `PetId`, `ClientId`). */
        list: () => `/api/v1/vaccinations`,
        byId: (id: string) => `/api/v1/vaccinations/${encodeURIComponent(id)}`,
        /** Takvim aşı katmanı: `dateFromUtc`, `dateToUtc` (en çok 45 gün), `clinicId` (`APPOINTMENT_CALENDAR_API_CONTRACT.md` §5). */
        calendar: () => `/api/v1/vaccinations/calendar`,
        /** Ay görünümü gün özeti (§7). */
        calendarSummary: () => `/api/v1/vaccinations/calendar/summary`,
        /** GET HBS ATS hazır verisi (`Vaccinations.Read`; `HBS_ASSISTANT_API_CONTRACT.md` §4). */
        hbsData: (id: string) => `/api/v1/vaccinations/${encodeURIComponent(id)}/hbs-data`,
        /** PATCH ATS geri kaydı `{ status, referenceNumber, notRequiredReason }` (`Vaccinations.Update`; §5). */
        hbs: (id: string) => `/api/v1/vaccinations/${encodeURIComponent(id)}/hbs`,
        /** Gerekçeli iptal (ADR-043 AK-3; `VACCINATIONS_API_CONTRACT.md` §3). */
        cancel: (id: string) => `/api/v1/vaccinations/${encodeURIComponent(id)}/cancel`
    },
    /** FAZ 14C — aşı kataloğu; query: `Page`, `PageSize`, `search`, `speciesId`, `includeInactive`. */
    /** Veri içe aktarma (ADR-019); sözleşme: Veteriner `docs/IMPORT_API_CONTRACT.md`. */
    imports: {
        /** GET: `format=xlsx` veya `format=csv&table=customers|pets|vaccinations`. */
        template: () => `/api/v1/imports/template`,
        /** GET: "Hangi programdan geliyorsunuz?" profilleri ve hazır sütun eşlemeleri (TIER-021, §7.15). */
        sourceProfiles: () => `/api/v1/imports/source-profiles`,
        /** GET (liste: `page`, `pageSize`, `status`) ve POST (multipart yükleme). */
        batches: () => `/api/v1/imports/batches`,
        /** GET ayrıntı; DELETE taslağı siler. */
        batchById: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}`,
        mapping: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/mapping`,
        validate: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/validate`,
        preview: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/preview`,
        /** GET: `table`, `status`, `code`, `page`, `pageSize`. */
        rows: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/rows`,
        /** GET: `format=xlsx|csv` hata raporu dosyası. */
        errors: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/errors`,
        /** GET: `format=xlsx|csv` eski programdan gelen gecikmiş aşılar (sözleşme 7.16). */
        overdueVaccinations: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/overdue-vaccinations`,
        /** POST (B4): uygulamayı başlatır; 202 yeni iş, 200 tekrar. */
        commit: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/commit`,
        /** GET (B4): uygulama ilerlemesi (hafif yoklama, no-store). */
        progress: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/progress`,
        /** POST (B4): içe aktarılan aşıların hatırlatmalarını açar (geri alınamaz). */
        releaseReminders: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/release-reminders`,
        /** GET (B5): geri alma önizlemesi (silinebilir/engelli kayıt sayıları, no-store). */
        rollbackPreview: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/rollback-preview`,
        /** POST (B5): geri almayı başlatır; 202 yeni iş, 200 tekrar. */
        rollback: (id: string) => `/api/v1/imports/batches/${encodeURIComponent(id)}/rollback`
    },
    vaccineDefinitions: {
        list: () => `/api/v1/vaccine-definitions`
    },
    /** Otomatik aşı sihirbazı (TIER-005, `VACCINATION_SCHEDULE_API_CONTRACT.md`): takvim satırları, başlangıç şablonu, hayvan planı (GET öneri, POST onay). */
    vaccinationSchedule: {
        items: () => `/api/v1/vaccination-schedule/items`,
        item: (id: string) => `/api/v1/vaccination-schedule/items/${encodeURIComponent(id)}`,
        starterTemplate: () => `/api/v1/vaccination-schedule/starter-template`,
        petPlan: (petId: string) => `/api/v1/vaccination-schedule/pets/${encodeURIComponent(petId)}/plan`
    },
    payments: {
        /** Query: `Page`, `PageSize`, `Search`, `Method`, `paidFromUtc`, `paidToUtc` (iki uç dahil) (+ `ClientId`, `PetId`, `clinicId`). */
        list: () => `/api/v1/payments`,
        byId: (id: string) => `/api/v1/payments/${encodeURIComponent(id)}`,
        /** GET: ödemenin ücretlere tahsisleri (hangi ücrete ne kadar; `Payments.Read`). */
        allocations: (id: string) => `/api/v1/payments/${encodeURIComponent(id)}/allocations`,
        /** POST `{ reason }`; 204 (`Payments.Correct`). */
        void: (id: string) => `/api/v1/payments/${encodeURIComponent(id)}/void`,
        /** POST: fazla ödemenin dağılım önizlemesi (CLIENT_CREDIT_API_CONTRACT.md §3.1; `Payments.Create`). */
        overpaymentPreview: () => `/api/v1/payments/overpayment-preview`
    },
    /** e-belge (e-SMM / e-Arşiv / e-Fatura) — `E_DOCUMENTS_API_CONTRACT.md` §4. */
    eDocuments: {
        /** GET liste (`page`, `pageSize`, `clinicId`, `clientId`, `status`, `documentType`, `fromUtc`, `toUtc`); POST belge kes (`EDocuments.Issue`). */
        list: () => `/api/v1/e-documents`,
        /** POST `{ clinicId, chargeIds | saleId | visitId }`; belge grupları, alıcı, eksik alanlar. */
        preview: () => `/api/v1/e-documents/preview`,
        byId: (id: string) => `/api/v1/e-documents/${encodeURIComponent(id)}`,
        refresh: (id: string) => `/api/v1/e-documents/${encodeURIComponent(id)}/refresh`,
        retry: (id: string) => `/api/v1/e-documents/${encodeURIComponent(id)}/retry`,
        /** POST `{ reason }`. */
        discard: (id: string) => `/api/v1/e-documents/${encodeURIComponent(id)}/discard`,
        /** POST `{ reason }` (`EDocuments.Cancel`). */
        cancel: (id: string) => `/api/v1/e-documents/${encodeURIComponent(id)}/cancel`,
        pdf: (id: string) => `/api/v1/e-documents/${encodeURIComponent(id)}/pdf`,
        /** GET belgesiz ücretler (`clinicId`, `clientId`, `visitId`, `fromUtc`, `toUtc`, sayfalı). */
        undocumentedCharges: () => `/api/v1/e-documents/undocumented-charges`,
        /** POST `{ paymentId }`: ödemenin karşıladığı tamamen ödenmiş ücretlere belge (`EDocuments.Issue`). */
        fromPayment: () => `/api/v1/e-documents/from-payment`,
        /** GET `clinicId`: menü rozeti (`connected`, `undocumentedPaidCount`, `failedCount`). */
        reminders: () => `/api/v1/e-documents/reminders`
    },
    sales: {
        /** GET: `page`, `pageSize`, `clientId`, `productId`, `fromUtc`, `toUtc`, `includeVoided`, `clinicId` (`Sales.Read`); POST: satış oluştur (`Sales.Create`). */
        list: () => `/api/v1/sales`,
        byId: (id: string) => `/api/v1/sales/${encodeURIComponent(id)}`,
        /** POST `{ reason, stockOutcome }`; 200 `SaleDto` (`Sales.Correct`). */
        void: (id: string) => `/api/v1/sales/${encodeURIComponent(id)}/void`,
        /** POST (`Sales.Create`); Peşin müşteriyi getirir, yoksa oluşturur. */
        walkInClient: () => `/api/v1/sales/walk-in-client`
    },
    reports: {
        /** Faz 6C.1 — Payments reporting contract (`from`, `to`, `clinicId`, `method`, `clientId`, `petId`, `search`, `page`, `pageSize`). */
        payments: () => `/api/v1/reports/payments`,
        paymentsExport: () => `/api/v1/reports/payments/export`,
        paymentsExportXlsx: () => `/api/v1/reports/payments/export-xlsx`,
        paymentsExportPdf: () => `/api/v1/reports/payments/export-pdf`,
        /** Faz 6C.2 — Appointments reporting (`from`, `to`, `clinicId`, `status`, `clientId`, `petId`, `search`, `page`, `pageSize`). */
        appointments: () => `/api/v1/reports/appointments`,
        appointmentsExport: () => `/api/v1/reports/appointments/export`,
        appointmentsExportXlsx: () => `/api/v1/reports/appointments/export-xlsx`,
        appointmentsExportPdf: () => `/api/v1/reports/appointments/export-pdf`,
        /** Faz 6C.3 — Examinations reporting (`from`, `to`, `clinicId`, `search`, `clientId`, `petId`, `appointmentId`, `page`, `pageSize`). */
        examinations: () => `/api/v1/reports/examinations`,
        examinationsExport: () => `/api/v1/reports/examinations/export`,
        examinationsExportXlsx: () => `/api/v1/reports/examinations/export-xlsx`,
        examinationsExportPdf: () => `/api/v1/reports/examinations/export-pdf`,
        /** Faz 6C.4 — Vaccinations reporting (`from`, `to`, `clinicId`, `status`, `search`, `clientId`, `petId`, `page`, `pageSize`). */
        vaccinations: () => `/api/v1/reports/vaccinations`,
        vaccinationsExport: () => `/api/v1/reports/vaccinations/export`,
        vaccinationsExportXlsx: () => `/api/v1/reports/vaccinations/export-xlsx`,
        vaccinationsExportPdf: () => `/api/v1/reports/vaccinations/export-pdf`,
        /** Borç raporu — şu anki kalan (`clinicId`, `minAmount`, `search`, `page`, `pageSize`); izin `Charges.Read`. */
        outstandingBalances: () => `/api/v1/reports/outstanding-balances`,
        outstandingBalancesExport: () => `/api/v1/reports/outstanding-balances/export`,
        outstandingBalancesExportXlsx: () => `/api/v1/reports/outstanding-balances/export-xlsx`,
        outstandingBalancesExportPdf: () => `/api/v1/reports/outstanding-balances/export-pdf`,
        /** Vadesi geçen borçlar (M7): `minDaysOverdue`, `search`, `clinicId`, sayfa. */
        overdueCharges: () => `/api/v1/reports/overdue-charges`,
        overdueChargesExport: () => `/api/v1/reports/overdue-charges/export`,
        overdueChargesExportXlsx: () => `/api/v1/reports/overdue-charges/export-xlsx`,
        overdueChargesExportPdf: () => `/api/v1/reports/overdue-charges/export-pdf`,
        /** Tedarikçi borçları (M5): `onlyOverdue`, `search`, `clinicId`, sayfa. */
        supplierPayables: () => `/api/v1/reports/supplier-payables`,
        supplierPayablesExport: () => `/api/v1/reports/supplier-payables/export`,
        supplierPayablesExportXlsx: () => `/api/v1/reports/supplier-payables/export-xlsx`,
        supplierPayablesExportPdf: () => `/api/v1/reports/supplier-payables/export-pdf`,
        /** Kayıt defterleri (`examinations` | `prescriptions`…): liste, `/export` (CSV), `/export-xlsx`, `/export-pdf`; `from`, `to` (yyyy-MM-dd), `clinicId`, `page`, `pageSize`. */
        register: (book: string) => `/api/v1/reports/registers/${book}`,
        /** Gün sonu (D6): günlük işlem dökümü (`Payments.Read` + `Charges.Read`), liste, `/export`, `/export-xlsx`; `from`, `to` (yyyy-MM-dd), `clinicId`, `kind`, `paymentMethod`, `performedByUserId`, `page`, `pageSize`. */
        dailyTransactions: () => `/api/v1/reports/daily-transactions`,
        /** Tahsilat/kasa özeti (`Payments.Read`); `from`, `to`, `clinicId`. */
        cashSummary: () => `/api/v1/reports/cash-summary`,
        /** Gün sonu açık işler (`Visits.Read`); `from`, `to`, tek klinik zorunlu. */
        endOfDayOpenItems: () => `/api/v1/reports/end-of-day/open-items`,
        /** Rapor Merkezi ana ekran özeti (ADR-052); `period` = today | week | month, aktif klinik; bölüm izinsizse null (`REPORT_HUB_SUMMARY_API_CONTRACT.md`). */
        hubSummary: () => `/api/v1/reports/hub-summary`,
        /** İşletme performansı özeti (REPORT-008). */
        performanceSummary: () => `/api/v1/reports/performance-summary`,
        performanceBreakdowns: () => `/api/v1/reports/performance-breakdowns`,
        /** Gelir-gider raporu (M2, `EXPENSES_API_CONTRACT.md` §5): `from`, `to`, `clinicId`, `compare`; `Expenses.Read`. */
        incomeExpense: () => `/api/v1/reports/income-expense`,
        incomeExpenseExportXlsx: () => `/api/v1/reports/income-expense/export-xlsx`,
        incomeExpenseExportPdf: () => `/api/v1/reports/income-expense/export-pdf`,
        /** Muhasebeci dökümü (M6, `ACCOUNTANT_PACKAGE_API_CONTRACT.md`): tek klinik, `from`, `to`, `clinicId`; Excel; `Expenses.Read`. */
        accountantPackageExportXlsx: () => `/api/v1/reports/accountant-package/export-xlsx`,
        /** Patron ekranı (TIER-007): erişilebilen tüm şubeler; `from`, `to`, `compare`; klinik gönderilmez. */
        clinicsOverview: () => `/api/v1/reports/clinics-overview`,
        /** Rapor favorileri (REPORT-003): GET liste; PUT/DELETE `{reportKey}` idempotent. Kullanıcı + kiracı kapsamı. */
        favorites: () => `/api/v1/reports/favorites`,
        favorite: (reportKey: string) => `/api/v1/reports/favorites/${encodeURIComponent(reportKey)}`,
        /** Kayıtlı filtreler (REPORT-004): GET `?reportKey=`, POST `{ reportKey, name, filters }`, DELETE `{id}`. */
        savedFilters: () => `/api/v1/reports/saved-filters`,
        savedFilter: (id: string) => `/api/v1/reports/saved-filters/${encodeURIComponent(id)}`
    },
    /** GET kayıt değişiklik geçmişi (RECORD-002; yetki türün okuma izni; `RECORD_HISTORY_API_CONTRACT.md`). */
    recordHistory: (resource: string, id: string) => `/api/v1/${resource}/${encodeURIComponent(id)}/history`,
    treatments: {
        /** Query: `Page`, `PageSize`, `Search`, `dateFromUtc`, `dateToUtc` (iki uç dahil), `Sort`, `Order` (+ `clinicId`, `PetId`). */
        list: () => `/api/v1/treatments`,
        byId: (id: string) => `/api/v1/treatments/${encodeURIComponent(id)}`,
        /** Gerekçeli iptal (ADR-043 AK-2; `TREATMENTS_API_CONTRACT.md` §2). */
        cancel: (id: string) => `/api/v1/treatments/${encodeURIComponent(id)}/cancel`
    },
    prescriptions: {
        /** Query: `Page`, `PageSize`, `Search`, `dateFromUtc`, `dateToUtc` (iki uç dahil), `Sort`, `Order` (+ `clinicId`, `PetId`). */
        list: () => `/api/v1/prescriptions`,
        byId: (id: string) => `/api/v1/prescriptions/${encodeURIComponent(id)}`,
        /** GET HBS e-Reçete hazır verisi (`Prescriptions.Read`; `HBS_ASSISTANT_API_CONTRACT.md` §4). */
        hbsData: (id: string) => `/api/v1/prescriptions/${encodeURIComponent(id)}/hbs-data`,
        /** PATCH e-Reçete geri kaydı `{ status, referenceNumber, notRequiredReason }` (`Prescriptions.Update`; §5). */
        hbs: (id: string) => `/api/v1/prescriptions/${encodeURIComponent(id)}/hbs`,
        /** POST gerekçeli iptal `{ reason }` (`Prescriptions.Update`; RECORD-008, `PRESCRIPTION_ITEMS_API_CONTRACT.md` §8). */
        cancel: (id: string) => `/api/v1/prescriptions/${encodeURIComponent(id)}/cancel`
    },
    administrations: {
        /** GET (`Administrations.Read`; query: `Page`, `PageSize`, `clinicId`, `petId`, `examinationId`, `treatmentId`, `productId`, `includeVoided`), POST (`Administrations.Create`). */
        list: () => `/api/v1/administrations`,
        byId: (id: string) => `/api/v1/administrations/${encodeURIComponent(id)}`,
        /** POST (`Administrations.Correct`, gerekçe zorunlu); stok ters hareketle geri verilir. */
        void: (id: string) => `/api/v1/administrations/${encodeURIComponent(id)}/void`
    },
    /** Lab test kataloğu (ADR-056 K5, `LAB_TEST_CATALOG_API_CONTRACT.md`). */
    labTestDefinitions: {
        list: () => `/api/v1/lab-test-definitions`,
        byId: (id: string) => `/api/v1/lab-test-definitions/${encodeURIComponent(id)}`,
        template: (id: string) => `/api/v1/lab-test-definitions/${encodeURIComponent(id)}/template`,
        copy: (id: string) => `/api/v1/lab-test-definitions/${encodeURIComponent(id)}/copy`
    },
    labResults: {
        /** Query: `Page`, `PageSize`, `Search`, `Status`, `dateFromUtc`, `dateToUtc` (iki uç dahil, istem zamanı), `Sort`, `Order` (+ `clinicId`, `PetId`). */
        list: () => `/api/v1/lab-results`,
        byId: (id: string) => `/api/v1/lab-results/${encodeURIComponent(id)}`,
        cancel: (id: string) => `/api/v1/lab-results/${encodeURIComponent(id)}/cancel`,
        /** Query: `petId`, `parameter`, `clinicId` (LAB_RESULT_LINES_API_CONTRACT.md §4). */
        parameterHistory: () => `/api/v1/lab-results/parameter-history`,
        /** Dosya uçlarının sahip kökü (`/files`, `/files/{fileId}/content`, `/files/{fileId}/access-url`; IMAGING_API_CONTRACT.md §5). */
        filesOwner: (id: string) => `/api/v1/lab-results/${encodeURIComponent(id)}`,
        /** GET `LabResults.Read`, PUT/DELETE `LabResults.Update`: hasta sahibiyle paylaşım (`PORTAL_API_CONTRACT.md` §15.2). */
        ownerShare: (id: string) => `/api/v1/lab-results/${encodeURIComponent(id)}/owner-share`,
        /** POST `LabResults.Create`: lab istemi numarası; yalnız "İstendi" durumunda, varsa aynısı döner (`DEVICE_INTEGRATION_API_CONTRACT.md` §6). */
        deviceCode: (id: string) => `/api/v1/lab-results/${encodeURIComponent(id)}/device-code`
    },
    imagingRecords: {
        /** Query: `Page`, `PageSize`, `Search`, `clinicId`, `PetId`, `ExaminationId`, `Modality`, `Status`, `dateFromUtc`, `dateToUtc` (iki uç dahil, görüntüleme zamanı), `Sort`, `Order`. */
        list: () => `/api/v1/imaging-records`,
        byId: (id: string) => `/api/v1/imaging-records/${encodeURIComponent(id)}`,
        cancel: (id: string) => `/api/v1/imaging-records/${encodeURIComponent(id)}/cancel`,
        /** Dosya uçlarının sahip kökü (IMAGING_API_CONTRACT.md §5). */
        filesOwner: (id: string) => `/api/v1/imaging-records/${encodeURIComponent(id)}`,
        /** GET `Imaging.Read`, PUT/DELETE `Imaging.Update`: hasta sahibiyle paylaşım (`PORTAL_API_CONTRACT.md` §15.2). */
        ownerShare: (id: string) => `/api/v1/imaging-records/${encodeURIComponent(id)}/owner-share`
    },
    /** Sahip köküne göre dosya uçları (görüntüleme ve lab aynı biçim). */
    storedFiles: {
        list: (ownerPath: string) => `${ownerPath}/files`,
        upload: (ownerPath: string) => `${ownerPath}/files`,
        content: (ownerPath: string, fileId: string) => `${ownerPath}/files/${encodeURIComponent(fileId)}/content`,
        accessUrl: (ownerPath: string, fileId: string) => `${ownerPath}/files/${encodeURIComponent(fileId)}/access-url`
    },
    /** Müşteri kartı görüşme notları (`docs/CLIENT_CONTACT_NOTES_API_CONTRACT.md`). */
    clientContactNotes: {
        list: (clientId: string) => `/api/v1/clients/${encodeURIComponent(clientId)}/contact-notes`,
        create: (clientId: string) => `/api/v1/clients/${encodeURIComponent(clientId)}/contact-notes`,
        update: (clientId: string, noteId: string) => `/api/v1/clients/${encodeURIComponent(clientId)}/contact-notes/${encodeURIComponent(noteId)}`,
        delete: (clientId: string, noteId: string) => `/api/v1/clients/${encodeURIComponent(clientId)}/contact-notes/${encodeURIComponent(noteId)}`,
        followUpDone: (clientId: string, noteId: string) => `/api/v1/clients/${encodeURIComponent(clientId)}/contact-notes/${encodeURIComponent(noteId)}/follow-up-done`
    },
    /** Klinik–hasta sahibi mesajlaşması (`docs/MESSAGING_API_CONTRACT.md`). */
    messaging: {
        summary: () => `/api/v1/messaging/summary`,
        assignees: () => `/api/v1/messaging/assignees`,
        conversations: () => `/api/v1/messaging/conversations`,
        conversation: (id: string) => `/api/v1/messaging/conversations/${encodeURIComponent(id)}`,
        action: (id: string, action: string) => `/api/v1/messaging/conversations/${encodeURIComponent(id)}/${action}`,
        file: (id: string, fileId: string, action: 'content' | 'access-url' | 'save-to-card') => `/api/v1/messaging/conversations/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}/${action}`,
        clientConversations: (clientId: string) => `/api/v1/clients/${encodeURIComponent(clientId)}/conversations`,
        settings: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/messaging-settings`
    },
    /** Hasta/müşteri kartı belgeleri (`docs/CARD_DOCUMENTS_API_CONTRACT.md`). `cardPath` = `pets/{id}` ya da `clients/{id}`. */
    cardDocuments: {
        list: (cardPath: string) => `/api/v1/${cardPath}/documents`,
        upload: (cardPath: string) => `/api/v1/${cardPath}/documents`,
        content: (cardPath: string, documentId: string) => `/api/v1/${cardPath}/documents/${encodeURIComponent(documentId)}/content`,
        accessUrl: (cardPath: string, documentId: string) => `/api/v1/${cardPath}/documents/${encodeURIComponent(documentId)}/access-url`,
        delete: (cardPath: string, documentId: string) => `/api/v1/${cardPath}/documents/${encodeURIComponent(documentId)}`
    },
    hospitalizations: {
        /** Query: `Page`, `PageSize`, `Search`, `dateFromUtc`, `dateToUtc` (iki uç dahil, yatış zamanı), `Sort`, `Order` (+ `clinicId`, `PetId`, `ActiveOnly`). */
        list: () => `/api/v1/hospitalizations`,
        byId: (id: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}`,
        discharge: (id: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}/discharge`,
        /** Gerekçeli iptal (ADR-043 AK-5; HOSPITALIZATION_MODEL_API_CONTRACT.md §11). */
        cancel: (id: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}/cancel`,
        /** Günlük uygulama çizelgesi (§12): GET `?date=YYYY-MM-DD` (İstanbul günü). */
        medicationChart: (id: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}/medication-chart`,
        medicationOrders: (id: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}/medication-orders`,
        stopMedicationOrder: (id: string, orderId: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}/medication-orders/${encodeURIComponent(orderId)}/stop`,
        medicationDoses: (id: string, orderId: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}/medication-orders/${encodeURIComponent(orderId)}/doses`,
        voidMedicationDose: (id: string, doseId: string) => `/api/v1/hospitalizations/${encodeURIComponent(id)}/medication-doses/${encodeURIComponent(doseId)}/void`
    },
    /** Klinik tanımlı yatış bölümleri ve altındaki oda/kafesler (HOSPITALIZATION_MODEL_API_CONTRACT.md §10.2). */
    /** Randevu nedenleri (ADR-042 K2; Veteriner `docs/ONLINE_APPOINTMENT_API_CONTRACT.md` §2): GET randevu planlama yetkisi, yazma `Clinics.Update`. */
    /** Klinik ücret kuralı: varsayılan ve randevu nedenine göre muayene ücreti (ADR-056 K4; `Clinics.Update` ile yazılır). */
    clinicChargeSettings: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/charge-settings`,
    appointmentReasons: {
        list: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-reasons`,
        byId: (clinicId: string, reasonId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-reasons/${encodeURIComponent(reasonId)}`,
        activate: (clinicId: string, reasonId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-reasons/${encodeURIComponent(reasonId)}/activate`,
        deactivate: (clinicId: string, reasonId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-reasons/${encodeURIComponent(reasonId)}/deactivate`
    },
    /** Oda ve cihazlar (ADR-053; Veteriner `docs/APPOINTMENT_RESOURCES_API_CONTRACT.md` §1): GET randevu planlama yetkisi, yazma `Clinics.Update`. */
    appointmentResources: {
        list: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-resources`,
        byId: (clinicId: string, resourceId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-resources/${encodeURIComponent(resourceId)}`,
        activate: (clinicId: string, resourceId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-resources/${encodeURIComponent(resourceId)}/activate`,
        deactivate: (clinicId: string, resourceId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-resources/${encodeURIComponent(resourceId)}/deactivate`
    },
    /** Klinik web sitesi yönetimi (Veteriner `docs/CLINIC_SITE_API_CONTRACT.md` §2, ADR-045). */
    clinicSite: {
        root: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site`,
        draft: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/draft`,
        addressAvailability: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/address-availability`,
        address: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/address`,
        publish: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/publish`,
        versions: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/versions`,
        restoreVersion: (clinicId: string, versionNumber: number) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/versions/${versionNumber}/restore`,
        close: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/close`,
        reopen: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/reopen`,
        images: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/images`,
        image: (clinicId: string, imageId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/images/${encodeURIComponent(imageId)}`,
        imageContent: (clinicId: string, imageId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/site/images/${encodeURIComponent(imageId)}/content`
    },
    /** Online randevu ayarları, bağlantı kodu, personel müsaitliği ve talep e-posta şablonları (sözleşme §3, §7). */
    onlineBooking: {
        settings: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/online-booking`,
        regenerateCode: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/online-booking/regenerate-code`,
        /** GET `reasonId`, `from` (yyyy-MM-dd), `days` (1–14). */
        availability: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/online-booking/availability`,
        emailTemplates: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-request-email-templates`,
        /** PUT `{ subject, body }`, DELETE varsayılana döner. */
        emailTemplate: (clinicId: string, kind: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-request-email-templates/${encodeURIComponent(kind)}`,
        emailTemplatePreview: (clinicId: string, kind: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/appointment-request-email-templates/${encodeURIComponent(kind)}/preview`
    },
    /** Veteriner bul kaydı (Veteriner `docs/VET_FINDER_API_CONTRACT.md` §2, ADR-047). */
    vetFinder: {
        listing: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/vet-finder`
    },
    /** Online randevu talep kuyruğu (sözleşme §4); `AppointmentRequests.Manage`. */
    appointmentRequests: {
        list: () => `/api/v1/appointment-requests`,
        /** GET `from`, `to` (yyyy-MM-dd), `clinicId`; kaynağa göre özet (sözleşme §14, TIER-016). */
        channelSummary: () => `/api/v1/appointment-requests/channel-summary`,
        byId: (id: string) => `/api/v1/appointment-requests/${encodeURIComponent(id)}`,
        approve: (id: string) => `/api/v1/appointment-requests/${encodeURIComponent(id)}/approve`,
        reject: (id: string) => `/api/v1/appointment-requests/${encodeURIComponent(id)}/reject`,
        /** GET `kind`, `scheduledAtUtc`, `rejectionReason`. */
        emailPreview: (id: string) => `/api/v1/appointment-requests/${encodeURIComponent(id)}/email-preview`
    },
    /** Oturumdaki kullanıcının bildirim merkezi (sözleşme §8). */
    notifications: {
        list: () => `/api/v1/notifications`,
        unreadCount: () => `/api/v1/notifications/unread-count`,
        read: (id: string) => `/api/v1/notifications/${encodeURIComponent(id)}/read`,
        readAll: () => `/api/v1/notifications/read-all`
    },
    /** Klinik portal gelen kutusu, `OwnerPortal.Manage` (`PORTAL_API_CONTRACT.md` §11.2). */
    portalInbox: {
        dataRequests: () => `/api/v1/portal-inbox/data-requests`,
        summary: () => `/api/v1/portal-inbox/summary`,
        dataRequestStatus: (id: string) => `/api/v1/portal-inbox/data-requests/${encodeURIComponent(id)}/status`,
        /** GET `Clinics.Read`; bildirim türü × kanal matrisi (§13). */
        notificationRules: () => `/api/v1/portal-notification-rules`
    },
    hospitalizationWards: {
        /** GET: aktif/pasif tüm bölümler odalarıyla (`Clinics_HospitalizationWardsRead`); POST `{ name, sortOrder }` (`Clinics.Update`). */
        list: (clinicId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards`,
        /** PUT `{ name, sortOrder }`; aktif/pasif bu uçla değişmez. */
        byId: (clinicId: string, wardId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards/${encodeURIComponent(wardId)}`,
        activate: (clinicId: string, wardId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards/${encodeURIComponent(wardId)}/activate`,
        deactivate: (clinicId: string, wardId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards/${encodeURIComponent(wardId)}/deactivate`,
        /** POST `{ name, sortOrder }`: bölüme oda ekler. */
        rooms: (clinicId: string, wardId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards/${encodeURIComponent(wardId)}/rooms`,
        roomById: (clinicId: string, wardId: string, roomId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards/${encodeURIComponent(wardId)}/rooms/${encodeURIComponent(roomId)}`,
        roomActivate: (clinicId: string, wardId: string, roomId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards/${encodeURIComponent(wardId)}/rooms/${encodeURIComponent(roomId)}/activate`,
        roomDeactivate: (clinicId: string, wardId: string, roomId: string) => `/api/v1/clinics/${encodeURIComponent(clinicId)}/hospitalization-wards/${encodeURIComponent(wardId)}/rooms/${encodeURIComponent(roomId)}/deactivate`
    },
    careInstructions: {
        /** GET (Query: `Page`, `PageSize`, `clinicId`, `petId`, `hospitalizationId`, `examinationId`, `visitId`; en yeni üstte) ve POST. */
        list: () => `/api/v1/care-instructions`,
        /** GET; PUT = metin düzeltme (`rowVersion` zorunlu). */
        byId: (id: string) => `/api/v1/care-instructions/${encodeURIComponent(id)}`,
        /** POST; hasta sahibinin kayıtlı e-postasına gönderir (`HOSPITALIZATION_MODEL_API_CONTRACT.md` §13). */
        sendEmail: (id: string) => `/api/v1/care-instructions/${encodeURIComponent(id)}/send-email`
    },
    vitalMeasurements: {
        /** GET (Query: `petId` zorunlu, `clinicId`, `hospitalizationId`, `examinationId`, `dateFromUtc`, `dateToUtc`, `includeCancelled`, `page`, `pageSize`; en yeni üstte) ve POST. */
        list: () => `/api/v1/vital-measurements`,
        /** GET eğilim (Query: `petId` zorunlu, `clinicId`, `hospitalizationId`, `fromUtc`, `toUtc`, `limit`); vital ölçümleri ile muayene vitalleri birleşik, artan zaman. */
        series: () => `/api/v1/vital-measurements/series`,
        /** GET; PUT = değer/zaman/not düzeltme (`rowVersion` zorunlu). */
        byId: (id: string) => `/api/v1/vital-measurements/${encodeURIComponent(id)}`,
        /** POST `{ reason, rowVersion }`: gerekçeli iptal. */
        cancel: (id: string) => `/api/v1/vital-measurements/${encodeURIComponent(id)}/cancel`
    },
    clinicalTerms: {
        /** GET (Query: `kind`, `search`, `includeInactive`, `page`, `pageSize`) ve POST `{ kind, name }`. */
        list: () => `/api/v1/clinical-terms`,
        /** PUT = ad düzeltme (`rowVersion` zorunlu). */
        byId: (id: string) => `/api/v1/clinical-terms/${encodeURIComponent(id)}`,
        activate: (id: string) => `/api/v1/clinical-terms/${encodeURIComponent(id)}/activate`,
        deactivate: (id: string) => `/api/v1/clinical-terms/${encodeURIComponent(id)}/deactivate`
    },
    clinicalSnippets: {
        /** GET (Query: `search`, `includeInactive`, `page`, `pageSize` ≤ 200) ve POST `{ shortcut, title, body }`. */
        list: () => `/api/v1/clinical-snippets`,
        /** GET; PUT = tam güncelleme (`rowVersion` zorunlu). */
        byId: (id: string) => `/api/v1/clinical-snippets/${encodeURIComponent(id)}`,
        activate: (id: string) => `/api/v1/clinical-snippets/${encodeURIComponent(id)}/activate`,
        deactivate: (id: string) => `/api/v1/clinical-snippets/${encodeURIComponent(id)}/deactivate`
    },
    /** Yapay zekâ (Veteriner `docs/AI_HISTORY_SUMMARY_API_CONTRACT.md`, `docs/AI_DRAFTS_API_CONTRACT.md`); hepsi `Ai.Use` ister. */
    ai: {
        /** GET: giriş düğmesini göster / soluklaştır (`isAvailable`, `unavailableCode`, `clinicMonthUsedPercent`). */
        status: () => `/api/v1/ai/status`,
        /** POST, gövde yok (`Pets.Read` de gerekir): kaydedilmeyen taslak özet. */
        petHistorySummary: (petId: string) => `/api/v1/pets/${encodeURIComponent(petId)}/ai/history-summary`,
        /** GET `?targetType=&targetId=`: kaydın karar bekleyen taslakları (en çok 20). */
        drafts: () => `/api/v1/ai/drafts`,
        draftById: (id: string) => `/api/v1/ai/drafts/${encodeURIComponent(id)}`,
        /** POST `{ editedContent? }`: hedef kayda özelliğin uygulayıcısıyla yazar. */
        draftAccept: (id: string) => `/api/v1/ai/drafts/${encodeURIComponent(id)}/accept`,
        /** POST, gövde yok: hiçbir kayda yazılmaz. */
        draftDiscard: (id: string) => `/api/v1/ai/drafts/${encodeURIComponent(id)}/discard`,
        /** AI-001 POST `{ text }` (zorunlu, ≤8000; `Examinations.Update`): serbest notu muayene alanlarına ayıran taslak (`AI_DRAFTS_API_CONTRACT.md` §7.1). */
        examNoteDraft: (examinationId: string) => `/api/v1/examinations/${encodeURIComponent(examinationId)}/ai/note-draft`,
        /** AI-003 POST `{ text? }` (≤2000; `Examinations.Read` + `Examinations.Update`): hasta sahibine sade açıklama taslağı (§7.2). */
        ownerExplanationDraft: (examinationId: string) => `/api/v1/examinations/${encodeURIComponent(examinationId)}/ai/owner-explanation-draft`,
        /** AI-004 POST `{ text? }` (`Examinations.Read` + `CareInstructions.Create`): muayeneden bakım talimatı taslağı (§7.3). */
        examinationCareInstructionDraft: (examinationId: string) => `/api/v1/examinations/${encodeURIComponent(examinationId)}/ai/care-instruction-draft`,
        /** AI-004 POST `{ text? }` (`Hospitalizations.Read` + `CareInstructions.Create`; iptal yatış 409): yatıştan bakım talimatı taslağı (§7.3). */
        hospitalizationCareInstructionDraft: (hospitalizationId: string) => `/api/v1/hospitalizations/${encodeURIComponent(hospitalizationId)}/ai/care-instruction-draft`,
        /** AI-006 POST `{ query }` (≤500; `Pets.Read`): cümleyi yapılandırılmış filtreye çevirir, arama yapmaz; kota harcar (`AI_PATIENT_SEARCH_API_CONTRACT.md` §3). */
        petSearchInterpret: () => `/api/v1/ai/pet-search/interpret`,
        /** AI-006 POST `{ filter, page, pageSize }` (`Pets.Read`): filtreyle arar; AI çağırmaz, kota harcamaz (§4). */
        petSearchResults: () => `/api/v1/ai/pet-search/results`
    },
    examinationTemplates: {
        /** GET (Query: `search`, `includeInactive`, `page`, `pageSize`) ve POST. */
        list: () => `/api/v1/examination-templates`,
        /** GET; PUT = tam güncelleme (`lines` ve `rowVersion` zorunlu). */
        byId: (id: string) => `/api/v1/examination-templates/${encodeURIComponent(id)}`,
        activate: (id: string) => `/api/v1/examination-templates/${encodeURIComponent(id)}/activate`,
        deactivate: (id: string) => `/api/v1/examination-templates/${encodeURIComponent(id)}/deactivate`
    },
    productCategories: {
        list: () => `/api/v1/product-categories`,
        byId: (id: string) => `/api/v1/product-categories/${encodeURIComponent(id)}`,
        create: () => `/api/v1/product-categories`,
        update: (id: string) => `/api/v1/product-categories/${encodeURIComponent(id)}`,
        activate: (id: string) => `/api/v1/product-categories/${encodeURIComponent(id)}/activate`,
        deactivate: (id: string) => `/api/v1/product-categories/${encodeURIComponent(id)}/deactivate`
    },
    products: {
        /** Query: `Page`, `PageSize`, `Search` (+ `ProductCategoryId`, `IsActive` — backend ile uyumlu). */
        list: () => `/api/v1/products`,
        byId: (id: string) => `/api/v1/products/${encodeURIComponent(id)}`,
        create: () => `/api/v1/products`,
        /** POST — ürün kartı + eldeki adet (açılış stoğu) tek işlemde; 201 yeni, 200 aynı `requestId` tekrarı (`PRODUCT_WITH_STOCK_API_CONTRACT.md`). */
        createWithStock: () => `/api/v1/products/with-stock`,
        update: (id: string) => `/api/v1/products/${encodeURIComponent(id)}`,
        activate: (id: string) => `/api/v1/products/${encodeURIComponent(id)}/activate`,
        deactivate: (id: string) => `/api/v1/products/${encodeURIComponent(id)}/deactivate`,
        stocks: (id: string) => `/api/v1/products/${encodeURIComponent(id)}/stocks`,
        stockMovements: (id: string) => `/api/v1/products/${encodeURIComponent(id)}/stock-movements`,
        /** GET `?clinicId=` — parti bakiyesi (FEFO sıralı) + partisiz bakiye (`StockMovements.Read`). */
        stockBatches: (id: string) => `/api/v1/products/${encodeURIComponent(id)}/stock-batches`,
        /** PUT `{ licensedProductId }` — ilaç rehberi bağı; `null` kaldırır (LICENSED_DRUG_GUIDE_API_CONTRACT.md §4). */
        licensedProduct: (id: string) => `/api/v1/products/${encodeURIComponent(id)}/licensed-product`,
        /** POST — toplu fiyat önizlemesi, yazmaz (PRODUCT_BULK_PRICE_API_CONTRACT.md §3). */
        bulkPricePreview: () => `/api/v1/products/bulk-price/preview`,
        /** POST — seçili ürünlerin satış fiyatını tek işlemde günceller (§4). */
        bulkPriceApply: () => `/api/v1/products/bulk-price/apply`
    },
    /** İlaç rehberi (REF-001; LICENSED_DRUG_GUIDE_API_CONTRACT.md). */
    drugGuide: {
        summary: () => `/api/v1/drug-guide/summary`,
        /** Query: `Page`, `PageSize`, `Search`, `field` (All|Product|Ingredient|Holder), `activeIngredientId`. */
        products: () => `/api/v1/drug-guide/products`,
        productById: (id: string) => `/api/v1/drug-guide/products/${encodeURIComponent(id)}`,
        /** Query: `search`, `limit`. */
        ingredients: () => `/api/v1/drug-guide/active-ingredients`,
        /** Query: `clinicId`; `Products.Read`. */
        ingredientStockProducts: (id: string) => `/api/v1/drug-guide/active-ingredients/${encodeURIComponent(id)}/stock-products`,
        /** Query: `productIds` (tekrarlı), `petId`. */
        productInfo: () => `/api/v1/drug-guide/product-info`
    },
    productStocks: {
        list: () => `/api/v1/product-stocks`,
        updateMinimumStockLevel: (id: string) => `/api/v1/product-stocks/${encodeURIComponent(id)}/minimum-stock-level`
    },
    stockMovements: {
        list: () => `/api/v1/stock-movements`,
        create: () => `/api/v1/stock-movements`
    },
    /** Stok sayım oturumu (ADR-056 K7, `STOCK_COUNT_API_CONTRACT.md`). */
    stockCounts: {
        list: () => `/api/v1/stock-counts`,
        byId: (id: string) => `/api/v1/stock-counts/${encodeURIComponent(id)}`,
        lines: (id: string) => `/api/v1/stock-counts/${encodeURIComponent(id)}/lines`,
        foundBatches: (id: string) => `/api/v1/stock-counts/${encodeURIComponent(id)}/found-batches`,
        foundBatch: (id: string, lineId: string) => `/api/v1/stock-counts/${encodeURIComponent(id)}/found-batches/${encodeURIComponent(lineId)}`,
        complete: (id: string) => `/api/v1/stock-counts/${encodeURIComponent(id)}/complete`,
        cancel: (id: string) => `/api/v1/stock-counts/${encodeURIComponent(id)}/cancel`
    },
    goodsReceipts: {
        /** POST — çok satırlı mal kabul, hepsi ya da hiçbiri; 201 yeni, 200 aynı `requestId` tekrarı (`GOODS_RECEIPT_API_CONTRACT.md`). */
        create: () => `/api/v1/goods-receipts`
    },
    tenants: {
        /** PUT: kiracı paneli — kurum adı vb. (Faz 5B); gövde backend sözleşmesine uyar. */
        settings: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/settings`,
        subscriptionSummary: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-summary`,
        subscriptionCheckout: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-checkout`,
        subscriptionCheckoutById: (tenantId: string, checkoutSessionId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-checkout/${encodeURIComponent(checkoutSessionId)}`,
        finalizeSubscriptionCheckout: (tenantId: string, checkoutSessionId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-checkout/${encodeURIComponent(checkoutSessionId)}/finalize`,
        cancelSubscriptionCheckout: (tenantId: string, checkoutSessionId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-checkout/${encodeURIComponent(checkoutSessionId)}/cancel`,
        scheduleSubscriptionDowngrade: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-plan-change/downgrade`,
        pendingSubscriptionPlanChange: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-plan-change/pending`,
        /** Query: `Page`, `PageSize`, `Search` — kiracı kullanıcı üyeleri (salt liste). */
        members: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/members`,
        /** GET: tek kiracı üyesi detayı (rol/claim ve klinik üyelikleri backend gönderirse). */
        memberById: (tenantId: string, memberId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(memberId)}`,
        /** DELETE: kiracı üyeliğini kaldırır (`/members/{memberId}`). */
        memberRemove: (tenantId: string, memberId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(memberId)}`,
        /** POST: gövde genelde `{}`; `operationClaimId` yol parametresinde — üyeye whitelist rol atanır. */
        memberAssignClaim: (tenantId: string, memberId: string, operationClaimId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(memberId)}/roles/${encodeURIComponent(operationClaimId)}`,
        /** DELETE: üyeden ilgili `operationClaimId` rolünü kaldırır. */
        memberRemoveClaim: (tenantId: string, memberId: string, operationClaimId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(memberId)}/roles/${encodeURIComponent(operationClaimId)}`,
        /** POST: üyeye klinik üyeliği ekler; gövde `{}`, `clinicId` yol parametresinde. */
        memberAssignClinic: (tenantId: string, memberId: string, clinicId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(memberId)}/clinics/${encodeURIComponent(clinicId)}`,
        /** DELETE: üyeden klinik üyeliğini kaldırır. */
        memberRemoveClinic: (tenantId: string, memberId: string, clinicId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(memberId)}/clinics/${encodeURIComponent(clinicId)}`,
        /** GET: Query `Page`, `PageSize`, `Search` (davet listesi). POST: davet oluşturur. */
        invites: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/invites`,
        /** GET: tek davet detayı. */
        inviteById: (tenantId: string, inviteId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/invites/${encodeURIComponent(inviteId)}`,
        /** POST: gövde genelde boş; bekleyen daveti iptal eder. */
        inviteCancel: (tenantId: string, inviteId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/invites/${encodeURIComponent(inviteId)}/cancel`,
        /** POST: davet e-postasını yeniden gönderir. */
        inviteResend: (tenantId: string, inviteId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/invites/${encodeURIComponent(inviteId)}/resend`,
        /** Davet formu: atanabilir operation claim listesi (`operationClaimId`, `operationClaimName`). */
        assignableOperationClaims: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/assignable-operation-claims`,
        /** GET: rol → atanabilir permission matrisi (salt okunur; panel bilgilendirme). */
        assignableRolePermissionMatrix: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/assignable-role-permission-matrix`,
        /** GET: panel salt okunur / yazma kilit durumu (abonelik özetinden bağımsız). */
        accessState: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/access-state`,
        /** GET (`Subscriptions.Read`) ve POST `{ code }` (`Subscriptions.Manage`): satış ortağı kodu (`SALES_PARTNER_DISCOUNT_API_CONTRACT.md` §4). */
        subscriptionDiscount: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/subscription-discount`,
        /** POST gövdesiz (`Subscriptions.Manage`): boş deneme kiracısına Örnek Veteriner Kliniğini yükler (`EXAMPLE_CLINIC_API_CONTRACT.md` §4). */
        exampleClinic: (tenantId: string) => `/api/v1/tenants/${encodeURIComponent(tenantId)}/example-clinic`
    },
    /** Platform yöneticisi: satış ortakları ve indirim kodları (`SALES_PARTNER_DISCOUNT_API_CONTRACT.md` §5). */
    salesPartners: {
        list: () => `/api/v1/admin/sales-partners`,
        byId: (id: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}`,
        codes: (id: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}/codes`,
        codeById: (id: string, codeId: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}/codes/${encodeURIComponent(codeId)}`,
        codeDeactivate: (id: string, codeId: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}/codes/${encodeURIComponent(codeId)}/deactivate`,
        codeActivate: (id: string, codeId: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}/codes/${encodeURIComponent(codeId)}/activate`,
        redemptions: (id: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}/redemptions`,
        markPaid: (id: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}/commissions/mark-paid`,
        cancelCollection: (id: string, collectionId: string) => `/api/v1/admin/sales-partners/${encodeURIComponent(id)}/collections/${encodeURIComponent(collectionId)}/cancel`,
        /** GET CSV; Query `partnerId` (yoksa tüm ortaklar). */
        exportCsv: () => `/api/v1/admin/sales-partners/export.csv`
    },
    /** Platform yöneticisi: klinik hesabı kapatma ve kalıcı silme talebi (ADR-058; Veteriner `docs/TENANT_CLOSURE_AND_DELETION_API_CONTRACT.md`). */
    adminTenants: {
        /** GET `?status=Open|Closed|All&state=&excludeInternal=&search=&page=&pageSize=` (§9.2); yanıtta açık/kapalı sayıları. */
        list: () => `/api/v1/admin/tenants`,
        /** GET: listedeki filtreyle CSV (§9.5). */
        exportCsv: () => `/api/v1/admin/tenants/export.csv`,
        /** GET: tam VKN/TCKN (§9.4); her okuma denetim kaydına yazılır. */
        taxIdentity: (tenantId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/tax-identity`,
        /** PUT `{ isInternal }`: iç hesap (tanıtım/test) işareti (§9.6). */
        internal: (tenantId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/internal`,
        /** GET: tamamlanmış silmeler (silme izi). */
        deleted: () => `/api/v1/admin/tenants/deleted`,
        byId: (tenantId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}`,
        close: (tenantId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/close`,
        reopen: (tenantId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/reopen`,
        deletionRequests: (tenantId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/deletion-requests`,
        approveDeletion: (tenantId: string, requestId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/deletion-requests/${encodeURIComponent(requestId)}/approve`,
        cancelDeletion: (tenantId: string, requestId: string) => `/api/v1/admin/tenants/${encodeURIComponent(tenantId)}/deletion-requests/${encodeURIComponent(requestId)}/cancel`
    },
    /** Platform yöneticisi: deneme aktivasyon özeti (`TRIAL_ACTIVATION_METRICS_API_CONTRACT.md` §3); Query `fromUtc`/`toUtc`. */
    trialMetrics: {
        summary: () => `/api/v1/admin/trial-metrics`
    },
    /** Platform yöneticisi: yapay zekâ kredi, fon ve maliyet (AI-007/008; Veteriner `docs/AI_HISTORY_SUMMARY_API_CONTRACT.md` §3). */
    aiAdmin: {
        /** GET `?month=yyyy-MM` (yoksa bu ay): sistem toplamı, bütçe, klinik/özellik/model kırılımı. */
        usage: () => `/api/v1/admin/ai/usage`,
        /** GET `?search=` (en az 2 karakter; yoksa AI ayarı olan klinikler). */
        clinics: () => `/api/v1/admin/ai/clinics`,
        /** PUT `{ isEnabled }`. */
        clinic: (clinicId: string) => `/api/v1/admin/ai/clinics/${encodeURIComponent(clinicId)}`,
        /** GET hareketler (en çok 100), POST `{ credits, note? }` (1–100.000). */
        fundGrants: (clinicId: string) => `/api/v1/admin/ai/clinics/${encodeURIComponent(clinicId)}/fund-grants`
    },
    /** Platform yöneticisi: aynı ödeme denemesinde gelen ikinci ödemeler ve iadeleri; en yeni tespit önce, en fazla 200 satır. */
    /** Destek: klinik sitelerinin adresleri ve ek adres değiştirme hakkı (Veteriner `docs/CLINIC_SITE_API_CONTRACT.md` §4, §4.1). Yalnız platform yöneticisi. */
    clinicAddressGrants: {
        /** GET `?search=&state=All|Exhausted|Published|Draft&page=&pageSize=`. */
        list: () => `/api/v1/admin/clinic-sites`,
        grant: (slug: string) => `/api/v1/admin/clinic-sites/${encodeURIComponent(slug)}/address-change-grants`
    },
    /** Size özel geliştirme talepleri, platform tarafı (TIER-010, Veteriner `docs/CUSTOM_DEVELOPMENT_REQUESTS_API_CONTRACT.md` §4). Yalnız platform yöneticisi. */
    customDevelopmentRequestsAdmin: {
        /** GET (query: `status`, `openOnly`, `targetKind`, `page`, `pageSize` en çok 200). */
        list: () => `/api/v1/admin/custom-development-requests`,
        /** POST `{ status, decisionReason, responseNote }`. */
        changeStatus: (id: string) => `/api/v1/admin/custom-development-requests/${encodeURIComponent(id)}/status`
    },
    duplicatePayments: {
        list: () => `/api/v1/admin/billing/duplicate-payments`,
        /** POST `{}` → 204; yalnız `ManualRequired` satırda anlamlı, `Pending` için 409. */
        markRefunded: (checkoutSessionId: string) => `/api/v1/admin/billing/duplicate-payments/${encodeURIComponent(checkoutSessionId)}/mark-refunded`
    },
    public: {
        ownerSignup: () => `/api/v1/public/owner-signup`,
        /** Anonim: vergi numarası zorunluluğu ve Turnstile site anahtarı (`TRIAL_SIGNUP_ABUSE_API_CONTRACT.md` §1). */
        ownerSignupSettings: () => `/api/v1/public/owner-signup/settings`,
        /** Anonim, Turnstile + hız sınırlı: deneme kaydı e-posta kodu gönder (§2). */
        signupEmailCode: () => `/api/v1/public/owner-signup/email-code`,
        /** Anonim, hız sınırlı: kodu doğrula, kayıt jetonu al (§2). */
        signupEmailVerify: () => `/api/v1/public/owner-signup/email-code/verify`,
        /** Anonim, hız sınırlı: satış ortağı kodu doğrulama; geçersizde tek tip yanıt. */
        validateDiscountCode: () => `/api/v1/public/discount-codes/validate`,
        /** Anonim: hukuki belgelerin güncel sürümleri (`LEGAL_ACCEPTANCE_API_CONTRACT.md` §3). */
        legalDocuments: () => `/api/v1/public/legal-documents`,
        /** Anonim, hız sınırlı (IP başına 10 dakikada 3): canlı demo talebi, 204 (`TRIAL_DEMO_REQUEST_API_CONTRACT.md`). */
        demoRequests: () => `/api/v1/public/demo-requests`,
        /** Anonim: paket kataloğu, kullanıcı sınırı ve liste fiyatı (kuruş, KDV hariç; `SUBSCRIPTION_PLAN_CATALOG_API_CONTRACT.md`). */
        subscriptionPlans: () => `/api/v1/public/subscription-plans`,
        inviteByToken: (token: string) => `/api/v1/public/invites/${encodeURIComponent(token)}`,
        inviteAccept: (token: string) => `/api/v1/public/invites/${encodeURIComponent(token)}/accept`,
        inviteSignupAndAccept: (token: string) => `/api/v1/public/invites/${encodeURIComponent(token)}/signup-and-accept`
    }
} as const;
