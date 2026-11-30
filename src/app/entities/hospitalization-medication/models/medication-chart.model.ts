/**
 * Yatış günlük uygulama çizelgesi — `docs/HOSPITALIZATION_MODEL_API_CONTRACT.md` §12 (süreç denetimi bulgu 38).
 * Planlı dozlar sunucuda talimattan hesaplanır; panel yalnız gösterir ve kaydı gönderir.
 */
import type { AdministrationRouteApi } from '@/app/entities/administration/utils/administration-route.utils';

export type MedicationSlotState = 'Planned' | 'Overdue' | 'Administered' | 'Skipped';
export type MedicationDoseAction = 'Administered' | 'Skipped';

export interface MedicationOrderDto {
    id: string;
    productId: string | null;
    name: string;
    doseQuantity: number | null;
    doseText: string | null;
    route: AdministrationRouteApi | null;
    intervalHours: number;
    firstDoseAtUtc: string;
    endsAtUtc: string | null;
    notes: string | null;
    stoppedAtUtc: string | null;
    stopReason: string | null;
}

export interface MedicationSlotDto {
    orderId: string;
    scheduledAtUtc: string;
    state: MedicationSlotState;
    doseId: string | null;
    performedAtUtc: string | null;
    performedByUserId: string | null;
    performedByName: string | null;
    skipReason: string | null;
    note: string | null;
    administrationId: string | null;
}

export interface MedicationChartDto {
    hospitalizationId: string;
    /** İstanbul günü, `YYYY-MM-DD`. */
    date: string;
    /** Taburcu/iptal yatışta yeni kayıt yapılamaz. */
    isActive: boolean;
    orders: MedicationOrderDto[];
    slots: MedicationSlotDto[];
}

export interface CreateMedicationOrderBody {
    productId: string | null;
    name: string | null;
    doseQuantity: number | null;
    doseText: string | null;
    route: AdministrationRouteApi | null;
    intervalHours: number;
    firstDoseAtUtc: string;
    endsAtUtc: string | null;
    notes: string | null;
}

export interface RecordMedicationDoseBody {
    scheduledAtUtc: string;
    action: MedicationDoseAction;
    administeredAtUtc?: string | null;
    batchId?: string | null;
    skipReason?: string | null;
    note?: string | null;
}

/** Çizelgede talimat satırı: talimat ve o günün dozları. */
export interface MedicationChartRowVm {
    order: MedicationOrderDto;
    slots: MedicationSlotDto[];
}
