/**
 * Tedavi oluşturma / güncelleme — UI / servis isteği.
 */

export interface CreateTreatmentRequest {
    clinicId: string;
    petId: string;
    examinationId?: string | null;
    treatmentDateUtc: string;
    title: string;
    /** İsteğe bağlı (ADR-056 K3); boşsa boş metin gider. */
    description: string;
    notes?: string | null;
    followUpDateUtc?: string | null;
    /** Yalnız PUT: ekranın açıldığı sürüm (zorunlu, ADR-043 K5). */
    rowVersion?: string;
    /** Bağlı muayene kesinleşmişse zorunlu gerekçe (sonradan ekleme, ADR-043 AK-6); yalnız oluşturmada. */
    lateEntryReason?: string | null;
    /** Yalnız oluşturmada: hizmet kataloğundan seçilen hizmet; fiyatlıysa "ücret bekliyor" kalemi doğar (ADR-056 K3). */
    serviceProductId?: string | null;
    /** Hizmet miktarı (varsayılan 1). */
    serviceQuantity?: number | null;
}
