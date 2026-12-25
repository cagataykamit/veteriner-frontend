import type { ClientContactChannel, ClientContactNoteDto, ClientContactNoteVm, DueFollowUpDto, DueFollowUpVm } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import type { ProblemMessages } from '@/app/shared/utils/api-error.utils';
import { addGregorianDaysToYmd, toIstanbulDateInputValue } from '@/app/shared/utils/date.utils';

/** Sunucudaki `ClientContactNote.MaxTextLength`. */
export const CLIENT_CONTACT_NOTE_TEXT_MAX = 2000;

/** Yazma alanındaki sıra; "Diğer" en sonda. */
export const CLIENT_CONTACT_CHANNELS: readonly ClientContactChannel[] = ['Phone', 'WhatsApp', 'InPerson', 'Other'];

const CHANNEL_LABELS: Record<ClientContactChannel, string> = {
    Phone: 'Telefon',
    WhatsApp: 'WhatsApp',
    InPerson: 'Yüz yüze',
    Other: 'Diğer'
};

const CHANNEL_ICONS: Record<ClientContactChannel, string> = {
    Phone: 'pi pi-phone',
    WhatsApp: 'pi pi-whatsapp',
    InPerson: 'pi pi-users',
    Other: 'pi pi-pencil'
};

export function clientContactChannelLabel(channel: ClientContactChannel): string {
    return CHANNEL_LABELS[channel];
}

export function clientContactChannelIcon(channel: ClientContactChannel): string {
    return CHANNEL_ICONS[channel];
}

export function toClientContactChannel(value: string | null | undefined): ClientContactChannel {
    return CLIENT_CONTACT_CHANNELS.includes(value as ClientContactChannel) ? (value as ClientContactChannel) : 'Other';
}

export function mapClientContactNoteDtoToVm(dto: ClientContactNoteDto): ClientContactNoteVm {
    return {
        id: dto.id,
        contactedAtUtc: dto.contactedAtUtc,
        channel: toClientContactChannel(dto.channel),
        text: dto.text ?? '',
        petId: dto.petId ?? null,
        petName: dto.petName?.trim() || null,
        followUpOn: dto.followUpOn || null,
        followUpDoneAtUtc: dto.followUpDoneAtUtc || null,
        followUpDoneByName: dto.followUpDoneByName?.trim() || null,
        createdByName: dto.createdByName?.trim() || null,
        edited: !!dto.updatedAtUtc,
        canEdit: dto.canEdit === true
    };
}

export function mapDueFollowUpDtoToVm(dto: DueFollowUpDto): DueFollowUpVm {
    return {
        noteId: dto.noteId,
        clientId: dto.clientId,
        clientName: dto.clientName,
        clientPhone: dto.clientPhone?.trim() || null,
        petName: dto.petName?.trim() || null,
        channel: toClientContactChannel(dto.channel),
        text: dto.text ?? '',
        followUpOn: dto.followUpOn,
        createdByName: dto.createdByName?.trim() || null
    };
}

/** "Tekrar ara" hâlâ açık: günü var, "Arandı" ile kapatılmamış. */
export function hasOpenFollowUp(note: Pick<ClientContactNoteVm, 'followUpOn' | 'followUpDoneAtUtc'>): boolean {
    return !!note.followUpOn && !note.followUpDoneAtUtc;
}

/** Bugünün İstanbul günü (`yyyy-MM-dd`). */
export function istanbulTodayYmd(now: Date = new Date()): string {
    return toIstanbulDateInputValue(now.toISOString());
}

/** "Tekrar ara" hızlı seçimleri: bugünden gün farkı. */
export const FOLLOW_UP_QUICK_OPTIONS: readonly { readonly days: number; readonly label: string }[] = [
    { days: 0, label: 'Bugün' },
    { days: 1, label: 'Yarın' },
    { days: 3, label: '3 gün' },
    { days: 7, label: '1 hafta' }
];

