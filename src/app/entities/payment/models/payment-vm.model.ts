/**
 * Ödeme — UI view modelleri.
 */

/** Liste — backend batch ile `clientName` / `petName`. `petName` boş string olabilir. */
export interface PaymentListItemVm {
    id: string;
    clientId: string | null;
    clientName: string;
    petId: string | null;
    petName: string;
    amount: number | null;
    currency: string;
    method: string | null;
    paidAtUtc: string | null;
    /** Nakit ödemenin kasası; nakit dışında null. */
    cashRegisterName: string | null;
}

/** Detay — GET /payments/{id}. İsteğe bağlı bağlantılar null; `petName` boş string olabilir. */
export interface PaymentDetailVm {
    id: string;
    clientId: string | null;
    clientName: string;
    petId: string | null;
    petName: string;
    /** Birden fazla hayvana yayılan ödemede true (petName etiket olur, petId null). */
    hasMultiplePets: boolean;
    amount: number | null;
    /** Ödemenin müşteri kredisine yazılan kısmı (fazla ödeme ya da avans); yoksa 0. */
    creditedAmount: number;
    currency: string;
    method: string | null;
    /** Nakit ödemenin kasası; nakit dışında null. */
    cashRegisterName: string | null;
    note: string;
    paidAtUtc: string | null;
    appointmentId: string | null;
    examinationId: string | null;
}

/** Ödemenin kapattığı ücret satırı (GET /payments/{id}/allocations). */
export interface PaymentAllocationVm {
    chargeId: string;
    description: string;
    /** Bu ödemeden ücrete sayılan. */
    amount: number;
    /** Ücretin tutarı; eski yanıtta yoksa null. */
    chargeAmount?: number | null;
    /** Ücretin şu anki açık tutarı (> 0: kısmi ödenmiş). */
    chargeRemainingAmount?: number | null;
}

export interface PaymentEditVm {
    id: string;
    clientId: string;
    petId: string;
    appointmentId: string | null;
    examinationId: string | null;
    amountStr: string;
    currency: string;
    method: string;
    paidAtUtc: string | null;
    note: string;
}
