import type { MedicationChartDto, MedicationOrderDto, MedicationSlotDto } from '@/app/entities/hospitalization-medication/models/medication-chart.model';
import { isRecordedSlot, medicationChartRows, medicationOrderSummary } from '@/app/entities/hospitalization-medication/utils/medication-chart.utils';

const order = (over: Partial<MedicationOrderDto> = {}): MedicationOrderDto => ({
    id: 'o1',
    productId: 'p1',
    name: 'Amoksisilin',
    doseQuantity: 0.5,
    doseText: 'tablet',
    route: 'Oral',
    intervalHours: 8,
    firstDoseAtUtc: '2026-11-30T06:00:00Z',
    endsAtUtc: null,
    notes: null,
    stoppedAtUtc: null,
    stopReason: null,
    ...over
});

const slot = (orderId: string, at: string, over: Partial<MedicationSlotDto> = {}): MedicationSlotDto => ({
    orderId,
    scheduledAtUtc: at,
    state: 'Planned',
    doseId: null,
    performedAtUtc: null,
    performedByUserId: null,
    performedByName: null,
    skipReason: null,
    note: null,
    administrationId: null,
    ...over
});

describe('medication-chart.utils (bulgu 38)', () => {
    it('talimat özeti: miktar, doz metni, yol ve aralık', () => {
        expect(medicationOrderSummary(order())).toBe('0,5 tablet · Ağızdan (PO) · 8 saatte bir');
        expect(medicationOrderSummary(order({ productId: null, doseQuantity: null, doseText: '50 ml/saat', route: 'Intravenous', intervalHours: 24 }))).toBe('50 ml/saat · Damar içi (IV) · günde bir');
        expect(medicationOrderSummary(order({ doseQuantity: null, doseText: null, route: null, intervalHours: 12 }))).toBe('12 saatte bir');
    });

    it('satırlar: dozlar zamana göre; o gün dozu olmayan durdurulmuş talimat düşer', () => {
        const chart: MedicationChartDto = {
            hospitalizationId: 'h1',
            date: '2026-11-30',
            isActive: true,
            orders: [order(), order({ id: 'o2', name: 'Eski', stoppedAtUtc: '2026-11-29T10:00:00Z' }), order({ id: 'o3', name: 'Yeni, dozu yarın' })],
            slots: [slot('o1', '2026-11-30T14:00:00Z'), slot('o1', '2026-11-30T06:00:00Z', { state: 'Administered', doseId: 'd1' })]
        };

        const rows = medicationChartRows(chart);

        expect(rows.map((r) => r.order.id)).toEqual(['o1', 'o3']);
        expect(rows[0].slots.map((s) => s.scheduledAtUtc)).toEqual(['2026-11-30T06:00:00Z', '2026-11-30T14:00:00Z']);
        expect(rows[1].slots).toEqual([]);
    });

    it('yalnız uygulanan ve atlanan doz kayıtlıdır', () => {
        expect(isRecordedSlot('Administered')).toBe(true);
        expect(isRecordedSlot('Skipped')).toBe(true);
        expect(isRecordedSlot('Planned')).toBe(false);
        expect(isRecordedSlot('Overdue')).toBe(false);
    });
});
