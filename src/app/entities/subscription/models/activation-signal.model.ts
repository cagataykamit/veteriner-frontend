/**
 * Deneme aktivasyonunun ilk iş kaydı türü (Veteriner `docs/TRIAL_ACTIVATION_METRICS_API_CONTRACT.md` §2.1 `ActivationSignalKind`).
 * Deneme ölçümleri ve klinik hesabı ayrıntısı aynı etiketleri kullanır.
 */
const FIRST_ACTION_LABELS: Readonly<Record<string, string>> = {
    ClientCreated: 'Müşteri ekleme',
    PetCreated: 'Hasta ekleme',
    AppointmentCreated: 'Randevu oluşturma',
    ExaminationCreated: 'Muayene oluşturma',
    VaccinationCreated: 'Aşı kaydı',
    ChargeCreated: 'Ücret ekleme',
    PaymentCreated: 'Ödeme alma',
    SaleCreated: 'Tezgâh satışı',
    ProductCreated: 'Ürün ekleme'
};

/** Ekran etiketi; bilinmeyen tür ham adıyla gösterilir. */
export function firstActionLabel(kind: string): string {
    return FIRST_ACTION_LABELS[kind] ?? kind;
}
