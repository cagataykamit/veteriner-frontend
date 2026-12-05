/**
 * Yazdırılabilir çıktılar (reçete, aşı kartı, muayene özeti) — Veteriner `docs/PRINTOUTS_API_CONTRACT.md`.
 * Tasarım B · Sıcak cep kartı (A5): hasta sahibine dönük dil, tek vurgu rengi kliniğin marka rengi.
 */

/** Belgeyi imzalayan hekim; eski kayıtlarda `null` (imza alanı adsız kalır). */
export interface DocumentSignatoryDto {
    userId: string;
    name?: string | null;
    title?: string | null;
    diplomaNumber?: string | null;
    chamberRegistrationNumber?: string | null;
}

export interface DocumentSignatoryVm {
    name: string | null;
    title: string | null;
    diplomaNumber: string | null;
    chamberRegistrationNumber: string | null;
}

/** GET /clinics/{id}/print-header */
export interface ClinicPrintHeaderDto {
    clinicId: string;
    name?: string | null;
    city?: string | null;
    district?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    /** `#rrggbb`; yayında site yoksa `null`. */
    accentColor?: string | null;
    hasLogo?: boolean | null;
}

/** Çıktı başlığı: klinik adı, iletişim satırı, vurgu rengi ve (varsa) logo adresi. */
export interface PrintHeaderVm {
    clinicName: string;
    /** "Adres, ilçe / il · telefon"; boş parçalar yazılmaz. */
    infoLine: string;
    phone: string | null;
    accentColor: string;
    /** Nesne adresi (`blob:`); logo yoksa `null`, başlık klinik adını yazar. */
    logoUrl: string | null;
}

/** GET /pets/{id}/vaccination-card */
export interface VaccinationCardItemDto {
    id: string;
    vaccineName?: string | null;
    appliedAtUtc?: string | null;
    dueAtUtc?: string | null;
    lotNumber?: string | null;
    route?: string | null;
    site?: string | null;
}

export interface PetVaccinationCardDto {
    petId: string;
    applied?: VaccinationCardItemDto[] | null;
    upcoming?: VaccinationCardItemDto[] | null;
    signatory?: DocumentSignatoryDto | null;
}

export interface VaccinationCardItemVm {
    id: string;
    vaccineName: string;
    appliedAtUtc: string | null;
    dueAtUtc: string | null;
    lotNumber: string | null;
    route: string | null;
    site: string | null;
}

export interface PetVaccinationCardVm {
    applied: VaccinationCardItemVm[];
    upcoming: VaccinationCardItemVm[];
    signatory: DocumentSignatoryVm | null;
}

/** Büyük gün kutusu (kontrol günü, sıradaki aşı): "16" · "Aralık" · "Çarşamba". */
export interface DayTileVm {
    day: string;
    month: string;
    year: string;
    weekday: string;
}

/** Hasta künyesi çipi; `strong` kalın yazılan kısımdır ("Köpek" · Golden Retriever, "Sahibi: Selin Kaya"). */
export interface PrintChipVm {
    strong: string | null;
    text: string | null;
    /** `strong`dan önce yazılan düz metin ("Sahibi: "). */
    prefix?: string;
}
