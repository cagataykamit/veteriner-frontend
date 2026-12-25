import { closedClinicNotice, conversationMoment, conversationPreview, conversationTitle, groupEntriesByDay, mergeEntries, replyExpectation } from './portal-messages.format';
import { conversation, entry, messagingStatus } from './portal-messages.fixtures';

const NOW = new Date('2026-12-25T09:00:00Z');

describe('portal-messages.format', () => {
    it('satır zamanı İstanbul gününe göredir', () => {
        expect(conversationMoment('2026-12-24T21:30:00Z', NOW)).toBe('00:30');
        expect(conversationMoment('2026-12-24T20:00:00Z', NOW)).toBe('Dün');
        expect(conversationMoment('2026-12-01T08:00:00Z', NOW)).toMatch(/2026/);
    });

    it('önizleme yazanı söyler; hayvansız yazışma "Genel konu"dur', () => {
        expect(conversationPreview(conversation('k1'))).toBe('Elif Kaya: Bekleriz');
        expect(conversationPreview(conversation('k1', { lastMessageFromOwner: true, lastMessageText: null, lastMessageAttachmentCount: 2 }))).toBe('Siz: 2 dosya');
        expect(conversationTitle(conversation('k1', { petName: null }))).toBe('Genel konu');
    });

    it('mesai dışı notu açılışı uygun ekle yazar; uzak açılışta gün adı gelir', () => {
        const asked = '2026-12-24T19:00:00Z';

        expect(closedClinicNotice('2026-12-25T06:00:00Z', asked)).toBe('Klinik kapalı, sabah 09:00’dan sonra yanıtlanır.');
        expect(closedClinicNotice('2026-12-25T05:00:00Z', asked)).toBe('Klinik kapalı, sabah 08:00’den sonra yanıtlanır.');
        expect(closedClinicNotice('2026-12-25T10:00:00Z', asked)).toBe('Klinik kapalı, saat 13:00’ten sonra yanıtlanır.');
        expect(closedClinicNotice('2026-12-28T06:00:00Z', asked)).toBe('Klinik kapalı, pazartesi 09:00’dan sonra yanıtlanır.');
        // "Z" eki olmayan an da UTC'dir: 21:30 UTC İstanbul'da ertesi gündür, açılış o gün "sabah"tır.
        expect(closedClinicNotice('2026-12-26T06:00:00', '2026-12-24T21:30:00')).toBe('Klinik kapalı, sabah 09:00’dan sonra yanıtlanır.');
        expect(closedClinicNotice(null, asked)).toBe('Klinik kapalı, açılınca yanıtlanır.');
    });

    it('çalışma saati bilinmiyorsa beklenti yazılmaz', () => {
        expect(replyExpectation(messagingStatus({ isClinicOpen: null }), NOW)).toBe('');
        expect(replyExpectation(messagingStatus(), NOW)).toContain('Klinik açık');
        expect(replyExpectation(messagingStatus({ isClinicOpen: false, opensAtUtc: '2026-12-26T06:00:00Z' }), NOW)).toContain('sabah 09:00');
    });

    it('kayıtlar güne bölünür ve yenilemede yinelenmez', () => {
        const days = groupEntriesByDay([entry(1, { createdAtUtc: '2026-12-24T08:00:00Z' }), entry(2)], NOW);

        expect(days.map((d) => d.label)).toEqual(['Dün', 'Bugün']);
        expect(mergeEntries([entry(1), entry(2)], [entry(2), entry(3)]).map((e) => e.sequence)).toEqual([1, 2, 3]);
    });
});
