import type { ConversationEntry } from '@/app/entities/messaging/models/messaging.model';
import { awaitingHeadline, awaitingLabel, conversationEventView, conversationPreview, groupEntriesByDay, isLongWait, mergeEntries, messageMoment, reopeningPhrase, waitingLabel } from './messaging.utils';

const NOW = new Date('2026-12-25T09:00:00Z');
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

const entry = (sequence: number, extra: Partial<ConversationEntry> = {}): ConversationEntry => ({
    id: `e${sequence}`,
    sequence,
    kind: 'OwnerMessage',
    createdAtUtc: '2026-12-25T08:00:00Z',
    text: 'x',
    authorName: null,
    authorTitle: null,
    targetName: null,
    relatedId: null,
    eventAtUtc: null,
    files: [],
    ...extra
});

describe('messaging.utils', () => {
    it('bekleme süresi dakika, saat ve gün olarak yazılır; bir dakikadan yeni mesaj "Yeni"dir', () => {
        expect(waitingLabel(ago(38), NOW)).toBe('38 dk');
        expect(waitingLabel(ago(185), NOW)).toBe('3 sa');
        expect(waitingLabel(ago(2 * 24 * 60), NOW)).toBe('2 gün');
        expect(awaitingLabel(ago(0), NOW)).toBe('Yeni');
        expect(awaitingLabel(ago(38), NOW)).toBe('38 dk bekliyor');
        // Sunucu UTC anını "Z" eki olmadan da gönderir.
        expect(waitingLabel(ago(38).replace('Z', ''), NOW)).toBe('38 dk');
        expect(isLongWait(ago(29), NOW)).toBe(false);
        expect(isLongWait(ago(30), NOW)).toBe(true);
    });

    it('başlık yanıt bekleyeni ve en uzununu söyler', () => {
        expect(awaitingHeadline(3, ago(38), NOW)).toBe('3 konuşma yanıt bekliyor · en uzun 38 dk');
        expect(awaitingHeadline(0, null, NOW)).toBe('Yanıt bekleyen yok');
    });

    it('zaman bugün saat, dün "Dün", eskisi tarihtir (İstanbul günü)', () => {
        expect(messageMoment('2026-12-25T06:58:00Z', NOW)).toBe('09:58');
        expect(messageMoment('2026-12-24T20:00:00Z', NOW)).toBe('Dün');
        // 24 Aralık 21:30 UTC İstanbul'da 25 Aralık 00:30'dur.
        expect(messageMoment('2026-12-24T21:30:00Z', NOW)).toBe('00:30');
        expect(messageMoment('2026-12-18T08:00:00Z', NOW)).toBe('18.12.2026');
    });

    it('açılış cümlesi saate uygun ek alır; açılış uzaktaysa günü yazar', () => {
        const asked = '2026-12-24T19:00:00Z';

        expect(reopeningPhrase('2026-12-25T06:00:00Z', asked)).toBe('sabah 09:00’dan sonra');
        expect(reopeningPhrase('2026-12-25T05:00:00Z', asked)).toBe('sabah 08:00’den sonra');
        expect(reopeningPhrase('2026-12-25T10:30:00Z', asked)).toBe('saat 13:30’dan sonra');
        expect(reopeningPhrase('2026-12-28T06:00:00Z', asked)).toContain('28.12.2026');
        expect(reopeningPhrase(null, asked)).toBe('klinik açılınca');
    });

    it('kayıtlar güne bölünür; eski sayfa ile yeni sayfa çakışan kaydı iki kez göstermez', () => {
        const days = groupEntriesByDay([entry(1, { createdAtUtc: '2026-12-24T08:00:00Z' }), entry(2), entry(3)], NOW);

        expect(days.map((d) => [d.label, d.entries.length])).toEqual([
            ['Dün', 1],
            ['Bugün', 2]
        ]);
        expect(mergeEntries([entry(1), entry(2)], [entry(2), entry(3)]).map((e) => e.sequence)).toEqual([1, 2, 3]);
    });

    it('önizleme kimin yazdığını ve metinsiz dosyayı söyler; devir satırı kişileri adlandırır', () => {
        expect(conversationPreview({ lastMessageText: 'Teşekkürler', lastMessageFromOwner: true, lastMessageAttachmentCount: 0 })).toBe('Teşekkürler');
        expect(conversationPreview({ lastMessageText: 'Bekleriz', lastMessageFromOwner: false, lastMessageAttachmentCount: 0 })).toBe('Yanıt: Bekleriz');
        expect(conversationPreview({ lastMessageText: null, lastMessageFromOwner: true, lastMessageAttachmentCount: 2 })).toBe('2 dosya');
        expect(conversationEventView(entry(4, { kind: 'Assigned', authorName: 'Elif Kaya', targetName: 'Ece Tuna' })).text).toContain('Elif Kaya devretti: Ece Tuna');
        expect(conversationEventView(entry(4, { kind: 'Assigned', authorName: 'Elif Kaya' })).text).toContain('Elif Kaya üstlendi');
        expect(conversationEventView(entry(4, { kind: 'Reopened', authorName: 'Elif Kaya' })).text).toContain('Elif Kaya konuşmayı yeniden açtı');
        expect(conversationEventView(entry(4, { kind: 'Reopened', authorName: null })).text).toContain('Hasta sahibi yazdı, konuşma yeniden açıldı');
    });
});
