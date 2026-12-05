import type { ExaminationRelatedSummaryVm } from '@/app/entities/examination/models/examination-vm.model';
import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { dayTile, earliestFollowUpUtc, examinationDoneItems, examinationVitalTiles, isBeforeToday, medicineMetaParts, petChips, possessiveName, printText, signatoryDisplayName, signatoryNumbersLine, vaccinationDetailLine } from './printout.utils';

const pet = (over: Partial<PetDetailVm> = {}): PetDetailVm =>
    ({
        name: 'Karamel',
        speciesName: 'Köpek',
        breed: 'Golden Retriever',
        gender: 'Male',
        birthDate: '2024-08-08',
        weight: '28,6',
        microchipNumber: '981000012345678',
        isNeutered: 'Evet',
        clientName: 'Selin Kaya',
        ...over
    }) as PetDetailVm;

const summary = (over: Partial<ExaminationRelatedSummaryVm> = {}): ExaminationRelatedSummaryVm => ({
    examinationId: 'e1',
    petId: 'p1',
    petName: 'Karamel',
    clientId: 'c1',
    clientName: 'Selin Kaya',
    treatments: [],
    prescriptions: [],
    labResults: [],
    hospitalizations: [],
    vaccinations: [],
    imaging: [],
    payments: [],
    pendingChargeCount: null,
    chargeCount: null,
    ...over
});

