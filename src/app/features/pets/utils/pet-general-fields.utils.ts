import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { petGenderLabel } from '@/app/entities/pet/utils/pet-status.utils';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';

const EMPTY = '—';

export interface PetGeneralField {
    readonly label: string;
    readonly value: string;
}

export interface PetGeneralFields {
    readonly filled: PetGeneralField[];
    readonly empty: PetGeneralField[];
}

/** Yaklaşık yaştan hesaplanan doğum tarihi "(yaklaşık)" ile gösterilir (süreç denetimi bulgu 2). */
function birthDateText(pet: PetDetailVm): string {
    if (!pet.birthDate) {
        return EMPTY;
    }

    const date = formatDateDisplay(pet.birthDate);

    return pet.birthDateIsApproximate ? `${date} (yaklaşık)` : date;
}

/** "Genel bilgiler" alanları: dolu olanlar görünür, boşlar (`—`) ayrı listelenir ("Boş alanları göster" ile açılır). */
export function buildPetGeneralFields(pet: PetDetailVm): PetGeneralFields {
    const fields: PetGeneralField[] = [
        { label: 'Tür', value: pet.speciesName },
        { label: 'Irk', value: pet.breed },
        { label: 'Cinsiyet', value: petGenderLabel(pet.gender) },
        { label: 'Doğum tarihi', value: birthDateText(pet) },
        { label: 'Renk', value: pet.colorName },
        { label: 'Desen', value: pet.patternName },
        { label: 'Ağırlık', value: pet.weight },
        { label: 'Çip numarası', value: pet.microchipNumber },
        { label: 'Karne / Küpe no', value: pet.passportOrTagNumber },
        { label: 'Özel protokol no', value: pet.specialProtocolNumber },
        { label: 'HBS kimlik no', value: pet.hbsAnimalId },
        { label: 'Kısırlaştırılmış mı?', value: pet.isNeutered }
    ];
    const isEmpty = (v: string | null | undefined): boolean => !v || !v.trim() || v.trim() === EMPTY;

    return { filled: fields.filter((f) => !isEmpty(f.value)), empty: fields.filter((f) => isEmpty(f.value)) };
}
