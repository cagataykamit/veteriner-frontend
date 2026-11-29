import type { AdministrationRouteApi } from '@/app/entities/administration/utils/administration-route.utils';

/** İptalde stok sonucu: iade (stok artar) veya zarar/imha (stok artmaz). */
export type AdministrationStockOutcome = 'StockReturned' | 'WrittenOff';

export interface AdministrationVm {
    id: string;
    petId: string;
    examinationId: string | null;
    treatmentId: string | null;
    productId: string;
    productName: string;
    productSku: string | null;
    unit: string;
    quantity: number;
    administeredAtUtc: string;
    notes: string | null;
    isVoided: boolean;
    voidedAtUtc: string | null;
    voidReason: string | null;
    /** Yalnız iptal edilmiş kayıtta; bilinmeyen değer `null`. */
    voidStockOutcome: AdministrationStockOutcome | null;
    /** Bağlı muayene kayıt anında kesinleşmişti; gerekçesi `lateEntryReason`. */
    addedAfterFinalization: boolean;
    lateEntryReason: string | null;
    createdAtUtc: string;
    /** Düşülen parti; `null` = partisiz bakiye. */
    batchId: string | null;
    lotNumber: string | null;
    /** `yyyy-MM-dd`. */
    expiryDate: string | null;
    /** Bağlı aşı kaydı; iptali aşı kaydını da iptal eder. */
    vaccinationId: string | null;
    route: AdministrationRouteApi | null;
    site: string | null;
    productManufacturer: string | null;
    /** Ücret satırı metni (RECORD-001); finans izni yoksa veya kalem doğmadıysa `null`. */
    billing: AdministrationBillingVm | null;
    /** Fiyatlı tedavi paketine dahil (EXAM-007): kendi ücret kalemi yok, ücret paket kalemindedir. */
    includedInPackage: boolean;
}

export interface AdministrationBillingVm {
    text: string;
    /** Ücret bekliyor: kesilmemiş; uyarı rengi. */
    pending: boolean;
}

export interface AdministrationStockVm {
    quantityOnHand: number;
    availableQuantity: number;
    minimumStockLevel: number;
    isBelowMinimum: boolean;
    /** Eksik stokla kaydedildi; stok sayımı bekliyor. */
    countRequired: boolean;
}

export interface AdministrationsPagedVm {
    items: AdministrationVm[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** GET /administrations sorgusu; klinik kapsamı servis tarafından eklenir. */
export interface AdministrationsListQuery {
    page?: number;
    pageSize?: number;
    clinicId?: string;
    petId?: string;
    examinationId?: string;
    treatmentId?: string;
    productId?: string;
    includeVoided?: boolean;
}

export interface CreateAdministrationRequest {
    petId: string;
    examinationId?: string | null;
    treatmentId?: string | null;
    productId: string;
    quantity: number;
    /** Boşsa sunucu "şimdi" kullanır. */
    administeredAtUtc?: string | null;
    notes?: string | null;
    /** Bağlı muayene kesinleşmişse zorunlu (5–500); taslakta/muayenesizde gönderilmez. */
    lateEntryReason?: string | null;
    /** Form başına bir kez üretilen anahtar; aynı anahtarla tekrar istek ikinci düşüm üretmez. */
    requestId: string;
    /** Boşsa sunucu FEFO ile seçer. */
    batchId?: string | null;
    route?: AdministrationRouteApi | null;
    site?: string | null;
    /** Kullanıcı eksik stok uyarısını onayladı (ADR-055 K6). */
    acceptStockShortage?: boolean;
}

export interface AdministrationCreateResultVm {
    /** `false`: aynı `requestId` ile daha önce kaydedilmiş uygulama döndü (stok değişmedi). */
    created: boolean;
    administration: AdministrationVm;
    stock: AdministrationStockVm;
}