describe('printout.utils', () => {
    it('printText: boş ve mapper boş işareti null', () => {
        expect(printText(' — ')).toBeNull();
        expect(printText('  ')).toBeNull();
        expect(printText(' Kulak ')).toBe('Kulak');
    });

    it('possessiveName: Türkçe tamlayan eki ünlü uyumuyla', () => {
        expect(possessiveName('Karamel')).toBe("Karamel'in");
        expect(possessiveName('Duman')).toBe("Duman'ın");
        expect(possessiveName('Pamuk')).toBe("Pamuk'un");
        expect(possessiveName('Fındık')).toBe("Fındık'ın");
        expect(possessiveName('Gölü')).toBe("Gölü'nün");
        expect(possessiveName('Kedi')).toBe("Kedi'nin");
        expect(possessiveName('Boncuk')).toBe("Boncuk'un");
    });

    it('dayTile: İstanbul günü, ay adı ve gün adı', () => {
        expect(dayTile('2026-12-15T21:30:00Z')).toEqual({ day: '16', month: 'Aralık', year: '2026', weekday: 'Çarşamba' });
        expect(dayTile(null)).toBeNull();
    });

    it('imza: unvanla ad ve numara satırı; bilinmeyen imza adsız', () => {
        const s = { name: 'Deniz Arslan', title: 'Vet. Hek.', diplomaNumber: '12345', chamberRegistrationNumber: null };

        expect(signatoryDisplayName(s)).toBe('Vet. Hek. Deniz Arslan');
        expect(signatoryNumbersLine(s)).toBe('Diploma no: 12345');
        expect(signatoryDisplayName(null)).toBeNull();
        expect(signatoryNumbersLine(null)).toBeNull();
    });

    it('petChips: reçetede kısırlaştırma, yaş ve kilo; aşı kartında doğum ve çip', () => {
        const now = new Date(2026, 11, 6);

        expect(petChips(pet(), 'prescription', now)).toEqual([
            { strong: 'Köpek', text: ' · Golden Retriever' },
            { strong: null, text: 'Erkek, kısırlaştırılmış' },
            { strong: null, text: '2 yaş' },
            { strong: null, text: '28,6 kg' },
            { prefix: 'Sahibi: ', strong: 'Selin Kaya', text: null }
        ]);
        expect(petChips(pet(), 'vaccination-card', now).map((c) => c.text)).toEqual([' · Golden Retriever', 'Erkek', 'Doğum: 08.08.2024', 'Çip: 981000012345678', null]);
        expect(petChips(pet({ breed: '—', birthDate: null, gender: '—', clientName: '—' }), 'examination', now)).toEqual([{ strong: 'Köpek', text: null }]);
    });

    it('medicineMetaParts: doz ve miktar kalın, boş parça yazılmaz', () => {
        expect(medicineMetaParts({ dose: '4 damla', quantity: 1, unit: 'şişe', lotNumber: 'GBK-2611-04' })).toEqual([
            { label: 'Doz', value: '4 damla', strong: true },
            { label: 'Miktar', value: '1 şişe', strong: true },
            { label: 'Parti no', value: 'GBK-2611-04', strong: false }
        ]);
        expect(medicineMetaParts({ dose: '', quantity: 1.5, unit: '', lotNumber: '' })).toEqual([{ label: 'Miktar', value: '1,5', strong: true }]);
    });

    it('vaccinationDetailLine: parti, yol ve bölge', () => {
        const item = { id: 'v', vaccineName: 'Kuduz', appliedAtUtc: null, dueAtUtc: null, lotNumber: 'RB2610-03', route: 'Subcutaneous', site: 'Sol kürek arası' };

        expect(vaccinationDetailLine(item)).toBe('Parti RB2610-03 · Deri altı (SC) · Sol kürek arası');
        expect(vaccinationDetailLine({ ...item, lotNumber: null, route: null, site: null })).toBeNull();
    });

    it('isBeforeToday: İstanbul gününe göre', () => {
        const now = new Date('2026-12-06T09:00:00Z');

        expect(isBeforeToday('2026-12-05T20:59:00Z', now)).toBe(true);
        expect(isBeforeToday('2026-12-05T21:00:00Z', now)).toBe(false);
        expect(isBeforeToday(null, now)).toBe(false);
    });

    it('earliestFollowUpUtc: iptal edilmemiş reçete ve tedavilerin en erkeni', () => {
        const s = summary({
            treatments: [
                { id: 't1', treatmentDateUtc: null, clinicId: null, clinicName: null, title: 'Kulak', followUpDateUtc: '2026-12-20T09:00:00Z' },
                { id: 't2', treatmentDateUtc: null, clinicId: null, clinicName: null, title: 'İptal', isCancelled: true, followUpDateUtc: '2026-12-08T09:00:00Z' }
            ],
            prescriptions: [{ id: 'r1', prescribedAtUtc: null, clinicId: null, clinicName: null, title: 'Reçete', treatmentId: null, followUpDateUtc: '2026-12-16T09:00:00Z' }]
        });

        expect(earliestFollowUpUtc(s)).toBe('2026-12-16T09:00:00Z');
        expect(earliestFollowUpUtc(summary())).toBeNull();
    });

    it('examinationDoneItems: iptaller hariç; aşılar tek satır, reçete bir kez', () => {
        const s = summary({
            treatments: [
                { id: 't1', treatmentDateUtc: null, clinicId: null, clinicName: null, title: 'Kulak temizliği' },
                { id: 't2', treatmentDateUtc: null, clinicId: null, clinicName: null, title: 'Vazgeçilen', isCancelled: true }
            ],
            labResults: [{ id: 'l1', resultDateUtc: null, clinicId: null, clinicName: null, testName: 'Kulak sitolojisi', status: null, requestedAtUtc: null, awaitingInterpretation: false }],
            vaccinations: [
                { id: 'v1', vaccineName: 'Karma', status: 'Applied', appliedAtUtc: null, dueAtUtc: null, clinicId: null, clinicName: null },
                { id: 'v2', vaccineName: 'Kuduz', status: 'Applied', appliedAtUtc: null, dueAtUtc: null, clinicId: null, clinicName: null },
                { id: 'v3', vaccineName: 'Bronşin', status: 'Scheduled', appliedAtUtc: null, dueAtUtc: null, clinicId: null, clinicName: null }
            ],
            prescriptions: [
                { id: 'r1', prescribedAtUtc: null, clinicId: null, clinicName: null, title: 'A', treatmentId: null },
                { id: 'r2', prescribedAtUtc: null, clinicId: null, clinicName: null, title: 'B', treatmentId: null }
            ]
        });

        expect(examinationDoneItems(s)).toEqual(['Kulak temizliği', 'Kulak sitolojisi', 'Karma ve Kuduz aşıları', 'Reçete yazıldı']);
    });

    it('examinationVitalTiles: ölçülmeyen vital yazılmaz', () => {
        expect(examinationVitalTiles({ weightKg: 28.6, temperatureC: null, heartRateBpm: 96, respiratoryRatePerMin: null })).toEqual([
            { value: '28,6', label: 'kg' },
            { value: '96', label: 'nabız /dk' }
        ]);
    });
});
