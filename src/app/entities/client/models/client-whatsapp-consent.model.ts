/**
 * Müşteri WhatsApp hatırlatma izni (ADR-057 K7) — backend `docs/WHATSAPP_API_CONTRACT.md` §8. WhatsApp hatırlatması yalnız izni olan
 * müşteriye gider; "Hatırlatma istemiyor" her kanalda önce gelir.
 */

export type ClientWhatsAppConsentSource = 'Staff' | 'BulkDeclaration' | 'Portal' | 'Reply';

/** `GET /clients/{id}` içindeki `whatsAppConsent`. */
export interface ClientWhatsAppConsentDto {
    allowed: boolean;
    changedAtUtc: string | null;
    changedByUserId: string | null;
    changedByName: string | null;
    source: ClientWhatsAppConsentSource | null;
}

export interface ClientWhatsAppConsentVm {
    allowed: boolean;
    changedAtUtc: string | null;
    changedByName: string | null;
    source: ClientWhatsAppConsentSource | null;
}

/** `GET /clients/whatsapp-consent` satırı (§8.2). */
export interface ClientWhatsAppConsentListItemDto {
    id: string;
    fullName: string;
    phone: string | null;
    /** Geçerli Türkiye cep numarası; WhatsApp hatırlatması yalnız buna gider. */
    hasMobilePhone: boolean;
    preferredContactChannel: string;
    remindersOptedOut: boolean;
    whatsAppRemindersAllowed: boolean;
    whatsAppConsentChangedAtUtc: string | null;
    whatsAppConsentSource: ClientWhatsAppConsentSource | null;
}

export interface ClientWhatsAppConsentPage {
    items: ClientWhatsAppConsentListItemDto[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

export interface ClientWhatsAppConsentListQuery {
    page: number;
    pageSize: number;
    search?: string;
    /** `null`/yok = hepsi. */
    allowed?: boolean | null;
    preferredWhatsAppOnly?: boolean;
}

/** `POST /clients/whatsapp-consent/bulk` yanıtı (§8.3). */
export interface ClientWhatsAppConsentBulkResult {
    requested: number;
    changed: number;
    skipped: number;
}

/** Toplu işaretlemede gösterilen ve onaylanan beyan; backend `ClientWhatsAppConsentDeclaration.Text` ile aynı. */
export const CLIENT_WHATSAPP_CONSENT_DECLARATION = 'Bu müşterilerden WhatsApp ile hatırlatma izni aldığımızı beyan ederiz.';

/** Bir istekte en çok işaretlenebilen müşteri (§8.3). */
export const CLIENT_WHATSAPP_CONSENT_MAX_PER_REQUEST = 200;

const SOURCE_LABELS: Record<ClientWhatsAppConsentSource, string> = {
    Staff: 'personel',
    BulkDeclaration: 'toplu beyan',
    Portal: 'hasta sahibi, portal',
    Reply: 'hasta sahibi, WhatsApp yanıtı'
};

export function clientWhatsAppConsentSourceLabel(source: ClientWhatsAppConsentSource | null | undefined): string | null {
    return source ? (SOURCE_LABELS[source] ?? null) : null;
}

export function mapClientWhatsAppConsentDtoToVm(dto: ClientWhatsAppConsentDto | null | undefined): ClientWhatsAppConsentVm {
    return {
        allowed: dto?.allowed === true,
        changedAtUtc: dto?.changedAtUtc ?? null,
        changedByName: dto?.changedByName?.trim() || null,
        source: dto?.source ?? null
    };
}
