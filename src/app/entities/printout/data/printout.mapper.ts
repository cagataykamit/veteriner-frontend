import type { ClinicPrintHeaderDto, DocumentSignatoryDto, DocumentSignatoryVm, PetVaccinationCardDto, PetVaccinationCardVm, PrintHeaderVm, VaccinationCardItemDto, VaccinationCardItemVm } from '@/app/entities/printout/models/printout.model';
import { PRINT_FALLBACK_ACCENT, printText } from '@/app/entities/printout/utils/printout.utils';

export function mapDocumentSignatoryDtoToVm(dto: DocumentSignatoryDto | null | undefined): DocumentSignatoryVm | null {
    if (!dto) {
        return null;
    }

    return {
        name: printText(dto.name),
        title: printText(dto.title),
        diplomaNumber: printText(dto.diplomaNumber),
        chamberRegistrationNumber: printText(dto.chamberRegistrationNumber)
    };
}

function isHexColor(value: string | null | undefined): value is string {
    return !!value && /^#[0-9a-f]{6}$/i.test(value.trim());
}

/** Başlığın iletişim satırı: "Ihlamur Sok. No: 14/B, Çankaya / Ankara · 0 (312) 000 24 24". */
export function mapPrintHeaderDtoToVm(dto: ClinicPrintHeaderDto, logoUrl: string | null): PrintHeaderVm {
    const district = printText(dto.district);
    const city = printText(dto.city);
    const place = [district, city].filter((p): p is string => !!p).join(' / ');
    const address = [printText(dto.address), place || null].filter((p): p is string => !!p).join(', ');
    const phone = printText(dto.phone);

    return {
        clinicName: printText(dto.name) ?? '',
        infoLine: [address || null, phone].filter((p): p is string => !!p).join(' · '),
        phone,
        accentColor: isHexColor(dto.accentColor) ? dto.accentColor.trim() : PRINT_FALLBACK_ACCENT,
        logoUrl
    };
}

function mapCardItem(dto: VaccinationCardItemDto): VaccinationCardItemVm {
    return {
        id: dto.id,
        vaccineName: printText(dto.vaccineName) ?? 'Aşı',
        appliedAtUtc: printText(dto.appliedAtUtc),
        dueAtUtc: printText(dto.dueAtUtc),
        lotNumber: printText(dto.lotNumber),
        route: printText(dto.route),
        site: printText(dto.site)
    };
}

export function mapPetVaccinationCardDtoToVm(dto: PetVaccinationCardDto): PetVaccinationCardVm {
    return {
        applied: (dto.applied ?? []).filter((x) => !!x?.id).map(mapCardItem),
        upcoming: (dto.upcoming ?? []).filter((x) => !!x?.id).map(mapCardItem),
        signatory: mapDocumentSignatoryDtoToVm(dto.signatory)
    };
}
