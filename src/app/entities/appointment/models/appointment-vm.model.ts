/**
 * Randevu listesi — UI view model.
 */

export interface AppointmentListItemVm {
    id: string;
    scheduledAtUtc: string | null;
    /** Planlanan bitiş; yoksa `scheduledAtUtc` + `durationMinutes` ile türetilir. */
    scheduledEndUtc: string | null;
    durationMinutes: number;
    durationLabel: string;
    clientId: string | null;
    clientName: string;
    petId: string | null;
    petName: string;
    /** Hayvan türü (API `speciesName`); randevu türü değildir. */
    speciesName: string | null;
    /** Randevu türü — backend `AppointmentType` enum (0…6). */
    appointmentType: number | null;
    /** API’nin gönderdiği ek açıklama; etiket için yedek. */
    appointmentTypeName: string | null;
    /** Backend `AppointmentStatus` 0/1/2/3; bilinmeyen API değeri `null`. */
    status: number | null;
    lifecycleStatus: number | null;
    /** `recent-summary` gibi kısa listelerde; aksi halde yok. */
    notes?: string | null;
    /** Atanmış hekimin adı (yoksa null; süreç denetimi 7). */
    veterinarianName?: string | null;
}

/** Randevu detay — liste VM’sinden ayrı; ek alanlar (notes, updatedAtUtc). */
export interface AppointmentDetailVm {
    id: string;
    scheduledAtUtc: string | null;
    scheduledEndUtc: string | null;
    durationMinutes: number;
    durationLabel: string;
    clientId: string | null;
    clientName: string;
    petId: string | null;
    petName: string;
    speciesName: string | null;
    appointmentType: number | null;
    appointmentTypeName: string | null;
    /** Backend `AppointmentStatus` 0/1/2/3; bilinmeyen API değeri `null`. */
    status: number | null;
    lifecycleStatus: number | null;
    notes: string;
    createdAtUtc: string | null;
    updatedAtUtc: string | null;
    reasonId: string | null;
    veterinarianUserId: string | null;
    /** Atanmış hekimin adı (yoksa null). */
    veterinarianName: string | null;
    roomResourceId: string | null;
    equipmentResourceId: string | null;
    /** Aşılan kuralların özeti ve gerekçe (bulgu 5/52); kurallara uyan randevuda `null`. */
    overrideSummary?: string | null;
    overrideReason?: string | null;
    /** Sahip hatırlatma bağlantısıyla geleceğini onayladı (TIER-019). */
    ownerConfirmedAtUtc: string | null;
}

export interface AppointmentEditVm {
    id: string;
    clientId: string;
    petId: string;
    clientName: string | null;
    petName: string | null;
    scheduledAtUtc: string | null;
    durationMinutes: number;
    /** Form `p-select` — 0…6 veya bilinmeyen için `null`. */
    appointmentType: number | null;
    /** Salt okunur gösterim (GET); yazma isteğine dahil edilmez. */
    status: number | null;
    notes: string;
    reasonId: string | null;
    veterinarianUserId: string | null;
    roomResourceId: string | null;
    equipmentResourceId: string | null;
}
