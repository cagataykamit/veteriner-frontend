import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { toDeviceBridgeVm } from '@/app/entities/device/data/device-bridge.mapper';
import type { DeviceBridgeDto } from '@/app/entities/device/models/device.model';
import { DeviceBridgesService, type DeviceBridgeListVm } from '@/app/entities/device/services/device-bridges.service';
import { DeviceBridgesPageComponent } from './device-bridges-page.component';

// Testte üretilmiş sahte değer; köprü anahtarı biçimine benzer ama hiçbir sunucuda geçerli değildir.
const FAKE_PLAIN = `vtb_testtest_${'x'.repeat(43)}`;

const bridge = (over: Partial<DeviceBridgeDto> = {}): DeviceBridgeDto => ({
    id: 'b1',
    clinicId: 'c1',
    name: 'Laboratuvar bilgisayarı',
    keyPrefix: 'vtb_testtest',
    keyIssuedAtUtc: '2026-12-01T08:00:00Z',
    createdAtUtc: '2026-12-01T08:00:00Z',
    isRevoked: false,
    revokedAtUtc: null,
    isOnline: true,
    lastSeenAtUtc: '2026-12-04T09:00:00Z',
    bridgeVersion: '1.0.0',
    machineName: 'LAB-PC',
    queueLength: 0,
    lastError: null,
    lastErrorAtUtc: null,
    listeners: [{ kind: 'dicom-scp', port: 104, aeTitle: 'VETINITY', deviceName: 'Röntgen' }],
    ...over
});

const list = (items: DeviceBridgeDto[], over: Partial<DeviceBridgeListVm> = {}): DeviceBridgeListVm => ({
    items: items.map(toDeviceBridgeVm),
    maxActivePerClinic: 5,
    unmatchedResultCount: 0,
    featureEnabled: true,
    ...over
});

