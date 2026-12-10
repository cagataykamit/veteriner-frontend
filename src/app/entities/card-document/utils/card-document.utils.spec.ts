import type { CardDocumentVm } from '@/app/entities/card-document/models/card-document.model';
import { groupCardDocumentsByMonth, guessCardDocumentCategory, mapCardDocumentDtoToVm, toCardDocumentCategory } from './card-document.utils';

const doc = (id: string, createdAtUtc: string): CardDocumentVm => ({
    id,
    category: 'Other',
    description: null,
    createdByName: null,
    createdAtUtc,
    file: { id: 'f' + id, fileName: id + '.pdf', contentType: 'application/pdf', kind: 'Pdf', sizeBytes: 10, uploadedAtUtc: createdAtUtc }
});

describe('card-document.utils', () => {
    it('türü dosya adından tahmin eder; ipucu yoksa görüntü Fotoğraf, diğeri Diğer', () => {
        expect(guessCardDocumentCategory({ name: 'Hemogram_2026.pdf', type: 'application/pdf' })).toBe('LabResult');
        expect(guessCardDocumentCategory({ name: 'kan_tahlili.jpg', type: 'image/jpeg' })).toBe('LabResult');
        expect(guessCardDocumentCategory({ name: 'Ameliyat_Onam_Formu.pdf', type: 'application/pdf' })).toBe('Consent');
        expect(guessCardDocumentCategory({ name: 'KVKK-RIZA.pdf', type: 'application/pdf' })).toBe('Consent');
        expect(guessCardDocumentCategory({ name: 'sevk-yazisi.pdf', type: 'application/pdf' })).toBe('Report');
        expect(guessCardDocumentCategory({ name: 'eski-asi-karnesi.png', type: 'image/png' })).toBe('PreviousRecord');
        expect(guessCardDocumentCategory({ name: 'IMG_4031.webp', type: 'image/webp' })).toBe('Photo');
        expect(guessCardDocumentCategory({ name: 'belge.pdf', type: 'application/pdf' })).toBe('Other');
    });

    it('bilinmeyen tür Diğer olur', () => {
        expect(toCardDocumentCategory('Report')).toBe('Report');
        expect(toCardDocumentCategory('Invoice')).toBe('Other');
        expect(toCardDocumentCategory(null)).toBe('Other');
    });

    it('sunucu satırını görünüm modeline çevirir; boş açıklama ve ad null olur', () => {
        const vm = mapCardDocumentDtoToVm({
            id: 'd1',
            subject: 'Pet',
            subjectId: 'p1',
            category: 'LabResult',
            description: '  ',
            clinicId: 'c1',
            createdByName: ' Dr. Deniz Ak ',
            createdAtUtc: '2026-12-10T09:00:00Z',
            file: { id: 'f1', fileName: 'hemogram.pdf', contentType: 'application/pdf', kind: 'Pdf', sizeBytes: 2048, uploadedAtUtc: '2026-12-10T09:00:00Z' }
        });

        expect(vm.category).toBe('LabResult');
        expect(vm.description).toBeNull();
        expect(vm.createdByName).toBe('Dr. Deniz Ak');
        expect(vm.file.kind).toBe('Pdf');
    });

    it('aylara İstanbul saatine göre böler, sırayı korur', () => {
        // 30 Kasım 22:30 UTC = 1 Aralık 01:30 İstanbul.
        const groups = groupCardDocumentsByMonth([doc('a', '2026-12-05T10:00:00Z'), doc('b', '2026-11-30T22:30:00Z'), doc('c', '2026-11-12T08:00:00Z')]);

        expect(groups.map((g) => g.key)).toEqual(['2026-12', '2026-11']);
        expect(groups[0].label).toBe('Aralık 2026');
        expect(groups[0].documents.map((d) => d.id)).toEqual(['a', 'b']);
        expect(groups[1].documents.map((d) => d.id)).toEqual(['c']);
    });
});
