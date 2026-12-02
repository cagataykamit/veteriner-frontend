import type { ParamMap } from '@angular/router';
import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';

/** Veteriner `docs/TENANT_CLOSURE_AND_DELETION_API_CONTRACT.md` (ADR-058). */
export type TenantAccountStatus = 'Active' | 'Closed';
export type TenantDeletionStatus = 'PendingApproval' | 'Approved' | 'Cancelled' | 'Completed';
export type TenantDeletionBlocker = 'Protected' | 'NotClosed' | 'ClosedTooRecently' | 'RecentActivity' | 'RequestAlreadyOpen';
export type TenantDeletionApprovalBlocker = 'SecondApproverRequired' | 'ApprovalTooEarly';

export interface TenantAccountPage<T> {
    items: T[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
}

/** Liste ana filtresi (§9.2); açık hesaplar varsayılandır. */
export type TenantAccountScope = 'Open' | 'Closed' | 'All';

/** Abonelik durumu (§9.1): ücretli = doğrulanmış tahsilat; tahsilatsız etkin abonelik `Complimentary`. */
export type TenantSubscriptionState = 'Trial' | 'Paid' | 'Complimentary' | 'Expired';

export interface TenantAccountOwnerDto {
    name: string | null;
    email: string | null;
}

export interface TenantAccountListItemDto {
    id: string;
    name: string;
    status: TenantAccountStatus;
    createdAtUtc: string;
    closedAtUtc: string | null;
    /** Kapalı hesapta kalıcı silme talebinin en erken açılabileceği an (kapanış + 30 gün). */
    deletionRequestableAtUtc: string | null;
    openDeletionStatus: 'PendingApproval' | 'Approved' | null;
    accountState: TenantSubscriptionState;
    isInternal: boolean;
    planCode: string | null;
    trialEndsAtUtc: string | null;
    owner: TenantAccountOwnerDto | null;
    phone: string | null;
    city: string | null;
    discountCode: string | null;
    exampleClinicLoaded: boolean;
    lastActivityAtUtc: string | null;
}

export interface TenantAccountListDto extends TenantAccountPage<TenantAccountListItemDto> {
    counts: { open: number; closed: number };
}

export interface TenantAccountFilter {
    status: TenantAccountScope;
    state: TenantSubscriptionState | null;
    excludeInternal: boolean;
    search: string;
}

export interface TenantAccountRegistrationDto {
    accountState: TenantSubscriptionState;
    planCode: string | null;
    trialStartsAtUtc: string | null;
    trialEndsAtUtc: string | null;
    firstPaidCollectionAtUtc: string | null;
    owner: TenantAccountOwnerDto | null;
    phone: string | null;
    city: string | null;
    taxIdentityMasked: string | null;
    hasTaxIdentity: boolean;
    discountCode: string | null;
    exampleClinic: { loadedAtUtc: string | null; present: boolean };
    activation: { firstActionAtUtc: string | null; firstActionKind: string | null; activated: boolean; quick: boolean; converted: boolean };
}

export interface TenantDeletionRequestDto {
    id: string;
    tenantId: string;
    tenantName: string;
    status: TenantDeletionStatus;
    reason: string;
    requestedAtUtc: string;
    requestedByName: string;
    tenantClosedAtUtc: string;
    approval: { approvedAtUtc: string; approvedByName: string; mode: 'SecondAdmin' | 'SoleAdminAfterWait'; expiresAtUtc: string; isExpired: boolean } | null;
    approvalRule: { canApprove: boolean; blocker: TenantDeletionApprovalBlocker | null; earliestAtUtc: string | null } | null;
    cancellation: { cancelledAtUtc: string; cancelledByName: string; reason: string | null } | null;
    backup: { takenAtUtc: string; directory: string | null } | null;
    completion: { completedAtUtc: string; completedByName: string; deletedRowCount: number } | null;
    executeCommand: string | null;
}

export interface TenantAccountDetailDto {
    id: string;
    name: string;
    status: TenantAccountStatus;
    createdAtUtc: string;
    closure: { closedAtUtc: string; closedByName: string | null; reason: string | null } | null;
    lastActivityAtUtc: string | null;
    memberCount: number;
    clinicCount: number;
    deletionEligibility: { canRequest: boolean; blockers: TenantDeletionBlocker[]; earliestRequestAtUtc: string | null };
    openRequest: TenantDeletionRequestDto | null;
    history: TenantDeletionRequestDto[];
    registration: TenantAccountRegistrationDto | null;
    isInternal: boolean;
}

/** Sunucudaki süreler (TenantDeletionPolicy); metinlerde gösterilir, karar sunucudadır. */
export const TENANT_CLOSED_DAYS_BEFORE_DELETION = 30;
export const TENANT_INACTIVITY_DAYS = 30;
export const TENANT_REASON_MIN_LENGTH = 10;
export const TENANT_REASON_MAX_LENGTH = 500;

export const DEFAULT_TENANT_ACCOUNT_FILTER: TenantAccountFilter = { status: 'Open', state: null, excludeInternal: false, search: '' };

const SCOPES: readonly TenantAccountScope[] = ['Open', 'Closed', 'All'];
const STATES: readonly TenantSubscriptionState[] = ['Trial', 'Paid', 'Complimentary', 'Expired'];

/** Adres çubuğundaki filtre (`?status=Closed&state=Paid&internal=exclude&search=…`); bilinmeyen değer varsayılana döner. */
export function readTenantAccountFilter(params: ParamMap): TenantAccountFilter {
    const status = params.get('status') as TenantAccountScope | null;
    const state = params.get('state') as TenantSubscriptionState | null;

    return {
        status: status && SCOPES.includes(status) ? status : DEFAULT_TENANT_ACCOUNT_FILTER.status,
        state: state && STATES.includes(state) ? state : null,
        excludeInternal: params.get('internal') === 'exclude',
        search: params.get('search')?.trim() ?? ''
    };
}

/** Filtrenin adres çubuğu karşılığı; varsayılan değerler adresten silinir (`null`). */
export function tenantAccountFilterQuery(filter: TenantAccountFilter): Record<string, string | null> {
    return {
        status: filter.status === DEFAULT_TENANT_ACCOUNT_FILTER.status ? null : filter.status,
        state: filter.state,
        internal: filter.excludeInternal ? 'exclude' : null,
        search: filter.search.trim() || null
    };
}

export const TENANT_SUBSCRIPTION_STATE_LABELS: Record<TenantSubscriptionState, string> = {
    Trial: 'Denemede',
    Paid: 'Ücretli',
    Complimentary: 'Ücretsiz',
    Expired: 'Süresi doldu'
};

export const TENANT_SUBSCRIPTION_STATE_SEVERITIES: Record<TenantSubscriptionState, StatusTagSeverity> = {
    Trial: 'info',
    Paid: 'success',
    Complimentary: 'secondary',
    Expired: 'warn'
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Kalıcı silme talebine kalan tam gün (yukarı yuvarlanır); süre dolduysa 0. */
export function daysUntilDeletionRequest(deletionRequestableAtUtc: string, now: Date = new Date()): number {
    return Math.max(0, Math.ceil((new Date(deletionRequestableAtUtc).getTime() - now.getTime()) / DAY_MS));
}

export const TENANT_STATUS_LABELS: Record<TenantAccountStatus, string> = { Active: 'Açık', Closed: 'Kapalı' };
export const TENANT_STATUS_SEVERITIES: Record<TenantAccountStatus, StatusTagSeverity> = { Active: 'success', Closed: 'warn' };

export const TENANT_DELETION_STATUS_LABELS: Record<TenantDeletionStatus, string> = {
    PendingApproval: 'Silme onay bekliyor',
    Approved: 'Silme onaylandı',
    Cancelled: 'İptal edildi',
    Completed: 'Silindi'
};

export const TENANT_DELETION_STATUS_SEVERITIES: Record<TenantDeletionStatus, StatusTagSeverity> = {
    PendingApproval: 'warn',
    Approved: 'danger',
    Cancelled: 'secondary',
    Completed: 'contrast'
};

export const TENANT_APPROVAL_MODE_LABELS: Record<'SecondAdmin' | 'SoleAdminAfterWait', string> = {
    SecondAdmin: 'ikinci yönetici onayı',
    SoleAdminAfterWait: 'tek yönetici, 7 gün bekleme sonrası'
};
