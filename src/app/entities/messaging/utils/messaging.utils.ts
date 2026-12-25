import type { ConversationEntry, ConversationListItem } from '@/app/entities/messaging/models/messaging.model';
import type { ProblemMessages } from '@/app/shared/utils/api-error.utils';
import { addGregorianDaysToYmd, formatUtcIsoAsLocalDateDisplay, formatUtcIsoAsLocalTimeDisplay, parseUtcApiInstantIsoString, toIstanbulDateInputValue } from '@/app/shared/utils/date.utils';

/** Sunucudaki `ConversationEntry.MaxTextLength` ve mesaj başına ek sınırı. */
export const MESSAGE_TEXT_MAX = 4000;
export const MESSAGE_FILES_MAX = 5;

/** Bu süreden uzun bekleyen konuşma listede ve başlıkta öne çıkar. */
export const LONG_WAIT_MINUTES = 30;

const DAY_HEADER = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', weekday: 'long' });
const DAY_HEADER_YEAR = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });

export function waitingMinutes(sinceUtc: string | null | undefined, now: Date): number {
    const since = parseUtcApiInstantIsoString(sinceUtc);

    return since ? Math.max(0, Math.floor((now.getTime() - since.getTime()) / 60_000)) : 0;
}

/** Bekleme süresi: "az önce", "38 dk", "3 sa", "2 gün". */
export function waitingLabel(sinceUtc: string | null | undefined, now: Date): string {
    const minutes = waitingMinutes(sinceUtc, now);

    if (minutes < 1) {
        return 'az önce';
    }

    if (minutes < 60) {
        return `${minutes} dk`;
    }

    return minutes < 24 * 60 ? `${Math.floor(minutes / 60)} sa` : `${Math.floor(minutes / (24 * 60))} gün`;
}

/** Yanıt bekleyen konuşmanın etiketi; yeni gelmişse "Yeni". */
export function awaitingLabel(sinceUtc: string | null | undefined, now: Date): string {
    return waitingMinutes(sinceUtc, now) < 1 ? 'Yeni' : `${waitingLabel(sinceUtc, now)} bekliyor`;
}

export function isLongWait(sinceUtc: string | null | undefined, now: Date): boolean {
    return waitingMinutes(sinceUtc, now) >= LONG_WAIT_MINUTES;
}

/** Sayfa başlığının yanı: "3 konuşma yanıt bekliyor · en uzun 38 dk". */
export function awaitingHeadline(count: number, oldestUtc: string | null, now: Date): string {
    return count > 0 ? `${count} konuşma yanıt bekliyor · en uzun ${waitingLabel(oldestUtc, now)}` : 'Yanıt bekleyen yok';
}

/** Bugünse saat, dünse "Dün", daha eskiyse tarih. */
export function messageMoment(utc: string, now: Date): string {
    const day = toIstanbulDateInputValue(utc);
    const today = toIstanbulDateInputValue(now.toISOString());

    if (day === today) {
        return formatUtcIsoAsLocalTimeDisplay(utc);
    }

    return day === addGregorianDaysToYmd(today, -1) ? 'Dün' : formatUtcIsoAsLocalDateDisplay(utc);
}

export interface ConversationDayGroup {
    /** `yyyy-MM-dd` (İstanbul). */
    readonly key: string;
    readonly label: string;
    readonly entries: ConversationEntry[];
}

/** Kayıtlar sırası korunarak İstanbul gününe bölünür: "Dün", "Bugün", "3 Aralık Perşembe". */
export function groupEntriesByDay(entries: readonly ConversationEntry[], now: Date): ConversationDayGroup[] {
    const today = toIstanbulDateInputValue(now.toISOString());
    const yesterday = addGregorianDaysToYmd(today, -1);
    const groups: ConversationDayGroup[] = [];

    for (const entry of entries) {
        const key = toIstanbulDateInputValue(entry.createdAtUtc);
        const last = groups.at(-1);

        if (last?.key === key) {
            last.entries.push(entry);
            continue;
        }

        const label = key === today ? 'Bugün' : key === yesterday ? 'Dün' : (key.slice(0, 4) === today.slice(0, 4) ? DAY_HEADER : DAY_HEADER_YEAR).format(new Date(`${key}T00:00:00Z`));

        groups.push({ key, label, entries: [entry] });
    }

    return groups;
}

export function isMessage(entry: Pick<ConversationEntry, 'kind'>): boolean {
    return entry.kind === 'OwnerMessage' || entry.kind === 'ClinicMessage';
}

/** "sabah 09:00’dan sonra" (açılış bugün ya da yarın), daha uzaksa "28.12.2026 09:00’dan sonra"; açılış bilinmiyorsa "klinik açılınca". */
export function reopeningPhrase(opensAtUtc: string | null, askedAtUtc: string): string {
    if (!opensAtUtc) {
        return 'klinik açılınca';
    }

    const time = formatUtcIsoAsLocalTimeDisplay(opensAtUtc);
    const askedOn = toIstanbulDateInputValue(askedAtUtc);
    const opensOn = toIstanbulDateInputValue(opensAtUtc);
    const near = opensOn === askedOn || opensOn === addGregorianDaysToYmd(askedOn, 1);
    const when = near ? (Number(time.slice(0, 2)) < 12 ? `sabah ${time}` : `saat ${time}`) : `${formatUtcIsoAsLocalDateDisplay(opensAtUtc)} ${time}`;

    return `${when}’${fromSuffix(time)} sonra`;
}

