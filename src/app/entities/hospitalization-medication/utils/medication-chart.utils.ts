import { administrationRouteLabel } from '@/app/entities/administration/utils/administration-route.utils';
import type { MedicationChartDto, MedicationChartRowVm, MedicationOrderDto, MedicationSlotState } from '@/app/entities/hospitalization-medication/models/medication-chart.model';
import type { ProblemMessages } from '@/app/shared/utils/api-error.utils';

/** Talimat aralığı sözleşmede 1–168 saat. */
export const MEDICATION_INTERVAL_MIN = 1;
export const MEDICATION_INTERVAL_MAX = 168;

export const MEDICATION_SLOT_STATE_LABELS: Record<MedicationSlotState, string> = {
    Planned: 'Planlı',
    Overdue: 'Gecikti',
    Administered: 'Uygulandı',
    Skipped: 'Atlandı'
};

/** Kayıtlı doz (uygulandı/atlandı) geri alınabilir; planlı ve geciken doz kaydedilir. */
export function isRecordedSlot(state: MedicationSlotState): boolean {
    return state === 'Administered' || state === 'Skipped';
}

/** "1 tablet · Ağızdan (PO) · 8 saatte bir"; ürünlü talimatta miktar ürünün stok birimindedir. */
export function medicationOrderSummary(order: MedicationOrderDto): string {
    const dose = [order.doseQuantity !== null ? String(order.doseQuantity).replace('.', ',') : null, order.doseText?.trim() || null].filter((p): p is string => !!p).join(' ');
    const every = order.intervalHours === 24 ? 'günde bir' : `${order.intervalHours} saatte bir`;

    return [dose || null, administrationRouteLabel(order.route), every].filter((p): p is string => !!p).join(' · ');
}

/** Talimatlar sunucu sırasıyla; her talimatın o günkü dozları zamana göre. Durdurulmuş ve o gün dozu olmayan talimat gösterilmez. */
export function medicationChartRows(chart: MedicationChartDto): MedicationChartRowVm[] {
    return chart.orders
        .map((order) => ({
            order,
            slots: chart.slots.filter((s) => s.orderId === order.id).sort((a, b) => a.scheduledAtUtc.localeCompare(b.scheduledAtUtc))
        }))
        .filter((r) => r.slots.length > 0 || !r.order.stoppedAtUtc);
}

/** Çizelge hata kodları (§12); `*.Validation` sunucu `detail` metniyle, stok hataları uygulama tablosundan gösterilir. */
export const MEDICATION_CHART_PROBLEM_MESSAGES: ProblemMessages = {
    'Hospitalizations.MedicationDoseNotScheduled': 'Bu saat talimatın planlı dozu değil; çizelgeyi yenileyin.',
    'Hospitalizations.AdministrationForbidden': 'Stoklu ürünün dozunu kaydetmek için uygulama yetkiniz yok.',
    'Hospitalizations.MedicationOrderNotFound': 'Talimat bulunamadı.',
    'Hospitalizations.MedicationDoseNotFound': 'Doz kaydı bulunamadı.',
    'Hospitalizations.MedicationDoseAlreadyRecorded': 'Bu doz zaten kaydedilmiş; çizelgeyi yenileyin.',
    'Hospitalizations.MedicationOrderStopped': 'Talimat durdurulmuş; yeni doz kaydedilemez.',
    'Hospitalizations.MedicationDoseVoided': 'Bu kayıt zaten geri alınmış.',
    'Hospitalizations.NotActive': 'Yatış taburcu edilmiş ya da iptal; çizelgeye kayıt yapılamaz.'
};
