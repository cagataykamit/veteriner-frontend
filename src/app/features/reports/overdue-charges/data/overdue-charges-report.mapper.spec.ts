import { mapOverdueChargesReportDtoToVm } from '@/app/features/reports/overdue-charges/data/overdue-charges-report.mapper';

describe('overdue charges report mapper', () => {
    it('özet, satırlar ve sayfa bilgisini eşler; telefon yoksa null', () => {
        const vm = mapOverdueChargesReportDtoToVm(
            {
                currency: 'TRY',
                totalCount: 2,
                totalOverdueAmount: 1290,
                items: [
                    { clientId: 'a', clientName: 'Ayşe', phone: '905321112233', overdueAmount: 1200, overdueChargeCount: 2, oldestDueDate: '2026-11-20', daysOverdue: 18 },
                    { clientId: 'b', clientName: 'Bora', phone: null, overdueAmount: 90, overdueChargeCount: 1, oldestDueDate: '2026-12-01', daysOverdue: 7 }
                ]
            },
            { page: 1, pageSize: 25 }
        );

        expect(vm.totalCount).toBe(2);
        expect(vm.totalOverdueAmount).toBe(1290);
        expect(vm.items.map((i) => [i.id, i.oldestDueDate, i.daysOverdue])).toEqual([
            ['a', '2026-11-20', 18],
            ['b', '2026-12-01', 7]
        ]);
        expect(vm.items[0].phone).toBe('+90 532 111 22 33');
        expect(vm.items[1].phone).toBeNull();
    });

    it('eksik alanlarda güvenli varsayılanlar', () => {
        const vm = mapOverdueChargesReportDtoToVm({ totalCount: 0, totalOverdueAmount: 0 }, { page: 1, pageSize: 25 });

        expect(vm.items).toEqual([]);
        expect(vm.currency).toBe('TRY');
    });
});
