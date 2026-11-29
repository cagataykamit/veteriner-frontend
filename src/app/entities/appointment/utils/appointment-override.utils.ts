/** Takvim ve detayda gerekçeyle aşılan planlama kurallarının kısa adları (süreç denetimi bulgu 5/52; sunucu kodlarıyla aynı anahtarlar). */
export const APPOINTMENT_OVERRIDE_RULE_LABELS: Readonly<Record<string, string>> = {
    ClinicTimeConflict: 'çift randevu',
    VeterinarianTimeConflict: 'hekim çakışması',
    OutsideWorkingHours: 'mesai dışı',
    ClinicClosed: 'kapalı gün',
    BreakTimeConflict: 'mola saati'
};

/** Aşılan kuralların özeti ("kapalı gün, mesai dışı"); kurallara uyan randevuda `null`. */
export function appointmentOverrideSummary(rules: readonly string[] | null | undefined): string | null {
    const labels = (rules ?? []).map((r) => APPOINTMENT_OVERRIDE_RULE_LABELS[r] ?? r);

    return labels.length ? labels.join(', ') : null;
}
