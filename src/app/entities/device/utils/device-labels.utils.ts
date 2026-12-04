import { DEVICE_RESULT_KIND_IMAGE, type DeviceBridgeVm, type DeviceResultListItemDto } from '@/app/entities/device/models/device.model';
import { imagingModalityLabel } from '@/app/entities/imaging/utils/imaging.utils';
import type { ImagingModality } from '@/app/entities/imaging/models/imaging.model';
import { formatDateDisplay, formatDateTimeDisplay, formatTimeDisplay } from '@/app/shared/utils/date.utils';
import type { StatusTagSeverity } from '@/app/shared/ui/status-tag/app-status-tag.component';

/** Domain `ImagingModality` sayıları; görüntüleme ekranları adı (`XRay`…) kullanır. */
const MODALITY_BY_CODE: Readonly<Record<number, ImagingModality>> = { 1: 'XRay', 2: 'Ultrasound', 3: 'CT', 4: 'MRI', 5: 'Endoscopy', 6: 'ClinicalPhoto', 99: 'Other' };

const LISTENER_KIND_LABELS: Readonly<Record<string, string>> = {
    'dicom-scp': 'DICOM',
    'hl7-mllp': 'HL7',
    'tcp-raw': 'Ham TCP',
    'http-post': 'HTTP'
};

/** Kapalı köprü için açıklama; koordinatör metni (köprü bilgisayarı yalnız klinik açıkken çalışır). */
export const DEVICE_BRIDGE_OFFLINE_HINT = 'Köprü bilgisayarı kapalıyken cihaz sonuçları gelmez; bilgisayar açılınca hizmet kendiliğinden başlar.';

/** Görüntüde modalite (Röntgen, Ultrason…), labda "Lab". */
export function deviceResultKindLabel(item: Pick<DeviceResultListItemDto, 'kind' | 'imagingModality'>): string {
    if (item.kind !== DEVICE_RESULT_KIND_IMAGE) {
        return 'Lab';
    }

    return item.imagingModality == null ? 'Görüntü' : imagingModalityLabel(MODALITY_BY_CODE[item.imagingModality]);
}

/** Satırın içeriği: test adı ve değer sayısı; görüntüde önizleme durumu. */
export function deviceResultContentText(item: Pick<DeviceResultListItemDto, 'kind' | 'testName' | 'lineCount' | 'isParsed' | 'hasPreview'>): string {
    if (!item.isParsed) {
        return 'Biçim henüz çözülemiyor; yalnız ham saklandı.';
    }

    if (item.kind === DEVICE_RESULT_KIND_IMAGE) {
        return item.hasPreview ? 'Görüntü' : 'Görüntü (önizleme yok)';
    }

    const lines = item.lineCount > 0 ? `${item.lineCount} değer` : 'Değer yok';

    return item.testName?.trim() ? `${item.testName.trim()} · ${lines}` : lines;
}

export function deviceListenerKindLabel(kind: string): string {
    return LISTENER_KIND_LABELS[kind] ?? kind;
}

const LISTENER_STATUS_LABELS: Readonly<Record<string, string>> = {
    listening: 'dinliyor',
    connected: 'cihaza bağlı',
    disconnected: 'cihaza bağlanamadı'
};

/** Köprünün İngilizce bildirdiği durum (sözleşme §4.1): "listening" → "dinliyor", "error: …" → "hata: …"; bilinmeyen olduğu gibi. */
export function deviceListenerStatusLabel(status: string): string {
    if (status.startsWith('error:')) {
        return `hata: ${status.slice('error:'.length).trim()}`;
    }

    return LISTENER_STATUS_LABELS[status] ?? status;
}

/** HL7 kipi: varsayılan "listen" yazılmaz; "connect 192.168.1.20" → "köprü cihaza bağlanır (192.168.1.20)". */
export function deviceListenerModeLabel(mode: string): string | null {
    if (mode === 'listen') {
        return null;
    }

    if (mode.startsWith('connect')) {
        const host = mode.slice('connect'.length).trim();

        return host ? `köprü cihaza bağlanır (${host})` : 'köprü cihaza bağlanır';
    }

    return mode;
}

/** "bugün 18:42"; dün ve daha eskisi için tarih ve saat (İstanbul saatiyle). */
export function deviceBridgeLastSeenText(lastSeenAtUtc: string, now: Date = new Date()): string {
    return formatDateDisplay(lastSeenAtUtc) === formatDateDisplay(now) ? `bugün ${formatTimeDisplay(lastSeenAtUtc)}` : formatDateTimeDisplay(lastSeenAtUtc);
}

export interface DeviceBridgeStatusView {
    readonly label: string;
    readonly severity: StatusTagSeverity;
    /** Etiketin yanında "—" ile yazılan ayrıntı ("son görülme: bugün 18:42"). */
    readonly detail: string | null;
}

/** Köprü durumu etiketi, rengi ve ayrıntısı; iptal edilen köprü bağlantı durumundan önce gelir. */
export function deviceBridgeStatus(bridge: Pick<DeviceBridgeVm, 'isRevoked' | 'connection' | 'lastSeenAtUtc'>, now: Date = new Date()): DeviceBridgeStatusView {
    if (bridge.isRevoked) {
        return { label: 'İptal edildi', severity: 'secondary', detail: null };
    }

    switch (bridge.connection) {
        case 'online':
            return { label: 'Çevrimiçi', severity: 'success', detail: null };
        case 'offline':
            return { label: 'Kapalı', severity: 'warn', detail: `son görülme: ${deviceBridgeLastSeenText(bridge.lastSeenAtUtc!, now)}` };
        default:
            return { label: 'Henüz bağlanmadı', severity: 'secondary', detail: 'kurulumu tamamlayın' };
    }
}
