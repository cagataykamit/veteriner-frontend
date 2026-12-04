import type { DeviceBridgeConnection, DeviceBridgeDto, DeviceBridgeListenerVm, DeviceBridgeVm } from '@/app/entities/device/models/device.model';

function text(v: unknown): string | null {
    return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** Köprünün bildirdiği `listeners` JSON'u (sözleşme §4.1); dizi değilse ya da türü olmayan öğe atlanır, sunucu bu alanı yorumlamaz. */
export function parseDeviceBridgeListeners(raw: unknown): DeviceBridgeListenerVm[] {
    if (!Array.isArray(raw)) {
        return [];
    }

    return raw.flatMap((item: unknown) => {
        if (!item || typeof item !== 'object') {
            return [];
        }

        const o = item as Record<string, unknown>;
        const kind = text(o['kind']);

        return kind
            ? [{ kind, port: typeof o['port'] === 'number' ? o['port'] : null, deviceName: text(o['deviceName']), status: text(o['status']), aeTitle: text(o['aeTitle']), mode: text(o['mode']) }]
            : [];
    });
}

export function deviceBridgeConnection(dto: Pick<DeviceBridgeDto, 'isOnline' | 'lastSeenAtUtc'>): DeviceBridgeConnection {
    if (dto.isOnline) {
        return 'online';
    }

    return dto.lastSeenAtUtc ? 'offline' : 'never';
}

export function toDeviceBridgeVm(dto: DeviceBridgeDto): DeviceBridgeVm {
    return { ...dto, connection: deviceBridgeConnection(dto), listeners: parseDeviceBridgeListeners(dto.listeners) };
}
