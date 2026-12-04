import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { PetDeviceSectionComponent } from '@/app/entities/device/components/pet-device-section.component';
import type { DeviceResultListItemDto } from '@/app/entities/device/models/device.model';
import { DeviceCodesService } from '@/app/entities/device/services/device-codes.service';
import { DeviceResultsService } from '@/app/entities/device/services/device-results.service';

const result = (over: Partial<DeviceResultListItemDto>): DeviceResultListItemDto =>
    ({
        id: 'r1',
        kind: 2,
        status: 2,
        deviceName: 'Röntgen',
        receivedAtUtc: '2026-12-04T07:30:00Z',
        isParsed: true,
        candidateCodes: [],
        testName: null,
        lineCount: 0,
        imagingModality: 1,
        hasPreview: true,
        labResultId: null,
        imagingRecordId: 'img-1',
        matchedAutomatically: true,
        ...over
    }) as DeviceResultListItemDto;

describe('PetDeviceSectionComponent', () => {
    let fixture: ComponentFixture<PetDeviceSectionComponent>;
    let codes: { petCode: ReturnType<typeof vi.fn>; assignPetCode: ReturnType<typeof vi.fn> };
    let results: { list: ReturnType<typeof vi.fn>; preview: ReturnType<typeof vi.fn> };
    let claims: string[];
    let el: HTMLElement;

    async function create(): Promise<void> {
        await TestBed.configureTestingModule({
            imports: [PetDeviceSectionComponent],
            providers: [
                provideRouter([]),
                { provide: DeviceCodesService, useValue: codes },
                { provide: DeviceResultsService, useValue: results },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(PetDeviceSectionComponent);
        fixture.componentRef.setInput('petId', 'pet-1');
        el = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    beforeEach(() => {
        claims = ['LabResults.Read', 'LabResults.Create'];
        codes = { petCode: vi.fn().mockReturnValue(of(null)), assignPetCode: vi.fn().mockReturnValue(of({ code: '100008', petId: 'pet-1', labResultId: null, createdAtUtc: '2026-12-04T08:00:00Z' })) };
        results = {
            list: vi.fn().mockReturnValue(
                of({ items: [result({}), result({ id: 'r2', kind: 1, hasPreview: false, imagingModality: null, testName: 'Hemogram', lineCount: 18, labResultId: 'lab-1', imagingRecordId: null })], page: 1, pageSize: 5, totalItems: 2, totalPages: 1 })
            ),
            preview: vi.fn().mockReturnValue(of(new Blob(['png'], { type: 'image/png' })))
        };
    });

    it('numara yoksa "Cihaz numarası al"; alınınca büyük ve kopyalanabilir gösterilir', async () => {
        await create();

        expect(results.list).toHaveBeenCalledWith({ petId: 'pet-1', page: 1, pageSize: 5 });
        el.querySelector<HTMLButtonElement>('[data-testid="pet-device-code-assign"]')!.click();
        fixture.detectChanges();

        expect(codes.assignPetCode).toHaveBeenCalledWith('pet-1');
        expect(el.querySelector('[data-testid="device-code-value"]')!.textContent).toBe('100008');
        expect(el.querySelector('[data-testid="device-code-copy"]')).not.toBeNull();
    });

    it('görüntüde önizleme, labda değer sayısı ve bağlı kayda geçiş', async () => {
        await create();
        const rows = el.querySelectorAll('[data-testid="pet-device-result"]');

        expect(rows[0].querySelector('[data-testid="device-result-preview"]')).not.toBeNull();
        expect(rows[0].querySelector('a')!.getAttribute('href')).toBe('/panel/imaging/img-1');
        expect(rows[1].textContent).toContain('Hemogram · 18 değer');
        expect(rows[1].querySelector('a')!.getAttribute('href')).toBe('/panel/lab-results/lab-1');
    });

    it('lab okuma izni yoksa numara bölümü çizilmez ve okunmaz; sonuçlar görüntüleme izniyle görünür', async () => {
        claims = ['Imaging.Read'];
        await create();

        expect(codes.petCode).not.toHaveBeenCalled();
        expect(el.querySelector('[data-testid="pet-device-code"]')).toBeNull();
        expect(el.querySelectorAll('[data-testid="pet-device-result"]').length).toBe(2);
    });

    it('numara alma izni yoksa düğme yok', async () => {
        claims = ['LabResults.Read'];
        await create();

        expect(el.querySelector('[data-testid="pet-device-code-assign"]')).toBeNull();
    });
});
