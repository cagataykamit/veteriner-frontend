import type { PortalErrorOverrides } from '@portal/app/core/errors/portal-errors';
import { formatPortalDate, formatPortalDay, formatPortalTime, formatPortalWeekday, parsePortalUtc } from '@portal/app/shared/format/portal-date';
import type { PortalConversation, PortalConversationEntry, PortalMessagingStatus } from './portal-messages.api';

/** Sunucu sınırları (`MESSAGING_API_CONTRACT.md`): metin, mesaj başına dosya ve dosya boyu. */
export const PORTAL_MESSAGE_TEXT_MAX = 4000;
export const PORTAL_MESSAGE_FILES_MAX = 5;
export const PORTAL_MESSAGE_FILE_MAX_BYTES = 15 * 1024 * 1024;
/** Telefon galerisi görüntüyü bu türlerden birine çevirerek verir (HEIC → JPEG). */
export const PORTAL_MESSAGE_FILE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

export const PORTAL_MESSAGE_ERRORS: PortalErrorOverrides = {
    'Messaging.NotFound': 'Bu yazışma bulunamadı. Başka bir kliniğinizle yazıştıysanız önce kliniği değiştirin.',
    'Messaging.Disabled': 'Kliniğiniz şu an portaldan mesaj almıyor. Telefonla arayabilirsiniz; eski yazışmalarınız burada durur.',
    'Messaging.ConcurrencyConflict': 'Yazışma bu sırada değişti. Lütfen yeniden gönderin.',
    'Messaging.RequestIdConflict': 'Mesaj gönderilemedi. Sayfayı yenileyip yeniden deneyin.',
    'Files.UnsupportedType': 'Yalnız fotoğraf (JPEG, PNG, WebP) ve PDF gönderilebilir.',
    'Files.TooLarge': 'Dosya en çok 15 MB olabilir.',
    'Files.StorageUnavailable': 'Dosya şu an yüklenemiyor. Biraz sonra yeniden deneyin.',
    'Files.MalwareDetected': 'Dosya güvenlik taramasından geçemedi.'
};

const dayOf = (at: Date) => formatPortalDay(at.toISOString());

function yesterdayOf(now: Date): string {
    return dayOf(new Date(now.getTime() - 24 * 60 * 60 * 1000));
}

/** Liste satırının zamanı: bugünse saat, dünse "Dün", yoksa tarih. */
export function conversationMoment(utc: string, now: Date): string {
    const day = formatPortalDay(utc);

    return day === dayOf(now) ? formatPortalTime(utc) : day === yesterdayOf(now) ? 'Dün' : day;
}

/** "Siz: …" ya da "Elif Kaya: …"; metin yoksa dosya bilgisi. */
export function conversationPreview(c: PortalConversation): string {
    const text = c.lastMessageText?.trim() || (c.lastMessageAttachmentCount > 1 ? `${c.lastMessageAttachmentCount} dosya` : 'Dosya');

    return `${c.lastMessageFromOwner ? 'Siz' : c.lastMessageAuthorName?.trim() || 'Klinik'}: ${text}`;
}

export function conversationTitle(c: Pick<PortalConversation, 'petName'>): string {
    return c.petName?.trim() || 'Genel konu';
}

export interface PortalEntryDay {
    readonly key: string;
    readonly label: string;
    readonly entries: PortalConversationEntry[];
}

/** Kayıtlar İstanbul gününe bölünür: "Bugün", "Dün", "22 Aralık 2026". */
export function groupEntriesByDay(entries: readonly PortalConversationEntry[], now: Date): PortalEntryDay[] {
    const days: PortalEntryDay[] = [];

    for (const entry of entries) {
        const key = formatPortalDay(entry.createdAtUtc);
        const last = days.at(-1);

        if (last?.key === key) {
            last.entries.push(entry);
        } else {
            days.push({ key, label: key === dayOf(now) ? 'Bugün' : key === yesterdayOf(now) ? 'Dün' : formatPortalDate(entry.createdAtUtc), entries: [entry] });
        }
    }

    return days;
}

/** Yeni gelen son sayfa, daha önce yüklenmiş eski kayıtların ardına eklenir. */
export function mergeEntries(earlier: readonly PortalConversationEntry[], latest: readonly PortalConversationEntry[]): PortalConversationEntry[] {
    const first = latest[0]?.sequence ?? Number.POSITIVE_INFINITY;

    return [...earlier.filter((e) => e.sequence < first), ...latest];
}

/** Mesai dışı notu: "Klinik kapalı, sabah 09:00’dan sonra yanıtlanır." Açılış bugün ya da yarın değilse günü de yazar. */
export function closedClinicNotice(opensAtUtc: string | null, askedAtUtc: string): string {
    if (!opensAtUtc) {
        return 'Klinik kapalı, açılınca yanıtlanır.';
    }

    const time = formatPortalTime(opensAtUtc);
    const askedAt = parsePortalUtc(askedAtUtc) ?? new Date();
    const near = [askedAt, new Date(askedAt.getTime() + 24 * 60 * 60 * 1000)].some((d) => dayOf(d) === formatPortalDay(opensAtUtc));
    const when = near ? (Number(time.slice(0, 2)) < 12 ? 'sabah' : 'saat') : formatPortalWeekday(opensAtUtc).toLocaleLowerCase('tr-TR');

    return `Klinik kapalı, ${when} ${time}’${fromSuffix(time)} sonra yanıtlanır.`;
}

/** Yazma kutusunun altındaki beklenti satırı; çalışma saati bilinmiyorsa boş. */
export function replyExpectation(status: PortalMessagingStatus | null, now: Date): string {
    if (!status || status.isClinicOpen === null) {
        return '';
    }

    return status.isClinicOpen ? 'Klinik açık · genellikle aynı gün yanıtlanır' : closedClinicNotice(status.opensAtUtc, now.toISOString());
}

/** Saatin okunuşuna göre ayrılma eki: 09:00’dan, 08:00’den, 10:30’dan. */
function fromSuffix(time: string): string {
    const [hour, minute] = time.split(':').map(Number);
    const spoken = minute || hour;
    const ones: Record<number, string> = { 1: 'den', 2: 'den', 3: 'ten', 4: 'ten', 5: 'ten', 6: 'dan', 7: 'den', 8: 'den', 9: 'dan' };
    const tens: Record<number, string> = { 0: 'dan', 10: 'dan', 20: 'den', 30: 'dan', 40: 'tan', 50: 'den' };

    return spoken % 10 ? ones[spoken % 10] : tens[spoken];
}
