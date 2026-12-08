import { deleteBlockReasonItems } from './record-deletion-block.utils';

describe('record-deletion-block.utils (ADR-054)', () => {
    describe('deleteBlockReasonItems', () => {
        const blocked = { reasons: ['OpenAccount', 'ActiveHospitalization', 'OpenVisit', 'FutureAppointments'] as const, activeHospitalizationCount: 2, openVisitCount: 1, futureAppointmentCount: 3 };

        it('müşteri: her neden ilgili yere bağlanır (hesap → ücretler, yatış, randevular müşteri süzgeçli, açık geliş → Bugün)', () => {
            const items = deleteBlockReasonItems(blocked, { kind: 'client', clientId: 'c1', petId: null });

            expect(items.map((i) => [i.reason, i.link.route[0], i.link.queryParams])).toEqual([
                ['OpenAccount', '/panel/charges', { clientId: 'c1' }],
                ['ActiveHospitalization', '/panel/hospitalizations', undefined],
                ['OpenVisit', '/panel/today', undefined],
                ['FutureAppointments', '/panel/appointments', { clientId: 'c1' }]
            ]);
            expect(items[1].text).toBe('2 aktif yatışı var; önce taburcu edin ya da yatışı iptal edin.');
            expect(items[3].text).toBe('3 gelecek randevusu var; önce randevuları iptal edin.');
        });

        it('hasta: yatış ve randevu bağlantıları hasta süzgeçli', () => {
            const items = deleteBlockReasonItems({ ...blocked, reasons: ['ActiveHospitalization', 'FutureAppointments'], activeHospitalizationCount: 1 }, { kind: 'pet', clientId: 'c1', petId: 'p1' });

            expect(items.map((i) => i.link.queryParams)).toEqual([{ petId: 'p1' }, { petId: 'p1' }]);
            expect(items[0].text).toBe('Aktif yatışı var; önce taburcu edin ya da yatışı iptal edin.');
        });
    });
});
