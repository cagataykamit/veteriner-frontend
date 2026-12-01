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

export interface TenantAccountListItemDto {
    id: string;
    name: string;
    status: TenantAccountStatus;
    createdAtUtc: string;
    closedAtUtc: string | null;
    openDeletionStatus: 'PendingApproval' | 'Approved' | null;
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
}

/** Sunucudaki süreler (TenantDeletionPolicy); metinlerde gösterilir, karar sunucudadır. */
export const TENANT_CLOSED_DAYS_BEFORE_DELETION = 30;
export const TENANT_INACTIVITY_DAYS = 30;
export const TENANT_REASON_MIN_LENGTH = 10;
export const TENANT_REASON_MAX_LENGTH = 500;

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
