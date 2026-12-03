import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { IncomeExpensePeriodDto, IncomeExpenseReportDto } from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { IncomeExpensePageComponent } from './income-expense-page.component';

const period = (from: string, to: string, expense: number): IncomeExpensePeriodDto => ({
    from,
    to,
    collectedAmount: 5_000,
    expenseAmount: expense,
    expenseCount: 1,
    netAmount: 5_000 - expense,
    byCategory: [{ categoryId: 'k1', name: 'Kira', amount: expense, count: 1 }],
    byMethod: [
        { method: 'Cash', amount: 0, count: 0 },
        { method: 'Card', amount: 0, count: 0 },
        { method: 'Transfer', amount: expense, count: 1 }
    ]
});

const REPORT: IncomeExpenseReportDto = { currency: 'TRY', current: period('2026-12-01', '2026-12-03', 1_000), previous: period('2026-11-28', '2026-11-30', 800) };

describe('IncomeExpensePageComponent', () => {
    const create = () => {
        const incomeExpense = vi.fn().mockReturnValue(of(REPORT));
        const exportIncomeExpense = vi
            .fn()
            .mockReturnValue(of(new HttpResponse({ body: new Blob(['x']), headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename=gelir-gider-raporu-20261203.pdf' }) })));

        TestBed.configureTestingModule({
            imports: [IncomeExpensePageComponent],
            providers: [
                provideRouter([]),
                { provide: ExpensesService, useValue: { incomeExpense, exportIncomeExpense } },
                { provide: AuthService, useValue: { getClinicId: () => 'c1', hasOperationClaim: () => true } }
            ]
        });
        const fixture = TestBed.createComponent(IncomeExpensePageComponent);

        fixture.detectChanges();

        return { fixture, cmp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, incomeExpense, exportIncomeExpense };
    };

    it('bu ayı karşılaştırmalı yükler; net ve önceki dönem görünür', () => {
        const { el, incomeExpense } = create();

        expect(incomeExpense).toHaveBeenCalledWith(expect.stringMatching(/-01$/), expect.any(String), true, 'c1');
        expect(el.querySelector('[data-testid="income-expense-net"]')?.textContent).toContain('₺4.000,00');
        expect(el.textContent).toContain('Karşılaştırılan dönem: 28.11.2026 – 30.11.2026');
    });

    it('dışa aktarma ekrandaki dönemi indirir', () => {
        const { cmp, exportIncomeExpense } = create();
        const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
        const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

        cmp.export('pdf');
        expect(exportIncomeExpense).toHaveBeenCalledWith('pdf', '2026-12-01', '2026-12-03', 'c1');
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(anchorClick).toHaveBeenCalledTimes(1);
    });
});
