import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';
import type {
    WhatsAppConnectionDto,
    WhatsAppMessageKind,
    WhatsAppMessageStatus,
    WhatsAppTemplateStatus
} from '@/app/entities/whatsapp/models/whatsapp.model';

/** WhatsApp ekranlarının Türkçe etiketleri — tek yer (ADR-057). */

const MESSAGE_STATUS: Record<WhatsAppMessageStatus, { label: string; severity: StatusTagSeverity }> = {
    Pending: { label: 'Bekliyor', severity: 'secondary' },
    Sending: { label: 'Gönderiliyor', severity: 'info' },
    Accepted: { label: "Meta'ya iletildi", severity: 'info' },
    Sent: { label: 'Gönderildi', severity: 'info' },
    Delivered: { label: 'Teslim edildi', severity: 'success' },
    Read: { label: 'Okundu', severity: 'success' },
    Failed: { label: 'Gönderilemedi', severity: 'danger' },
    Skipped: { label: 'Atlandı', severity: 'warn' }
};

const KIND: Record<WhatsAppMessageKind, string> = {
    AppointmentReminder: 'Randevu hatırlatması',
    VaccinationReminder: 'Aşı hatırlatması',
    Test: 'Deneme iletisi'
};

const TEMPLATE_STATUS: Record<string, { label: string; severity: StatusTagSeverity }> = {
    APPROVED: { label: 'Onaylandı', severity: 'success' },
    PENDING: { label: 'Meta onayı bekliyor', severity: 'info' },
    REJECTED: { label: 'Reddedildi', severity: 'danger' },
    PAUSED: { label: 'Duraklatıldı', severity: 'warn' },
    DISABLED: { label: 'Kapatıldı', severity: 'danger' },
    NOT_FOUND: { label: "Meta'da yok", severity: 'secondary' }
};

export const WHATSAPP_MESSAGE_STATUSES: WhatsAppMessageStatus[] = ['Pending', 'Accepted', 'Sent', 'Delivered', 'Read', 'Failed', 'Skipped'];

export function whatsAppMessageStatusLabel(status: WhatsAppMessageStatus): string {
    return MESSAGE_STATUS[status]?.label ?? status;
}

export function whatsAppMessageStatusSeverity(status: WhatsAppMessageStatus): StatusTagSeverity {
    return MESSAGE_STATUS[status]?.severity ?? 'secondary';
}

export function whatsAppMessageKindLabel(kind: WhatsAppMessageKind): string {
    return KIND[kind] ?? kind;
}

export function whatsAppTemplateStatusLabel(status: WhatsAppTemplateStatus): string {
    return TEMPLATE_STATUS[status]?.label ?? status;
}

export function whatsAppTemplateStatusSeverity(status: WhatsAppTemplateStatus): StatusTagSeverity {
    return TEMPLATE_STATUS[status]?.severity ?? 'secondary';
}

/** Kartın durum etiketi: bağlı ama sınama ya da hesap engeli varsa "Sorunlu". */
export function whatsAppConnectionStatus(c: WhatsAppConnectionDto): { label: string; severity: StatusTagSeverity } {
    switch (c.status) {
        case 'Connected':
            return c.lastVerificationOk === false || c.sendingBlockedReason ? { label: 'Sorunlu', severity: 'warn' } : { label: 'Bağlı', severity: 'success' };
        case 'ReauthorizationRequired':
            return { label: 'Yeniden bağlanmalı', severity: 'warn' };
        default:
            return { label: 'Bağlı değil', severity: 'secondary' };
    }
}

/** Meta kalite puanı (GREEN, YELLOW, RED). */
export function whatsAppQualityLabel(rating: string | null): string {
    switch (rating?.toUpperCase()) {
        case 'GREEN':
            return 'Yüksek';
        case 'YELLOW':
            return 'Orta';
        case 'RED':
            return 'Düşük';
        default:
            return rating ?? '—';
    }
}
