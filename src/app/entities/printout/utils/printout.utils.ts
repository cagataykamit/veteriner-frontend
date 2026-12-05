import { administrationRouteFromApi, administrationRouteSiteText } from '@/app/entities/administration/utils/administration-route.utils';
import type { ExaminationRelatedSummaryVm } from '@/app/entities/examination/models/examination-vm.model';
import { imagingModalityLabel } from '@/app/entities/imaging/utils/imaging.utils';
import { petAgeLabel } from '@/app/entities/patient/utils/pet-card.utils';
import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { petGenderLabel } from '@/app/entities/pet/utils/pet-status.utils';
import type { DayTileVm, DocumentSignatoryVm, PrintChipVm, VaccinationCardItemVm } from '@/app/entities/printout/models/printout.model';
import type { VitalSignKey } from '@/app/entities/vital-measurement/models/vital-measurement-vm.model';
import { formatVitalNumber } from '@/app/entities/vital-measurement/utils/vital-measurement-rules';
import { formatDayMonthYearDisplay, formatWeekdayDisplay, toIstanbulDateInputValue } from '@/app/shared/utils/date.utils';

/** Kliniğin yayında marka rengi yoksa tasarımın yeşili (B · Sıcak cep kartı). */
export const PRINT_FALLBACK_ACCENT = '#2f6f5e';

const EM = '—';

/** Mapper'ların boş işareti (`—`) ve boşluk `null` sayılır. */
export function printText(value: string | null | undefined): string | null {
    const t = value?.trim();

    return t && t !== EM ? t : null;
}

/** İmza altındaki ad: "Vet. Hek. Deniz Arslan"; imzalayan bilinmiyorsa `null` (alan adsız kalır). */
export function signatoryDisplayName(s: DocumentSignatoryVm | null): string | null {
    if (!s?.name) {
        return null;
    }

    return s.title ? `${s.title} ${s.name}` : s.name;
}

/** "Diploma no: 12345 · Oda sicil no: ANK-0456"; ikisi de yoksa `null`. */
export function signatoryNumbersLine(s: DocumentSignatoryVm | null): string | null {
    const parts = [s?.diplomaNumber ? `Diploma no: ${s.diplomaNumber}` : null, s?.chamberRegistrationNumber ? `Oda sicil no: ${s.chamberRegistrationNumber}` : null].filter((p): p is string => !!p);

    return parts.length > 0 ? parts.join(' · ') : null;
}

const BACK_VOWELS: Record<string, string> = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' };

/** Özel adın tamlayan eki: "Karamel'in", "Duman'ın", "Pamuk'un", "Fındık'ın", "Kedi'nin". */
export function possessiveName(name: string): string {
    const trimmed = name.trim();
    const lower = trimmed.toLocaleLowerCase('tr-TR');
    const lastVowel = [...lower].reverse().find((ch) => ch in BACK_VOWELS);
    const harmony = lastVowel ? BACK_VOWELS[lastVowel] : 'i';
    const endsWithVowel = lower.length > 0 && lower[lower.length - 1] in BACK_VOWELS;

    return `${trimmed}'${endsWithVowel ? 'n' : ''}${harmony}n`;
}

/** Büyük gün kutusu parçaları (İstanbul günü); tarih yoksa `null`. */
export function dayTile(utcIso: string | null | undefined): DayTileVm | null {
    const full = formatDayMonthYearDisplay(utcIso);

    if (full === EM) {
        return null;
    }

    const [day, month, year] = full.split(' ');

    return { day, month, year, weekday: formatWeekdayDisplay(utcIso) };
}

/** `yyyy-MM-dd` doğum tarihi → "08.08.2024" (gün kaymasın diye saat dilimine sokulmaz). */
function birthDateDisplay(ymd: string | null): string | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd?.trim() ?? '');

    return m ? `${m[3]}.${m[2]}.${m[1]}` : null;
}

function sexChip(pet: PetDetailVm, withNeutered: boolean): PrintChipVm | null {
    const sex = printText(petGenderLabel(pet.gender));
    const neutered = withNeutered && pet.isNeutered === 'Evet' ? 'kısırlaştırılmış' : null;
    const text = [sex, neutered].filter((p): p is string => !!p).join(', ');

    return text ? { strong: null, text: text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1) } : null;
}

/** Belge türüne göre hasta künyesi çipleri; boş bilgi çip olmaz. */
export function petChips(pet: PetDetailVm, kind: 'prescription' | 'vaccination-card' | 'examination', now: Date = new Date()): PrintChipVm[] {
    const species = printText(pet.speciesName);
    const breed = printText(pet.breed);
    const chips: Array<PrintChipVm | null> = [species || breed ? { strong: species, text: species && breed ? ` · ${breed}` : breed } : null];
    const age = petAgeLabel(pet.birthDate, now);

    chips.push(sexChip(pet, kind === 'prescription'));

    if (kind === 'vaccination-card') {
        const birth = pet.birthDateIsApproximate ? null : birthDateDisplay(pet.birthDate);

        chips.push(birth ? { strong: null, text: `Doğum: ${birth}` } : age ? { strong: null, text: age } : null);
        const chip = printText(pet.microchipNumber);

        chips.push(chip ? { strong: null, text: `Çip: ${chip}` } : null);
    } else {
        chips.push(age ? { strong: null, text: age } : null);
    }

    const weight = printText(pet.weight);

    if (kind === 'prescription' && weight) {
        chips.push({ strong: null, text: `${weight} kg` });
    }

    const owner = printText(pet.clientName);

    chips.push(owner ? { prefix: 'Sahibi: ', strong: owner, text: null } : null);

    return chips.filter((c): c is PrintChipVm => c !== null);
}

