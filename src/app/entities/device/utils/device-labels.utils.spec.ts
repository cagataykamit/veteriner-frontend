import {
    deviceBridgeLastSeenText,
    deviceBridgeStatus,
    deviceListenerKindLabel,
    deviceListenerModeLabel,
    deviceListenerStatusLabel,
    deviceResultContentText,
    deviceResultKindLabel
} from '@/app/entities/device/utils/device-labels.utils';

// İstanbul saatiyle 4 Aralık 2026 öğleden sonra.
const NOW = new Date('2026-12-04T14:00:00Z');

describe('device-labels.utils', () => {
    it('son görülme bugünse yalnız saat, dün ve öncesi tarih ve saat (İstanbul saatiyle)', () => {
        expect(deviceBridgeLastSeenText('2026-12-04T15:42:00Z', NOW)).toBe('bugün 18:42');
        expect(deviceBridgeLastSeenText('2026-12-03T15:42:00Z', NOW)).toBe('03.12.2026 18:42');
    });

    it('durum: çevrimiçi yeşil; kapalı uyarı rengi ve son görülme; hiç bağlanmamış kurulum ister; iptal önce gelir', () => {
        expect(deviceBridgeStatus({ isRevoked: false, connection: 'online', lastSeenAtUtc: '2026-12-04T13:59:00Z' }, NOW)).toEqual({ label: 'Çevrimiçi', severity: 'success', detail: null });
        expect(deviceBridgeStatus({ isRevoked: false, connection: 'offline', lastSeenAtUtc: '2026-12-04T15:42:00Z' }, NOW)).toEqual({ label: 'Kapalı', severity: 'warn', detail: 'son görülme: bugün 18:42' });
        expect(deviceBridgeStatus({ isRevoked: false, connection: 'never', lastSeenAtUtc: null }, NOW)).toEqual({ label: 'Henüz bağlanmadı', severity: 'secondary', detail: 'kurulumu tamamlayın' });
        expect(deviceBridgeStatus({ isRevoked: true, connection: 'online', lastSeenAtUtc: null }, NOW).label).toBe('İptal edildi');
    });

    it('tür: görüntüde modalite, labda "Lab"', () => {
        expect(deviceResultKindLabel({ kind: 2, imagingModality: 1 })).toBe('Röntgen');
        expect(deviceResultKindLabel({ kind: 2, imagingModality: 2 })).toBe('Ultrason');
        expect(deviceResultKindLabel({ kind: 2, imagingModality: null })).toBe('Görüntü');
        expect(deviceResultKindLabel({ kind: 1, imagingModality: null })).toBe('Lab');
    });

    it('içerik: test adı ve değer sayısı; ham sonuçta çözülemedi uyarısı', () => {
        expect(deviceResultContentText({ kind: 1, testName: 'Hemogram', lineCount: 18, isParsed: true, hasPreview: false })).toBe('Hemogram · 18 değer');
        expect(deviceResultContentText({ kind: 1, testName: null, lineCount: 0, isParsed: true, hasPreview: false })).toBe('Değer yok');
        expect(deviceResultContentText({ kind: 1, testName: null, lineCount: 0, isParsed: false, hasPreview: false })).toBe('Biçim henüz çözülemiyor; yalnız ham saklandı.');
        expect(deviceResultContentText({ kind: 2, testName: null, lineCount: 0, isParsed: true, hasPreview: false })).toBe('Görüntü (önizleme yok)');
    });

    it('dinleyici türü kısa adla; bilinmeyen tür olduğu gibi', () => {
        expect(deviceListenerKindLabel('dicom-scp')).toBe('DICOM');
        expect(deviceListenerKindLabel('hl7-mllp')).toBe('HL7');
        expect(deviceListenerKindLabel('astm')).toBe('astm');
    });

    it('dinleyici durumu ve HL7 kipi Türkçe; bilinmeyen olduğu gibi', () => {
        expect(deviceListenerStatusLabel('listening')).toBe('dinliyor');
        expect(deviceListenerStatusLabel('connected')).toBe('cihaza bağlı');
        expect(deviceListenerStatusLabel('error: Port kullanımda')).toBe('hata: Port kullanımda');
        expect(deviceListenerStatusLabel('starting')).toBe('starting');
        expect(deviceListenerModeLabel('listen')).toBeNull();
        expect(deviceListenerModeLabel('connect 192.168.1.20')).toBe('köprü cihaza bağlanır (192.168.1.20)');
    });
});
