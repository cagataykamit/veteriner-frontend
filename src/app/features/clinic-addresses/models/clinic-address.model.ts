import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';

/** Liste filtresi (Veteriner `docs/CLINIC_SITE_API_CONTRACT.md` §4.1). */
export type ClinicAddressState = 'All' | 'Exhausted' | 'Published' | 'Draft';

/** PrimeNG seçim düğmeleri değiştirilebilir dizi bekler; `readonly` derlemede reddedilir. */
export const CLINIC_ADDRESS_STATE_OPTIONS: { label: string; value: ClinicAddressState }[] = [
    { label: 'Tümü', value: 'All' },
    { label: 'Hakkı biten', value: 'Exhausted' },
    { label: 'Yayında', value: 'Published' },
    { label: 'Taslak', value: 'Draft' }
];

/** Ek hak: sunucu 1–3 kabul eder; neden zorunlu, en çok 500 karakter. */
export const CLINIC_ADDRESS_GRANT_OPTIONS = [1, 2, 3] as const;
export const CLINIC_ADDRESS_GRANT_REASON_MAX = 500;

export interface ClinicAddressOwnerDto {
    name: string | null;
    email: string;
}

export interface ClinicAddressListItemDto {
    siteId: string;
    tenantId: string;
    tenantName: string;
    clinicId: string;
    clinicName: string;
    slug: string;
    /** Eski adresler, yeniden eskiye. */
    previousSlugs: string[];
    addressChangesUsed: number;
    addressChangesTotal: number;
    addressChangesGranted: number;
    addressChangesRemaining: number;
    isPublished: boolean;
    isTemporarilyClosed: boolean;
    owner: ClinicAddressOwnerDto | null;
    lastAddressChangeAtUtc: string | null;
    updatedAtUtc: string;
}

export interface ClinicAddressPage {
    items: ClinicAddressListItemDto[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** Hakkı biten: yayınlanmış ve kalan hakkı yok (sunucudaki `Exhausted` filtresiyle aynı). */
export function isAddressRightExhausted(row: ClinicAddressListItemDto): boolean {
    return row.isPublished && row.addressChangesRemaining === 0;
}

export function siteStatus(row: ClinicAddressListItemDto): { label: string; severity: StatusTagSeverity } {
    if (!row.isPublished) {
        return { label: 'Taslak', severity: 'secondary' };
    }

    return row.isTemporarilyClosed ? { label: 'Geçici kapalı', severity: 'warn' } : { label: 'Yayında', severity: 'success' };
}