/** Zaman çizgisindeki alt satır: "Parti KR2609-12 · Deri altı (SC) · Sağ kürek arası"; bilgi yoksa `null`. */
export function vaccinationDetailLine(item: VaccinationCardItemVm): string | null {
    const routeSite = administrationRouteSiteText({ route: administrationRouteFromApi(item.route), site: item.site });
    const parts = [item.lotNumber ? `Parti ${item.lotNumber}` : null, routeSite].filter((p): p is string => !!p);

    return parts.length > 0 ? parts.join(' · ') : null;
}

/** Muayene özetinin kontrol günü: iptal edilmemiş bağlı reçete ve tedavilerin en erken takip tarihi. */
export function earliestFollowUpUtc(summary: ExaminationRelatedSummaryVm | null): string | null {
    if (!summary) {
        return null;
    }

    const dates = [...summary.treatments, ...summary.prescriptions]
        .filter((x) => !x.isCancelled && !!x.followUpDateUtc)
        .map((x) => x.followUpDateUtc as string)
        .sort((a, b) => Date.parse(a) - Date.parse(b));

    return dates[0] ?? null;
}

function vaccinesLine(names: string[]): string | null {
    const unique = [...new Set(names)];

    if (unique.length === 0) {
        return null;
    }

    if (unique.length === 1) {
        return `${unique[0]} aşısı`;
    }

    return `${unique.slice(0, -1).join(', ')} ve ${unique[unique.length - 1]} aşıları`;
}

/** "Bugün yapılanlar": iptal edilmemiş tedavi, tahlil, görüntüleme, uygulanan aşı, yatış ve reçete. */
export function examinationDoneItems(summary: ExaminationRelatedSummaryVm | null): string[] {
    if (!summary) {
        return [];
    }

    const items = [
        ...summary.treatments.filter((x) => !x.isCancelled).map((x) => printText(x.title)),
        ...summary.labResults.map((x) => printText(x.testName)),
        ...summary.imaging.filter((x) => !x.cancelled).map((x) => printText(imagingModalityLabel(x.modality))),
        vaccinesLine(
            summary.vaccinations
                .filter((x) => x.status === 'Applied')
                .map((x) => x.vaccineName.trim())
                .filter((n) => !!n)
        ),
        summary.hospitalizations.some((x) => !x.isCancelled) ? 'Yatışa alındı' : null,
        summary.prescriptions.some((x) => !x.isCancelled) ? 'Reçete yazıldı' : null
    ];

    return [...new Set(items.filter((x): x is string => !!x))];
}

/** İlaç kartının alt satırı: Doz ve Miktar kalın, parti no düz ("Doz: 4 damla · Miktar: 1 şişe · Parti no: GBK-2611-04"). */
export function medicineMetaParts(item: { dose: string; quantity: number | null; unit: string; lotNumber: string }): Array<{ label: string; value: string; strong: boolean }> {
    const quantity = item.quantity !== null ? [item.quantity.toLocaleString('tr-TR'), printText(item.unit)].filter((p): p is string => !!p).join(' ') : null;
    const parts = [
        { label: 'Doz', value: printText(item.dose), strong: true },
        { label: 'Miktar', value: quantity, strong: true },
        { label: 'Parti no', value: printText(item.lotNumber), strong: false }
    ];

    return parts.filter((p): p is { label: string; value: string; strong: boolean } => !!p.value);
}

/** Tarih bugünden (İstanbul günü) önce mi: gecikmiş aşı notu için. */
export function isBeforeToday(utcIso: string | null, now: Date = new Date()): boolean {
    const day = toIstanbulDateInputValue(utcIso);

    return !!day && day < toIstanbulDateInputValue(now.toISOString());
}

/** Muayene özetinin vital kutuları; ölçülmeyen yazılmaz. */
export function examinationVitalTiles(e: { weightKg: number | null; temperatureC: number | null; heartRateBpm: number | null; respiratoryRatePerMin: number | null }): Array<{ value: string; label: string }> {
    const tiles: Array<{ key: VitalSignKey; value: number | null; label: string }> = [
        { key: 'weightKg', value: e.weightKg, label: 'kg' },
        { key: 'temperatureC', value: e.temperatureC, label: '°C ateş' },
        { key: 'heartRateBpm', value: e.heartRateBpm, label: 'nabız /dk' },
        { key: 'respiratoryRatePerMin', value: e.respiratoryRatePerMin, label: 'solunum /dk' }
    ];

    return tiles.filter((t) => t.value !== null && Number.isFinite(t.value)).map((t) => ({ value: formatVitalNumber(t.key, t.value as number), label: t.label }));
}
