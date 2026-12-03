/**
 * Hasta sahibi portalı klinik tarafı (PORTAL-009/010; Veteriner `docs/PORTAL_API_CONTRACT.md` §11.2, §12, §13).
 * Enum alanları metin döner; ekranda etiketlenir. Saatler UTC ISO.
 */

/** Yanıt notu sınırı (§11: `ResponseNote nvarchar(2000)`); kapanışta zorunlu, sahibe e-postayla gider. */
export const DATA_REQUEST_RESPONSE_NOTE_MAX = 2000;

export type DataRequestType = 'Access' | 'Rectification' | 'Erasure' | 'Objection' | 'Other';
export type DataRequestStatus = 'Open' | 'InProgress' | 'Completed' | 'Rejected' | 'Cancelled';
/** Personelin verebileceği durumlar (§11.2). */
export type DataRequestStaffStatus = Extract<DataRequestStatus, 'InProgress' | 'Completed' | 'Rejected'>;

/** `StaffDataRequestDto` (§11.2). */
export interface StaffDataRequestVm {
    id: string;
    clinicId: string;
    clinicName: string;
    clientId: string;
    clientName: string;
    type: DataRequestType;
    status: DataRequestStatus;
    message: string;
    createdAtUtc: string;
    dueAtUtc: string;
    isOverdue: boolean;
    handledByUserId: string | null;
    handledAtUtc: string | null;
    responseNote: string | null;
}

export interface DataRequestListQuery {
    status: DataRequestStatus | null;
    page: number;
    pageSize: number;
}

export interface DataRequestPageVm {
    items: StaffDataRequestVm[];
    totalItems: number;
    page: number;
    pageSize: number;
}

/** Menü rozeti: açık = `Open` + `InProgress`. */
export interface PortalInboxSummaryVm {
    openDataRequestCount: number;
    overdueDataRequestCount: number;
}

/** `GET/PUT clinics/{id}/portal-settings` (§12): kayıt yoksa açık. */
export interface ClinicPortalSettingsVm {
    clinicId: string;
    isEnabled: boolean;
    updatedAtUtc: string | null;
    activeLinkCount: number;
    pendingInviteCount: number;
}

/** `GET clinics/{id}/portal-invites/availability` (§4.5): paket ve klinik portal ayarı davete izin veriyor mu. */
export interface ClinicPortalInviteAvailabilityVm {
    clinicId: string;
    canInvite: boolean;
    blockedCode: string | null;
}

/**
 * Toplu davette atlananlar, nedene göre (her müşteri ilk uymadığı kurala sayılır). `previouslyInvited`: daha önce davet edilmiş (bekleyen,
 * süresi dolmuş, iptal) ya da portala bağlanmış; toplu davet yalnız hiç davet almamış müşteriye gider.
 */
export interface BulkPortalInviteSkippedVm {
    emailMissing: number;
    kvkkDeclined: number;
    previouslyInvited: number;
}

/** `GET clinics/{id}/portal-invites/bulk-preview` (§4.5). */
export interface BulkPortalInvitePreviewVm {
    clinicId: string;
    eligibleCount: number;
    skipped: BulkPortalInviteSkippedVm;
    maxPerRequest: number;
}

/** `POST clinics/{id}/portal-invites/bulk` (§4.5): `remainingCount` > 0 ise istek yeniden çağrılınca kalanlar gider. */
export interface BulkPortalInviteResultVm {
    clinicId: string;
    sentCount: number;
    remainingCount: number;
    skipped: BulkPortalInviteSkippedVm;
}

export type OwnerNotificationChannel = 'Email' | 'Push' | 'WhatsAppLink';
export type OwnerNotificationChannelMode = 'Always' | 'Preference' | 'StaffManual' | 'NotConfigured' | 'Disabled';
export type OwnerNotificationCategory = 'Transactional' | 'Reminder' | 'Marketing';

/** `GET portal-notification-rules` satırı (§13): tür × kanal; salt okunur. */
export interface OwnerNotificationRuleVm {
    type: string;
    category: OwnerNotificationCategory;
    channels: { channel: OwnerNotificationChannel; mode: OwnerNotificationChannelMode }[];
}

/** Hasta sahibiyle paylaşılabilen sonuç türü; panel uç kökü (`lab-results` / `imaging-records`) buna göre seçilir. */
export type OwnerResultShareKind = 'lab' | 'imaging';

/**
 * `GET|PUT|DELETE …/{id}/owner-share` (§15.2). `canShare` false ise `shareBlockedCode` nedeni söyler (`OwnerResultShares.NotFinal`,
 * `Subscriptions.FeatureNotInPlan`); paylaşılmış kayıt sonradan iptal edilirse `isShared` true, `canShare` false gelir (yalnız kaldırılır).
 */
export interface OwnerResultShareVm {
    isShared: boolean;
    ownerNote: string | null;
    sharedAtUtc: string | null;
    canShare: boolean;
    shareBlockedCode: string | null;
    ownerPortalLinked: boolean;
}
