import { mapSupplierPayablesReportDtoToVm, supplierPayablesReportQueryToHttpParams } from '@/app/features/reports/supplier-payables/models/supplier-payables-report.model';

describe('supplier-payables-report.model', () => {
    it('yalnız "true" seçiliyken onlyOverdue gönderilir; boş arama ve klinik gitmez', () => {
        expect(supplierPayablesReportQueryToHttpParams({ onlyOverdue: 'true', search: ' ecza ', page: 2, pageSize: 50 }).toString()).toBe('page=2&pageSize=50&onlyOverdue=true&search=ecza');
        expect(supplierPayablesReportQueryToHttpParams({ onlyOverdue: '', search: ' ', clinicId: 'c1' }, { omitPaging: true }).toString()).toBe('clinicId=c1');
    });

    it('satırlar tedarikçi kimliğiyle anahtarlanır; eksik alanlar null, para birimi varsayılan TRY', () => {
        const vm = mapSupplierPayablesReportDtoToVm(
            {
                totalCount: 1,
                totalBalance: 600,
                totalOverdueAmount: 300,
                items: [{ supplierId: 's1', supplierName: 'Anadolu Ecza', balance: 600, overdueAmount: 300, oldestOverdueDueDate: '2026-12-05', daysOverdue: 3 }]
            },
            { page: 1, pageSize: 25 }
        );

        expect(vm.currency).toBe('TRY');
        expect(vm.items[0]).toEqual(expect.objectContaining({ id: 's1', phone: null, balance: 600, overdueAmount: 300, daysOverdue: 3, nextDueDate: null, lastMovementDate: null }));
        expect([vm.totalBalance, vm.totalOverdueAmount]).toEqual([600, 300]);
    });
});
