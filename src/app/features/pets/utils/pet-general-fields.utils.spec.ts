import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { buildPetGeneralFields } from './pet-general-fields.utils';

const pet = (over: Partial<PetDetailVm>): PetDetailVm =>
    ({
        speciesName: 'Köpek',
        breed: '—',
        gender: '',
        colorName: '—',
        patternName: '—',
        weight: '12',
        microchipNumber: '',
        passportOrTagNumber: '—',
        specialProtocolNumber: '—',
        hbsAnimalId: '',
        isNeutered: 'Evet',
        ...over
    }) as PetDetailVm;

describe('buildPetGeneralFields', () => {
    it('dolu alanları ve boş alanları (— veya boş metin) ayırır', () => {
        const { filled, empty } = buildPetGeneralFields(pet({}));

        expect(filled.map((f) => f.label)).toEqual(['Tür', 'Ağırlık', 'Kısırlaştırılmış mı?']);
        expect(empty.map((f) => f.label)).toEqual(['Irk', 'Cinsiyet', 'Doğum tarihi', 'Renk', 'Desen', 'Çip numarası', 'Karne / Küpe no', 'Özel protokol no', 'HBS kimlik no']);
    });

    it('hepsi doluysa boş liste yoktur', () => {
        const { empty } = buildPetGeneralFields(
            pet({ breed: 'Golden', gender: 'Male', birthDate: '2024-05-01', colorName: 'Sarı', patternName: 'Tekir (Tabby)', microchipNumber: '1', passportOrTagNumber: '2', specialProtocolNumber: '3', hbsAnimalId: 'TR-1' })
        );

        expect(empty.length).toBe(0);
    });
});

describe('buildPetGeneralFields — doğum tarihi (süreç denetimi bulgu 2)', () => {
    it('yaklaşık yaştan hesaplanan tarih "(yaklaşık)" ile gösterilir', () => {
        const field = (over: Partial<PetDetailVm>) => buildPetGeneralFields(pet(over)).filled.find((f) => f.label === 'Doğum tarihi')?.value;

        expect(field({ birthDate: '2024-05-01' })).toBe('01.05.2024');
        expect(field({ birthDate: '2024-05-01', birthDateIsApproximate: true })).toBe('01.05.2024 (yaklaşık)');
    });
});
