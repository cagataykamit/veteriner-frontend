import { deviceBridgeConnection, parseDeviceBridgeListeners } from '@/app/entities/device/data/device-bridge.mapper';

describe('device-bridge.mapper', () => {
    it('dinleyici JSON dizisini okur; türü olmayan ya da nesne olmayan öğeyi atlar', () => {
        const listeners = parseDeviceBridgeListeners([
            { kind: 'dicom-scp', port: 104, aeTitle: 'VETINITY', deviceName: 'Röntgen', status: 'dinliyor' },
            { kind: 'hl7-mllp', port: 2575, mode: 'listen' },
            { port: 5100 },
            'bozuk',
            null
        ]);

        expect(listeners).toEqual([
            { kind: 'dicom-scp', port: 104, deviceName: 'Röntgen', status: 'dinliyor', aeTitle: 'VETINITY', mode: null },
            { kind: 'hl7-mllp', port: 2575, deviceName: null, status: null, aeTitle: null, mode: 'listen' }
        ]);
    });

    it('dizi olmayan dinleyici alanı boş liste olur', () => {
        expect(parseDeviceBridgeListeners(null)).toEqual([]);
        expect(parseDeviceBridgeListeners({ kind: 'dicom-scp' })).toEqual([]);
    });

    it('bağlantı: çevrimiçi, son görülmesi olan kapalı, hiç görülmemiş', () => {
        expect(deviceBridgeConnection({ isOnline: true, lastSeenAtUtc: '2026-12-04T09:00:00Z' })).toBe('online');
        expect(deviceBridgeConnection({ isOnline: false, lastSeenAtUtc: '2026-12-03T15:42:00Z' })).toBe('offline');
        expect(deviceBridgeConnection({ isOnline: false, lastSeenAtUtc: null })).toBe('never');
    });
});