describe('DeviceBridgesPageComponent', () => {
    let fixture: ComponentFixture<DeviceBridgesPageComponent>;
    let service: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; rotateKey: ReturnType<typeof vi.fn>; revoke: ReturnType<typeof vi.fn> };
    let el: HTMLElement;

    async function create(): Promise<void> {
        await TestBed.configureTestingModule({
            imports: [DeviceBridgesPageComponent],
            providers: [
                provideRouter([]),
                { provide: DeviceBridgesService, useValue: service },
                { provide: AuthService, useValue: { hasOperationClaim: () => true, getClinicId: () => 'c1' } },
                { provide: TenantReadOnlyContextService, useValue: { paymentsComingSoon: () => false, mutationBlocked: () => false, lockedPlanFeature: () => null } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(DeviceBridgesPageComponent);
        el = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    beforeEach(() => {
        service = {
            list: vi.fn().mockReturnValue(
                of(
                    list([
                        bridge(),
                        bridge({ id: 'b2', name: 'Röntgen odası', isOnline: false, lastSeenAtUtc: '2026-12-03T15:42:00Z', queueLength: 3, lastError: 'Sunucuya ulaşılamadı', lastErrorAtUtc: '2026-12-03T15:40:00Z', listeners: [] }),
                        bridge({ id: 'b3', name: 'Yeni bilgisayar', isOnline: false, lastSeenAtUtc: null, queueLength: null, listeners: null })
                    ])
                )
            ),
            create: vi.fn().mockReturnValue(of({ bridge: toDeviceBridgeVm(bridge({ id: 'b4', name: 'Hemogram', isOnline: false, lastSeenAtUtc: null })), plainTextKey: FAKE_PLAIN })),
            rotateKey: vi.fn().mockReturnValue(of({ bridge: toDeviceBridgeVm(bridge()), plainTextKey: FAKE_PLAIN })),
            revoke: vi.fn().mockReturnValue(of(undefined))
        };
    });

    it('çevrimiçi, kapalı (son görülme ve açıklama) ve hiç bağlanmamış köprü ayrı gösterilir', async () => {
        await create();
        const rows = el.querySelectorAll('[data-testid="device-bridge-row"]');

        expect(rows.length).toBe(3);
        expect(rows[0].querySelector('[data-testid="device-bridge-status"]')!.textContent).toContain('Çevrimiçi');
        expect(rows[0].querySelector('[data-testid="device-bridge-listeners"]')!.textContent).toContain('port 104');
        expect(rows[0].querySelector('[data-testid="device-bridge-offline-hint"]')).toBeNull();
        expect(rows[0].textContent).toContain('Bekleyen kayıt yok');

        expect(rows[1].querySelector('[data-testid="device-bridge-status"]')!.textContent).toContain('Kapalı');
        expect(rows[1].querySelector('[data-testid="device-bridge-status"]')!.textContent).toContain('son görülme: 03.12.2026 18:42');
        expect(rows[1].querySelector('[data-testid="device-bridge-offline-hint"]')!.textContent).toContain('bilgisayar açılınca hizmet kendiliğinden başlar');
        expect(rows[1].querySelector('[data-testid="device-bridge-last-error"]')!.textContent).toContain('Sunucuya ulaşılamadı');
        expect(rows[1].textContent).toContain('3 kayıt gönderilmeyi bekliyor');

        expect(rows[2].querySelector('[data-testid="device-bridge-status"]')!.textContent).toContain('Henüz bağlanmadı');
        expect(rows[2].querySelector('[data-testid="device-bridge-status"]')!.textContent).toContain('kurulumu tamamlayın');
        expect(el.textContent).not.toContain(FAKE_PLAIN);
    });

    it('eklenen köprünün anahtarı kurulum yönergesiyle bir kez gösterilir ve kapatınca silinir', async () => {
        await create();
        const page = fixture.componentInstance;

        page.name.set('  Hemogram  ');
        page.create();
        fixture.detectChanges();

        expect(service.create).toHaveBeenCalledWith('Hemogram');
        expect(el.querySelector('[data-testid="bridge-key-revealed"]')!.textContent).toContain('bir daha gösterilmeyecek');
        expect(el.querySelector('[data-testid="bridge-setup-steps"]')!.textContent).toContain('kur.ps1');
        expect(el.querySelector<HTMLAnchorElement>('[data-testid="bridge-package-download"]')!.getAttribute('href')).toBe('/indir/VetinityKopru.zip');
        expect(el.querySelector<HTMLInputElement>('[data-testid="bridge-key-plain"]')!.value).toBe(FAKE_PLAIN);

        el.querySelector<HTMLButtonElement>('[data-testid="bridge-key-dismiss"]')!.click();
        fixture.detectChanges();
        expect(el.querySelector('[data-testid="bridge-key-revealed"]')).toBeNull();
    });

    it('anahtar yenileme onaydan sonra gönderilir ve yeni anahtar gösterilir', async () => {
        await create();
        const confirmation = fixture.debugElement.injector.get(ConfirmationService);
        const confirm = vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
            c.accept?.();

            return confirmation;
        });

        el.querySelector<HTMLButtonElement>('[data-testid="device-bridge-rotate"]')!.click();
        fixture.detectChanges();

        expect(confirm).toHaveBeenCalled();
        expect(service.rotateKey).toHaveBeenCalledWith('b1');
        expect(el.querySelector<HTMLInputElement>('[data-testid="bridge-key-plain"]')!.value).toBe(FAKE_PLAIN);
    });

    it('iptal onaysız gönderilmez', async () => {
        await create();
        const confirmation = fixture.debugElement.injector.get(ConfirmationService);

        vi.spyOn(confirmation, 'confirm').mockImplementation(() => confirmation);
        el.querySelector<HTMLButtonElement>('[data-testid="device-bridge-revoke"]')!.click();

        expect(service.revoke).not.toHaveBeenCalled();
    });

    it('eşleşmeyen sonuç varsa kutuya bağlantı; sınır doluysa ekleme formu yok', async () => {
        service.list.mockReturnValue(of(list([bridge(), bridge({ id: 'b2' })], { unmatchedResultCount: 4, maxActivePerClinic: 2 })));
        await create();

        expect(el.querySelector('[data-testid="device-unmatched-link"]')!.textContent).toContain('4 cihaz sonucu');
        expect(el.querySelector('[data-testid="bridge-create"]')).toBeNull();
        expect(el.textContent).toContain('en fazla 2 etkin köprü');
    });

    it('paket özelliği kapalıysa üst paket kutusu çıkar, ekleme yok', async () => {
        service.list.mockReturnValue(of(list([], { featureEnabled: false })));
        await create();

        expect(el.querySelector('[data-testid="device-bridges-locked"] [data-testid="plan-upgrade-notice"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="bridge-create"]')).toBeNull();
    });
});
