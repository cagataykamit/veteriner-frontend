import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import type { ExpenseDto, ExpenseListDto } from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { ExpensesPageComponent } from './expenses-page.component';

const expense = (id: string, over: Partial<ExpenseDto> = {}): ExpenseDto => ({
    id,
    clinicId: 'c1',
    expenseDate: '2026-12-02',
    categoryId: 'k1',
    categoryName: 'Kira',
    amount: 12_500,
    currency: 'TRY',
    method: 'Transfer',
    description: 'Aralık kirası',
    documentNumber: 'F-102',
    cashRegisterId: null,
    cashRegisterName: null,
    cashMovementId: null,
    fileCount: 1,
    createdByUserId: 'u1',
    createdByName: 'Ayşe',
    createdAtUtc: '2026-12-02T08:00:00Z',
    isVoided: false,
    voidedAtUtc: null,
    voidedByName: null,
    voidReason: null,
    ...over
});

const PAGE: ExpenseListDto = {
    items: [expense('e1'), expense('e2', { categoryName: 'Elektrik', amount: 300, method: 'Cash', cashRegisterId: 'r1', cashRegisterName: 'Ana kasa', fileCount: 0 })],
    page: 1,
    pageSize: 25,
    totalItems: 2,
    totalPages: 1,
    totalAmount: 12_800
};

describe('ExpensesPageComponent', () => {
    const create = (opts: { clinicId?: string | null; claims?: string[] } = {}) => {
        const list = vi.fn().mockReturnValue(of(PAGE));
        const voidExpense = vi.fn().mockReturnValue(of(undefined));
        const claims = opts.claims ?? ['Expenses.Read', 'Expenses.Create', 'Expenses.Void'];

        TestBed.configureTestingModule({
            imports: [ExpensesPageComponent],
            providers: [
                provideRouter([]),
                { provide: ExpensesService, useValue: { list, void: voidExpense } },
                { provide: CashRegistersService, useValue: { listCategories: () => of([{ id: 'k1', name: 'Kira', isActive: true }]) } },
                {
                    provide: AuthService,
                    useValue: { getClinicId: () => (opts.clinicId === undefined ? 'c1' : opts.clinicId), hasOperationClaim: (c: string) => claims.includes(c) }
                },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } }
            ]
        });
        const fixture = TestBed.createComponent(ExpensesPageComponent);

        fixture.detectChanges();

        return { fixture, cmp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, list, voidExpense };
    };

    it('klinik bağlamında bu ayın giderlerini ve dönem toplamını gösterir', () => {
        const { el, list } = create();
        const query = list.mock.calls[0][0];

        expect(query).toEqual(expect.objectContaining({ clinicId: 'c1', includeVoided: false, categoryId: null, method: null, page: 1 }));
        expect(query.from.endsWith('-01')).toBe(true);
        expect(el.querySelector('[data-testid="expense-total"]')?.textContent).toContain('₺12.800,00');
        expect(el.querySelector('[data-testid="expense-row-e2"]')?.textContent).toContain('Nakit · Ana kasa');
        expect(el.querySelector('[data-testid="expense-new"]')).not.toBeNull();
    });

    it('klinik seçili değilse liste istenmez', () => {
        const { el, list } = create({ clinicId: null });

        expect(list).not.toHaveBeenCalled();
        expect(el.textContent).toContain('Bir klinik seçerek girin');
    });

    it('filtre ilk sayfadan yeniden ister; iptal edilenleri göster anahtarı sunucuya gider', () => {
        const { cmp, list } = create();

        cmp.setMethod('Cash');
        cmp.setIncludeVoided(true);
        expect(list.mock.lastCall![0]).toEqual(expect.objectContaining({ method: 'Cash', includeVoided: true, page: 1 }));
        cmp.setRange({ from: '2026-12-01', to: '2026-12-31' });
        expect(list.mock.lastCall![0]).toEqual(expect.objectContaining({ to: '2026-12-31' }));
    });

    it('iptal gerekçeyle sunucuya gider; yetki yoksa yeni gider ve iptal yok', () => {
        const { cmp, voidExpense } = create();

        cmp.openVoid(PAGE.items[0]);
        cmp.voidExpense('Yanlış fatura girildi').subscribe();
        expect(voidExpense).toHaveBeenCalledWith('e1', 'Yanlış fatura girildi');

        TestBed.resetTestingModule();
        const readOnly = create({ claims: ['Expenses.Read'] });

        expect(readOnly.el.querySelector('[data-testid="expense-new"]')).toBeNull();
        expect(readOnly.cmp.canVoid()).toBe(false);
    });
});
