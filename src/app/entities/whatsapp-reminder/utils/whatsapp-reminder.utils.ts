import type { WhatsAppReminderAutoSentDto, WhatsAppReminderBlock, WhatsAppReminderSentDto } from '@/app/entities/whatsapp-reminder/models/whatsapp-reminder.model';
import { whatsAppMessageStatusLabel } from '@/app/entities/whatsapp/utils/whatsapp-labels';
import type { ProblemMessages } from '@/app/shared/utils/api-error.utils';
import { formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';

/** Pasif düğmenin yanındaki neden (olumlu dil); sunucunun aynı koddaki reddi de bu metinle gösterilir. */
const BLOCK_LABELS: Readonly<Record<WhatsAppReminderBlock, string>> = {
    PhoneMissing: 'Cep telefonu eklenince gönderilebilir',
    RemindersOptedOut: 'Müşteri hatırlatma almamayı seçti',
    AutoSent: 'WhatsApp’tan otomatik gönderildi'
};

export function whatsAppReminderBlockLabel(block: WhatsAppReminderBlock | null | undefined): string | null {
    return block ? BLOCK_LABELS[block] : null;
}

/** Gönderim ucunun ret kodları (Veteriner `docs/WHATSAPP_REMINDERS_API_CONTRACT.md` §3). */
export const WHATSAPP_REMINDER_PROBLEM_MESSAGES: ProblemMessages = {
    'Clients.WhatsAppPhoneInvalid': `${BLOCK_LABELS.PhoneMissing}: müşteri kaydına cep telefonu ekleyin.`,
    'Clients.RemindersOptedOut': `${BLOCK_LABELS.RemindersOptedOut}; WhatsApp hatırlatması gönderilmez.`,
    'Clients.WhatsAppTargetNotFound': 'Bu kayıt artık hatırlatılacak durumda değil (iptal edilmiş ya da tamamlanmış olabilir). Listeyi yenileyin.',
    'Reminders.WhatsAppAutoSent': `${BLOCK_LABELS.AutoSent}; ikinci kez gönderilmez. Listeyi yenileyin.`
};

/**
 * Satırdaki otomatik gönderim bilgisi (ADR-057): "Otomatik gönderildi · saat · durum"; sıradaysa "Otomatik gönderim sırada",
 * başarısızsa neden yazılır (satır elle gönderime açıktır).
 */
export function whatsAppReminderAutoSentText(auto: WhatsAppReminderAutoSentDto | null | undefined): string | null {
    if (!auto) {
        return null;
    }

    const at = formatUtcIsoAsLocalDateTimeDisplay(auto.atUtc);

    if (auto.status === 'Pending' || auto.status === 'Sending') {
        return `Otomatik gönderim sırada · ${at}`;
    }

    if (auto.status === 'Failed') {
        return `Otomatik gönderilemedi · ${at}${auto.errorMessage ? ` · ${auto.errorMessage}` : ''}`;
    }

    return `Otomatik gönderildi · ${at} · ${whatsAppMessageStatusLabel(auto.status).toLocaleLowerCase('tr-TR')}`;
}

/** Satırdaki "gönderildi" bilgisi: kim, ne zaman. */
export function whatsAppReminderSentText(sent: WhatsAppReminderSentDto | null | undefined): string | null {
    return sent ? `Gönderildi · ${sent.sentByName} · ${formatUtcIsoAsLocalDateTimeDisplay(sent.sentAtUtc)}` : null;
}

/**
 * Tıklama anında boş sekme açar (bağlantı sunucudan gelince açılırsa tarayıcı açılır pencere engeline takılabilir); sekmenin
 * kaynak sayfaya erişimi kapatılır. Engellenirse `null`; o zaman bağlantı doğrudan açılmayı dener.
 */
export function openPendingTab(): Window | null {
    const tab = window.open('', '_blank');

    if (tab) {
        tab.opener = null;
    }

    return tab;
}

export function navigatePendingTab(tab: Window | null, url: string): void {
    if (tab && !tab.closed) {
        tab.location.href = url;
    } else {
        window.open(url, '_blank', 'noopener');
    }
}