export function followUpYmd(days: number, now: Date = new Date()): string {
    return addGregorianDaysToYmd(istanbulTodayYmd(now), days) ?? istanbulTodayYmd(now);
}

/** Günü gelmiş (bugün ya da geçmiş) "tekrar ara". `yyyy-MM-dd` dizgeleri sözlük sırasıyla karşılaştırılır. */
export function isFollowUpDue(followUpOn: string | null, now: Date = new Date()): boolean {
    return !!followUpOn && followUpOn <= istanbulTodayYmd(now);
}

const DAY_MONTH = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const DAY_HEADER = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', weekday: 'long' });
const DAY_HEADER_YEAR = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });

function ymdToUtcDate(ymd: string): Date {
    return new Date(`${ymd}T00:00:00Z`);
}

/** "Tekrar ara" etiketi: Bugün / Yarın / Dün ya da "12 Ara". */
export function followUpLabel(followUpOn: string, now: Date = new Date()): string {
    const today = istanbulTodayYmd(now);

    if (followUpOn === today) {
        return 'Bugün';
    }

    if (followUpOn === addGregorianDaysToYmd(today, 1)) {
        return 'Yarın';
    }

    if (followUpOn === addGregorianDaysToYmd(today, -1)) {
        return 'Dün';
    }

    return DAY_MONTH.format(ymdToUtcDate(followUpOn));
}

export interface ClientContactNoteDayGroup<T extends Pick<ClientContactNoteVm, 'contactedAtUtc'> = ClientContactNoteVm> {
    /** `yyyy-MM-dd` (İstanbul). */
    key: string;
    /** "Bugün", "Dün" ya da "3 Aralık Perşembe" (başka yıl ise yıl da). */
    label: string;
    notes: T[];
}

/** Sunucu sırası (yeniden eskiye) korunarak görüşme gününe (İstanbul) bölünür. */
export function groupClientContactNotesByDay<T extends Pick<ClientContactNoteVm, 'contactedAtUtc'>>(notes: readonly T[], now: Date = new Date()): ClientContactNoteDayGroup<T>[] {
    const today = istanbulTodayYmd(now);
    const yesterday = addGregorianDaysToYmd(today, -1);
    const groups: ClientContactNoteDayGroup<T>[] = [];

    for (const note of notes) {
        const key = toIstanbulDateInputValue(note.contactedAtUtc);
        const last = groups[groups.length - 1];

        if (last?.key === key) {
            last.notes.push(note);
            continue;
        }

        const label = key === today ? 'Bugün' : key === yesterday ? 'Dün' : (key.slice(0, 4) === today.slice(0, 4) ? DAY_HEADER : DAY_HEADER_YEAR).format(ymdToUtcDate(key));

        groups.push({ key, label, notes: [note] });
    }

    return groups;
}

/** Görüşme notuna özgü hata kodları (sözleşme §3); doğrulama iletisi sunucudan gelir. */
export const CLIENT_CONTACT_NOTE_PROBLEM_MESSAGES: ProblemMessages = {
    'ClientContactNotes.NotFound': 'Görüşme notu bulunamadı ya da silinmiş.',
    'ClientContactNotes.EditForbidden': 'Başkasının yazdığı görüşme notunu değiştirme yetkiniz yok.',
    'ClientContactNotes.FollowUpAlreadyDone': 'Bu not az önce arandı olarak işaretlenmiş.',
    'ClientContactNotes.NoFollowUp': 'Bu notta tekrar arama günü yok.',
    'Visits.OpenItemsForbidden': 'Tekrar aranacaklar listesi için müşteri okuma izni gerekir.',
    'ClientContactNotes.ClinicScopeRequired': 'Görüşme notu yazmak için aktif klinik seçili olmalı.',
    'Clients.Deleted': 'Müşteri silinmiş; görüşme notu yazılamaz ya da değiştirilemez.',
    'Clients.WalkInReadOnly': 'Peşin müşteriye görüşme notu yazılamaz.'
};
