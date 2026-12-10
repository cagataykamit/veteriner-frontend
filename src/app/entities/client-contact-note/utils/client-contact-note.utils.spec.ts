import type { ClientContactNoteVm } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { followUpLabel, followUpYmd, groupClientContactNotesByDay, hasOpenFollowUp, isFollowUpDue, mapClientContactNoteDtoToVm, mapDueFollowUpDtoToVm, toClientContactChannel } from './client-contact-note.utils';

/** İstanbul 10 Aralık 2026 Perşembe, 14:00 (UTC+3). */
const NOW = new Date('2026-12-10T11:00:00Z');

const vm = (id: string, contactedAtUtc: string): ClientContactNoteVm => ({
    id,
    contactedAtUtc,
    channel: 'Phone',
    text: id,
    petId: null,
    petName: null,
    followUpOn: null,
    followUpDoneAtUtc: null,
    followUpDoneByName: null,
    createdByName: null,
    edited: false,
    canEdit: false
});

describe('client-contact-note.utils', () => {
    it('DTO görünüm modeline çevrilir; bilinmeyen kanal Diğer, canEdit yalnız açık true ile', () => {
        const v = mapClientContactNoteDtoToVm({
            id: 'n1',
            clientId: 'c1',
            clinicId: 'k1',
            contactedAtUtc: '2026-12-10T08:00:00Z',
            channel: 'Fax',
            text: 'Aradım',
            petName: '  ',
            createdAtUtc: '2026-12-10T08:00:00Z',
            updatedAtUtc: '2026-12-10T09:00:00Z'
        });

        expect(v.channel).toBe('Other');
        expect(v.petName).toBeNull();
        expect(v.edited).toBe(true);
        expect(v.canEdit).toBe(false);
        expect(toClientContactChannel('WhatsApp')).toBe('WhatsApp');
    });

    it('günlere İstanbul saatine göre bölünür; bugün ve dün adla, diğerleri gün adıyla', () => {
        // 2026-12-09T22:30Z İstanbul'da 10 Aralık 01:30 → bugün.
        const groups = groupClientContactNotesByDay([vm('a', '2026-12-10T08:00:00Z'), vm('b', '2026-12-09T22:30:00Z'), vm('c', '2026-12-09T10:00:00Z'), vm('d', '2026-12-03T09:00:00Z'), vm('e', '2025-11-20T09:00:00Z')], NOW);

        expect(groups.map((g) => g.label)).toEqual(['Bugün', 'Dün', '3 Aralık Perşembe', '20 Kasım 2025 Perşembe']);
        expect(groups[0].notes.map((n) => n.id)).toEqual(['a', 'b']);
    });

    it('tekrar ara günü: hızlı seçim İstanbul gününden sayılır; etiket ve günü gelme', () => {
        expect(followUpYmd(0, NOW)).toBe('2026-12-10');
        expect(followUpYmd(7, NOW)).toBe('2026-12-17');
        expect(followUpLabel('2026-12-10', NOW)).toBe('Bugün');
        expect(followUpLabel('2026-12-11', NOW)).toBe('Yarın');
        expect(followUpLabel('2026-12-31', NOW)).toBe('31 Ara');
        expect(isFollowUpDue('2026-12-09', NOW)).toBe(true);
        expect(isFollowUpDue('2026-12-10', NOW)).toBe(true);
        expect(isFollowUpDue('2026-12-11', NOW)).toBe(false);
        expect(isFollowUpDue(null, NOW)).toBe(false);
    });

    it('"Arandı" alanları eşlenir; açık hatırlatma yalnız günü olup kapatılmamış not', () => {
        const done = mapClientContactNoteDtoToVm({
            id: 'n1',
            clientId: 'c1',
            clinicId: 'k1',
            contactedAtUtc: '2026-12-09T08:00:00Z',
            channel: 'Phone',
            text: 'Aradım',
            followUpOn: '2026-12-10',
            followUpDoneAtUtc: '2026-12-10T07:00:00Z',
            followUpDoneByName: ' Elif K. ',
            createdAtUtc: '2026-12-09T08:00:00Z'
        });

        expect(done.followUpDoneByName).toBe('Elif K.');
        expect(hasOpenFollowUp(done)).toBe(false);
        expect(hasOpenFollowUp({ followUpOn: '2026-12-10', followUpDoneAtUtc: null })).toBe(true);
        expect(hasOpenFollowUp({ followUpOn: null, followUpDoneAtUtc: null })).toBe(false);
    });

    it('tekrar ara listesi satırı eşlenir; boş telefon ve hasta null olur', () => {
        const row = mapDueFollowUpDtoToVm({ noteId: 'n1', clientId: 'c1', clientName: 'Ayşe Yılmaz', clientPhone: ' ', petName: null, channel: 'Fax', text: 'Aradım', contactedAtUtc: '2026-12-09T08:00:00Z', followUpOn: '2026-12-10' });

        expect(row).toEqual(expect.objectContaining({ noteId: 'n1', clientPhone: null, petName: null, channel: 'Other', followUpOn: '2026-12-10' }));
    });
});