/** Saatin okunuşuna göre ayrılma eki: 09:00’dan, 08:00’den, 10:30’dan. */
function fromSuffix(time: string): string {
    const [hour, minute] = time.split(':').map(Number);
    const spoken = minute || hour;
    // Son okunan sözcüğün son ünlüsü ve ünsüzü: birler basamağı 0 ise onlar basamağı okunur.
    const ones: Record<number, string> = { 1: 'den', 2: 'den', 3: 'ten', 4: 'ten', 5: 'ten', 6: 'dan', 7: 'den', 8: 'den', 9: 'dan' };
    const tens: Record<number, string> = { 0: 'dan', 10: 'dan', 20: 'den', 30: 'dan', 40: 'tan', 50: 'den' };

    return spoken % 10 ? ones[spoken % 10] : tens[spoken];
}

export interface ConversationEventView {
    readonly icon: string;
    readonly text: string;
}

/** Olay satırının simgesi ve cümlesi (mesaj dışındaki kayıtlar). */
export function conversationEventView(entry: ConversationEntry): ConversationEventView {
    const actor = entry.authorName ?? 'Klinik';
    const time = formatUtcIsoAsLocalTimeDisplay(entry.createdAtUtc);

    switch (entry.kind) {
        case 'Assigned':
            // Alıcı boşsa yazan konuşmayı kendisi üstlenmiştir (sözleşme §3).
            return { icon: 'pi pi-user', text: `${actor} ${entry.targetName ? `devretti: ${entry.targetName}` : 'üstlendi'} · ${time}` };
        case 'Closed':
            return { icon: 'pi pi-check', text: `${actor} konuşmayı kapattı · ${time}` };
        case 'Reopened':
            // Yazan boşsa hasta sahibi kapanmış konuşmaya yazmıştır.
            return { icon: 'pi pi-undo', text: entry.authorName ? `${entry.authorName} konuşmayı yeniden açtı · ${time}` : `Hasta sahibi yazdı, konuşma yeniden açıldı · ${time}` };
        case 'PetLinked':
            return { icon: 'pi pi-link', text: `${actor} hastayı bağladı: ${entry.targetName ?? '—'} · ${time}` };
        case 'FollowUpCreated':
            return { icon: 'pi pi-phone', text: `${actor} tekrar arama günü yazdı: ${formatUtcIsoAsLocalDateDisplay(entry.eventAtUtc)} · ${time}` };
        case 'AfterHoursNotice':
            return { icon: 'pi pi-moon', text: `Klinik kapalıydı. Hasta sahibine “${reopeningPhrase(entry.eventAtUtc, entry.createdAtUtc)} yanıtlanır, acil durumda arayın” notu gösterildi.` };
        default:
            return { icon: 'pi pi-info-circle', text: time };
    }
}

/** Liste önizlemesi: metin yoksa ek sayısı; klinik yazdıysa "Yanıt: …". */
export function conversationPreview(c: Pick<ConversationListItem, 'lastMessageText' | 'lastMessageFromOwner' | 'lastMessageAttachmentCount'>): string {
    const text = c.lastMessageText?.trim() || (c.lastMessageAttachmentCount > 1 ? `${c.lastMessageAttachmentCount} dosya` : 'Dosya gönderildi');

    return c.lastMessageFromOwner ? text : `Yanıt: ${text}`;
}

/** Yeni gelen son sayfa, daha önce yüklenmiş eski kayıtların ardına eklenir (aynı sıra numarası bir kez). */
export function mergeEntries(earlier: readonly ConversationEntry[], latest: readonly ConversationEntry[]): ConversationEntry[] {
    const first = latest[0]?.sequence ?? Number.POSITIVE_INFINITY;

    return [...earlier.filter((e) => e.sequence < first), ...latest];
}

/** Mesajlaşmaya özgü hata kodları (sözleşme "Hatalar"); doğrulama iletisi sunucudan gelir. */
export const MESSAGING_PROBLEM_MESSAGES: ProblemMessages = {
    'Messaging.NotFound': 'Konuşma bulunamadı ya da bu kliniğe ait değil.',
    'Messaging.Disabled': 'Mesajlaşma bu klinikte kapalı.',
    'Messaging.ClientNotOnPortal': 'Müşterinin açık portal erişimi yok; önce müşteri kartından portala davet edin.',
    'Messaging.ConversationClosed': 'Konuşma kapatılmış; yazmak için önce geri açın.',
    'Messaging.NewMessageArrived': 'Bu sırada yeni mesaj geldi. Okuyup yeniden kapatabilirsiniz.',
    'Messaging.AnotherConversationOpen': 'Bu müşterinin aynı hasta için açık bir konuşması var.',
    'Messaging.PetAlreadyLinked': 'Konuşmaya hasta zaten bağlanmış.',
    'Messaging.RequestIdConflict': 'Mesaj gönderilemedi; sayfayı yenileyip yeniden deneyin.',
    'Messaging.ConcurrencyConflict': 'Konuşma bu sırada değişti; yeniden deneyin.',
    'Messaging.ClinicScopeRequired': 'Mesajlar için aktif klinik seçili olmalı.'
};
