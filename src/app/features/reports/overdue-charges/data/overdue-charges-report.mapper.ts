import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';
import type { OverdueChargesReportDto } from '@/app/features/reports/overdue-charges/models/overdue-charges-report-api.model';
import type { OverdueChargesReportResultVm } from '@/app/features/reports/overdue-charges/models/overdue-charges-report.model';

export function mapOverdueChargesReportDtoToVm(raw: OverdueChargesReportDto, q: { page: number; pageSize: number }): OverdueChargesReportResultVm {
    return {
        items: (raw.items ?? []).map((i) => ({
            id: i.clientId,
            clientId: i.clientId,
            clientName: i.clientName,
            phone: i.phone?.trim() ? formatClientPhoneForDisplay(i.phone) : null,
            overdueAmount: i.overdueAmount,
            overdueChargeCount: i.overdueChargeCount,
            oldestDueDate: i.oldestDueDate,
            daysOverdue: i.daysOverdue
        })),
        totalCount: raw.totalCount ?? 0,
        totalOverdueAmount: raw.totalOverdueAmount ?? 0,
        currency: raw.currency?.trim() || 'TRY',
        page: q.page,
        pageSize: q.pageSize
    };
}
