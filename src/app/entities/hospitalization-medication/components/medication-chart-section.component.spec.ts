import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { MedicationChartSectionComponent } from '@/app/entities/hospitalization-medication/components/medication-chart-section.component';
import type { MedicationChartDto, MedicationSlotDto } from '@/app/entities/hospitalization-medication/models/medication-chart.model';
import { HospitalizationMedicationService } from '@/app/entities/hospitalization-medication/services/hospitalization-medication.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';

const slot = (over: Partial<MedicationSlotDto> = {}): MedicationSlotDto => ({
    orderId: 'o1',
    scheduledAtUtc: '2026-11-30T06:00:00Z',
    state: 'Overdue',
    doseId: null,
    performedAtUtc: null,
    performedByUserId: null,
    performedByName: null,
    skipReason: null,
    note: null,
    administrationId: null,
    ...over
});

const chartWith = (slots: MedicationSlotDto[], over: Partial<MedicationChartDto> = {}): MedicationChartDto => ({
    hospitalizationId: 'h1',
    date: '2026-11-30',
    isActive: true,
    orders: [
        {
            id: 'o1',
            productId: 'p1',
            name: 'Amoksisilin',
            doseQuantity: 1,
            doseText: 'tablet',
            route: 'Oral',
            intervalHours: 8,
            firstDoseAtUtc: '2026-11-30T06:00:00Z',
            endsAtUtc: null,
            notes: null,
            stoppedAtUtc: null,
            stopReason: null
        }
    ],
    slots,
    ...over
});

describe('MedicationChartSectionComponent (bulgu 38)', () => {
    let fixture: ComponentFixture<MedicationChartSectionComponent>;
    let service: MockedObject<HospitalizationMedicationService>;
    let claims: Set<string>;

    const root = () => fixture.nativeElement as HTMLElement;
    const q = (testId: string) => root().querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
    const all = (testId: string) => Array.from(root().querySelectorAll(`[data-testid="${testId}"]`)) as HTMLElement[];

    const setup = async (chart: MedicationChartDto) => {
        service.getChart.mockReturnValue(of(chart));
        await TestBed.configureTestingModule({
            imports: [MedicationChartSectionComponent],
            providers: [
                { provide: HospitalizationMedicationService, useValue: service },
                { provide: ProductService, useValue: { getProducts: vi.fn().mockReturnValue(of({ items: [] })) } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(MedicationChartSectionComponent);
        fixture.componentRef.setInput('hospitalizationId', 'h1');
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(() => {
        claims = new Set(['Hospitalizations.Read', 'Hospitalizations.Update', 'Administrations.Create', 'Administrations.Correct']);
        service = {
            getChart: vi.fn(),
            createOrder: vi.fn(),
            stopOrder: vi.fn(),
            recordDose: vi.fn().mockReturnValue(of(slot({ state: 'Administered', doseId: 'd1' }))),
            voidDose: vi.fn()
        } as unknown as MockedObject<HospitalizationMedicationService>;
    });

    it('okuma izni yoksa çizilmez, istek atılmaz', async () => {
        claims.clear();
        await setup(chartWith([]));

        expect(q('medication-chart-section')).toBeNull();
        expect(service.getChart).not.toHaveBeenCalled();
    });

    it('günün çizelgesini İstanbul günüyle ister; gün değişince yeniden ister', async () => {
        await setup(chartWith([slot()]));
        const firstDate = service.getChart.mock.calls[0][1];

        expect(service.getChart).toHaveBeenCalledWith('h1', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
        q('medication-chart-next')!.click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(service.getChart).toHaveBeenCalledTimes(2);
        expect(service.getChart.mock.calls[1][1]).not.toBe(firstDate);
    });

    it('geciken doz Uygulandı ile kaydedilir; planlı an ve uygulama zamanı gider', async () => {
        await setup(chartWith([slot()]));

        expect(q('medication-slot')!.getAttribute('data-state')).toBe('Overdue');
        q('medication-slot-administer')!.click();
        fixture.detectChanges();
        fixture.componentInstance.submitAdminister();

        expect(service.recordDose).toHaveBeenCalledWith('h1', 'o1', expect.objectContaining({ scheduledAtUtc: '2026-11-30T06:00:00Z', action: 'Administered', administeredAtUtc: expect.any(String) }));
        expect(service.getChart).toHaveBeenCalledTimes(2);
    });

    it('atlama ve geri alma gerekçeyle ilgili uca gider', async () => {
        await setup(chartWith([slot(), slot({ scheduledAtUtc: '2026-11-30T14:00:00Z', state: 'Administered', doseId: 'd1', administrationId: 'a1', performedAtUtc: '2026-11-30T14:05:00Z', performedByName: 'Dr. Deniz' })]));
        service.voidDose.mockReturnValue(of(undefined));

        q('medication-slot-skip')!.click();
        fixture.componentInstance.executeReason('Hayvan kustu');
        expect(service.recordDose).toHaveBeenCalledWith('h1', 'o1', { scheduledAtUtc: '2026-11-30T06:00:00Z', action: 'Skipped', skipReason: 'Hayvan kustu' });

        fixture.detectChanges();
        expect(root().textContent).toContain('Dr. Deniz');
        q('medication-slot-void')!.click();
        fixture.componentInstance.executeReason('Yanlış hayvan');
        expect(service.voidDose).toHaveBeenCalledWith('h1', 'd1', 'Yanlış hayvan');
    });

    it('stoklu üründe uygulama izni yoksa doz düğmeleri yok; düzeltme izni yoksa stoklu kayıt geri alınamaz', async () => {
        claims.delete('Administrations.Create');
        claims.delete('Administrations.Correct');
        await setup(chartWith([slot(), slot({ scheduledAtUtc: '2026-11-30T14:00:00Z', state: 'Administered', doseId: 'd1', administrationId: 'a1' })]));

        expect(q('medication-slot-administer')).toBeNull();
        expect(q('medication-slot-skip')).toBeNull();
        expect(q('medication-slot-void')).toBeNull();
        expect(q('medication-order-add')).not.toBeNull();
    });

    it('taburcu/iptal yatışta yalnız okunur', async () => {
        await setup(chartWith([slot()], { isActive: false }));

        expect(all('medication-slot')).toHaveLength(1);
        expect(q('medication-slot-administer')).toBeNull();
        expect(q('medication-order-add')).toBeNull();
        expect(q('medication-order-stop')).toBeNull();
    });
});
