import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { DeviceResultListItemDto } from '@/app/entities/device/models/device.model';
import { DeviceResultsService } from '@/app/entities/device/services/device-results.service';
import { DeviceResultsInboxPageComponent } from './device-results-inbox-page.component';

const row = (over: Partial<DeviceResultListItemDto> = {}): DeviceResultListItemDto => ({
    id: 'r1',
    clinicId: 'c1',
    bridgeId: 'b1',
    bridgeName: 'Laboratuvar bilgisayarı',
    kind: 1,
    status: 1,
    deviceName: 'Hemogram cihazı',
    protocol: 'hl7-mllp',
    receivedAtUtc: '2026-12-04T07:30:00Z',
    isParsed: true,
    devicePatientId: '12',
    devicePatientName: 'Boncuk',
    candidateCodes: ['12'],
    testName: 'Hemogram',
    resultAtUtc: '2026-12-04T07:29:00Z',
    lineCount: 18,
    imagingModality: null,
    hasPreview: false,
    petId: null,
    petName: null,
    labResultId: null,
    imagingRecordId: null,
    matchCode: null,
    matchedAtUtc: null,
    matchedAutomatically: false,
    dismissedAtUtc: null,
    dismissNote: null,
    ...over
});

describe('DeviceResultsInboxPageComponent', () => {
    let fixture: ComponentFixture<DeviceResultsInboxPageComponent>;
    let service: { list: ReturnType<typeof vi.fn>; getById: ReturnType<typeof vi.fn>; preview: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn>; link: ReturnType<typeof vi.fn> };
    let el: HTMLElement;

    async function create(): Promise<void> {
        await TestBed.configureTestingModule({
            imports: [DeviceResultsInboxPageComponent],
            providers: [
                provideRouter([]),
                { provide: DeviceResultsService, useValue: service },
                { provide: AuthService, useValue: { hasOperationClaim: () => true, getClinicId: () => 'c1' } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(DeviceResultsInboxPageComponent);
        el = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    beforeEach(() => {
        service = {
            list: vi.fn().mockReturnValue(
                of({
                    items: [
                        row({ id: 'img', kind: 2, imagingModality: 1, deviceName: 'Röntgen', hasPreview: true, testName: null, lineCount: 0, devicePatientName: 'Pati', devicePatientId: 'A-77', candidateCodes: ['A-77', '100099'] }),
                        row(),
                        row({ id: 'raw', deviceName: 'Biyokimya cihazı', isParsed: false, testName: null, lineCount: 0, devicePatientName: null, devicePatientId: null, candidateCodes: [] })
                    ],
                    page: 1,
                    pageSize: 20,
                    totalItems: 3,
                    totalPages: 1
                })
            ),
            getById: vi.fn().mockReturnValue(of({ summary: row({ id: 'raw', isParsed: false }), lines: [], text: null, rowVersion: 'AAAAAAAAB9E=' })),
            preview: vi.fn().mockReturnValue(of(new Blob(['png'], { type: 'image/png' }))),
            dismiss: vi.fn().mockReturnValue(of(row({ id: 'raw', status: 3 }))),
            link: vi.fn()
        };
    });

    it('kutu yalnız eşleşmeyenleri ister; röntgende önizleme, hemogramda test ve değer sayısı, hamda uyarı', async () => {
        await create();

        expect(service.list).toHaveBeenCalledWith({ status: 1, page: 1, pageSize: 20 });
        const rows = el.querySelectorAll('[data-testid="device-result-row"]');

        expect(rows.length).toBe(3);
        expect(rows[0].querySelector('[data-testid="device-result-preview"]')).not.toBeNull();
        expect(service.preview).toHaveBeenCalledWith('img');
        expect(rows[0].textContent).toContain('Röntgen');
        expect(rows[0].textContent).toContain('A-77, 100099');
        expect(rows[1].textContent).toContain('Hemogram · 18 değer');
        expect(rows[1].textContent).toContain('Boncuk');
        expect(rows[2].querySelector('[data-testid="device-result-raw-only-row"]')!.textContent).toContain('Biçim henüz çözülemiyor');
    });

    it('ham sonuçta Bağla pasif, Yok say açık', async () => {
        await create();
        const raw = el.querySelectorAll('[data-testid="device-result-row"]')[2];

        expect(raw.querySelector<HTMLButtonElement>('[data-testid="device-result-link"]')!.disabled).toBe(true);
        expect(raw.querySelector<HTMLButtonElement>('[data-testid="device-result-dismiss"]')!.disabled).toBe(false);
    });

    it('yok sayma ayrıntının sürümü ve notla gönderilir, liste yenilenir', async () => {
        await create();
        const page = fixture.componentInstance;

        page.open(page.items()[2], 'dismiss');
        fixture.detectChanges();
        await fixture.whenStable();

        expect(service.getById).toHaveBeenCalledWith('raw');
        const dialog = fixture.debugElement.query((d) => d.name === 'app-device-result-dialog').componentInstance;

        dialog.note.set('Deneme ölçümü');
        dialog.dismiss(page.items()[2]);
        fixture.detectChanges();

        expect(service.dismiss).toHaveBeenCalledWith('raw', 'Deneme ölçümü', 'AAAAAAAAB9E=');
        expect(service.list).toHaveBeenCalledTimes(2);
        expect(page.selected()).toBeNull();
        expect(el.querySelector('[data-testid="device-results-message"]')!.textContent).toContain('yok sayıldı');
    });

    it('kutu boşsa boş durum gösterilir', async () => {
        service.list.mockReturnValue(of({ items: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0 }));
        await create();

        expect(el.textContent).toContain('Eşleşmeyen cihaz sonucu yok.');
    });
});
