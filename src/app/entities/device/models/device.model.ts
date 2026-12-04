/**
 * Cihaz entegrasyonu ve klinik köprüsü (ADR-059, `DEVICE_INTEGRATION_API_CONTRACT.md`). Alanlar camelCase; enum'lar sayıdır.
 * Anahtarın gizli kısmı ve özeti hiçbir yanıtta yoktur; açık anahtar yalnız ekleme ve döndürme yanıtında bir kez gelir.
 */

/** Köprü satırı (§3). `listeners` köprünün bildirdiği ham JSON dizidir; sunucu yorumlamaz. */
export interface DeviceBridgeDto {
    readonly id: string;
    readonly clinicId: string;
    readonly name: string;
    readonly keyPrefix: string;
    readonly keyIssuedAtUtc: string;
    readonly createdAtUtc: string;
    readonly isRevoked: boolean;
    readonly revokedAtUtc: string | null;
    /** Son görülme 3 dakika içindeyse `true`. */
    readonly isOnline: boolean;
    readonly lastSeenAtUtc: string | null;
    readonly bridgeVersion: string | null;
    readonly machineName: string | null;
    readonly queueLength: number | null;
    readonly lastError: string | null;
    readonly lastErrorAtUtc: string | null;
    readonly listeners: unknown;
}

export interface DeviceBridgeListDto {
    readonly items: readonly DeviceBridgeDto[];
    readonly maxActivePerClinic: number;
    readonly unmatchedResultCount: number;
    readonly featureEnabled: boolean;
}

/** Ekleme ve anahtar döndürme yanıtı: `plainTextKey` yalnız burada döner. */
export interface DeviceBridgeKeyDto {
    readonly bridge: DeviceBridgeDto;
    readonly plainTextKey: string;
}

/** Köprünün bildirdiği dinleyici; köprü sürümüne göre alanlar eksik olabilir. */
export interface DeviceBridgeListenerVm {
    readonly kind: string;
    readonly port: number | null;
    readonly deviceName: string | null;
    readonly status: string | null;
    readonly aeTitle: string | null;
    readonly mode: string | null;
}

/** Köprü durumu: son 3 dakikada görüldüyse çevrimiçi, daha önce görüldüyse kapalı, hiç görülmediyse kurulum bekliyor. */
export type DeviceBridgeConnection = 'online' | 'offline' | 'never';

export interface DeviceBridgeVm extends Omit<DeviceBridgeDto, 'listeners'> {
    readonly connection: DeviceBridgeConnection;
    readonly listeners: readonly DeviceBridgeListenerVm[];
}

/** 1 Eşleşmedi (kutu), 2 Eşleşti, 3 Yok sayıldı. */
export type DeviceResultStatus = 1 | 2 | 3;
export const DEVICE_RESULT_UNMATCHED: DeviceResultStatus = 1;

/** 1 Lab mesajı (HL7 ya da ham), 2 Görüntü (DICOM). */
export type DeviceResultKind = 1 | 2;
export const DEVICE_RESULT_KIND_LAB: DeviceResultKind = 1;
export const DEVICE_RESULT_KIND_IMAGE: DeviceResultKind = 2;

/** Sayfalı listenin satırı (§5). `imagingModality` Domain `ImagingModality` sayısıdır (1 Röntgen … 99 Diğer). */
export interface DeviceResultListItemDto {
    readonly id: string;
    readonly clinicId: string;
    readonly bridgeId: string;
    readonly bridgeName: string | null;
    readonly kind: DeviceResultKind;
    readonly status: DeviceResultStatus;
    readonly deviceName: string;
    readonly protocol: string;
    readonly receivedAtUtc: string;
    /** `false`: ayrıştırıcısı olmayan cihaz; yalnız ham saklandı, bağlanamaz, yok sayılabilir. */
    readonly isParsed: boolean;
    readonly devicePatientId: string | null;
    readonly devicePatientName: string | null;
    readonly candidateCodes: readonly string[];
    readonly testName: string | null;
    readonly resultAtUtc: string | null;
    readonly lineCount: number;
    readonly imagingModality: number | null;
    readonly hasPreview: boolean;
    readonly petId: string | null;
    readonly petName: string | null;
    readonly labResultId: string | null;
    readonly imagingRecordId: string | null;
    readonly matchCode: string | null;
    readonly matchedAtUtc: string | null;
    readonly matchedAutomatically: boolean;
    readonly dismissedAtUtc: string | null;
    readonly dismissNote: string | null;
}

export interface DeviceResultPagedDto {
    readonly items: readonly DeviceResultListItemDto[];
    readonly page: number;
    readonly pageSize: number;
    readonly totalItems: number;
    readonly totalPages: number;
}

export interface DeviceLabLineDto {
    readonly name: string | null;
    readonly code: string | null;
    readonly value: string | null;
    readonly unit: string | null;
    readonly referenceRange: string | null;
    readonly flag: string | null;
}

/** Ayrıntı: satır, ayrıştırılmış değerler, serbest metin ve iyimser eşzamanlılık sürümü. */
export interface DeviceResultDetailDto {
    readonly summary: DeviceResultListItemDto;
    readonly lines: readonly DeviceLabLineDto[];
    readonly text: string | null;
    readonly rowVersion: string;
}

export interface DeviceResultsQuery {
    readonly status?: DeviceResultStatus;
    readonly petId?: string;
    readonly page: number;
    readonly pageSize: number;
}

/** Cihaz numarası (§6): 6 hane, Luhn denetimli. Hasta numarasında `labResultId` boştur. */
export interface DeviceMatchCodeDto {
    readonly code: string;
    readonly petId: string;
    readonly labResultId: string | null;
    readonly createdAtUtc: string;
}
