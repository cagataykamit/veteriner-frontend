import type { ClientPortalAccessDto, ClientPortalInviteDto, ClientPortalLinkDto } from '@/app/entities/client/models/client-portal-access-api.model';

/**
 * Müşteri kartındaki portal durumu (ADR-031 K3): önce aktif bağ, sonra bekleyen davet, sonra kapatılmış bağ; hiçbiri yoksa davet yok.
 * Müşteride en fazla bir aktif bağ olur (sunucu kuralı); liste sırası sunucudan (davetler en yeni önce).
 * `lastInvite`: davet yok durumunda son davetin sonucu (süresi doldu / iptal edildi) bilgi olarak gösterilir.
 */
export type ClientPortalState =
    | { readonly kind: 'linked'; readonly link: ClientPortalLinkDto }
    | { readonly kind: 'pending'; readonly invite: ClientPortalInviteDto }
    | { readonly kind: 'closed'; readonly link: ClientPortalLinkDto }
    | { readonly kind: 'none'; readonly lastInvite: ClientPortalInviteDto | null };

export function clientPortalState(access: ClientPortalAccessDto): ClientPortalState {
    const active = access.links.find((l) => l.status === 'Active');

    if (active) {
        return { kind: 'linked', link: active };
    }

    const pending = access.invites.find((i) => i.status === 'Pending');

    if (pending) {
        return { kind: 'pending', invite: pending };
    }

    const closed = latestClosedLink(access.links);

    if (closed) {
        return { kind: 'closed', link: closed };
    }

    return { kind: 'none', lastInvite: access.invites[0] ?? null };
}

function latestClosedLink(links: ClientPortalLinkDto[]): ClientPortalLinkDto | null {
    return links
        .filter((l) => l.status === 'Closed')
        .reduce<ClientPortalLinkDto | null>((latest, l) => (!latest || (l.closedAtUtc ?? '') > (latest.closedAtUtc ?? '') ? l : latest), null);
}

/** Kapalı bağın başlığı ve tarih etiketi; hasta sahibi hesabını sildiyse (ADR-041 K7) ya da klinik müşteriyi sildiyse (ADR-054 K9) bunu söyler. */
export function clientPortalClosedLabels(link: ClientPortalLinkDto): { readonly title: string; readonly dateLabel: string } {
    switch (link.closeReason) {
        case 'OwnerAccountDeleted':
            return { title: 'Hasta sahibi portal hesabını sildi', dateLabel: 'silinme' };
        case 'ClientDeleted':
            return { title: 'Müşteri silindi; portal erişimi kapandı', dateLabel: 'kapatılma' };
        default:
            return { title: 'Portal erişimi kapalı', dateLabel: 'kapatılma' };
    }
}

/** Davet yok durumundaki son davet notu; bekleyen/kabul edilmiş davet için not yok. */
export function clientPortalLastInviteNote(invite: ClientPortalInviteDto | null): string | null {
    switch (invite?.status) {
        case 'Expired':
            return 'Son davetin süresi doldu; müşteri bağlanmadı.';
        case 'Revoked':
            return 'Son davet iptal edildi.';
        default:
            return null;
    }
}

/** Kimlik kartındaki portal rozeti (tek bakışta durum; ayrıntı ve eylemler "Portal erişimi" kartında). */
export function clientPortalChipLabel(kind: ClientPortalState['kind']): string {
    switch (kind) {
        case 'linked':
            return 'Portal: erişim açık';
        case 'pending':
            return 'Portal: davet bekliyor';
        case 'closed':
            return 'Portal: erişim kapalı';
        default:
            return 'Portal: davet gönderilmedi';
    }
}

/**
 * Kimlik kartı portal rozeti. `invitable`: rozet tıklanınca davet akışı açılır — yalnız davet hiç gönderilmemiş durumda (bekleyen davette
 * yeni davet gitmez, bağlıya hiç gitmez: sunucu kuralı, `PORTAL_API_CONTRACT.md` §3). Gönderilebilir mi, değilse neden, "Portal erişimi" kartının
 * sunucudan okuduğu `canInvite` / `inviteBlockedCode`'dur.
 */
export interface ClientPortalChip {
    readonly label: string;
    readonly invitable: boolean;
}

export function clientPortalChip(kind: ClientPortalState['kind']): ClientPortalChip {
    return { label: clientPortalChipLabel(kind), invitable: kind === 'none' };
}
