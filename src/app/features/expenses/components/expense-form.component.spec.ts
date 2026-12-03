import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import type { ExpenseDto } from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { StoredFilesService } from '@/app/shared/files/stored-files.service';
import { ExpenseFormComponent } from './expense-form.component';

const REGISTERS = [
    { id: 'r1', clinicId: 'c1', code: 'ANA', name: 'Ana kasa', isMain: true, isActive: true },
    { id: 'r2', clinicId: 'c1', code: 'K2', name: 'Resepsiyon', isMain: false, isActive: true }
];

describe('ExpenseFormComponent', () => {
    const create = (opts: { cashLocked?: boolean; claims?: string[] } = {}) => {
        const created = { id: 'e1', method: 'Cash' } as ExpenseDto;
        const createExpense = vi.fn().mockReturnValue(of(created));
        const list = vi.fn().mockReturnValue(of(REGISTERS));
        const claims = opts.claims ?? ['CashRegisters.Read'];

        TestBed.configureTestingModule({
            imports: [ExpenseFormComponent],
            providers: [
                { provide: ExpensesService, useValue: { create: createExpense } },
                { provide: CashRegistersService, useValue: { list, createCategory: vi.fn() } },
                { provide: StoredFilesService, useValue: { upload: vi.fn() } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c) } },
                {
                    provide: TenantReadOnlyContextService,
                    useValue: { mutationBlocked: () => false, lockedPlanFeature: (f: string) => (opts.cashLocked && f === 'CashManagement' ? f : null) }
                }
            ]
        });
        const fixture = TestBed.createComponent(ExpenseFormComponent);

        fixture.componentRef.setInput('clinicId', 'c1');
        fixture.componentRef.setInput('categories', [
            { id: 'k1', name: 'Kira', isActive: true },
            { id: 'k0', name: 'Eski', isActive: false }
        ]);
        fixture.detectChanges();

        return { cmp: fixture.componentInstance, fixture, createExpense, list, el: fixture.nativeElement as HTMLElement };
    };

    it('yöntem seçilmeden kaydedilmez; pasif tür listede yok', () => {
        const { cmp } = create();

        cmp.categoryId.set('k1');
        cmp.amount.set(1250);
        expect(cmp.canSubmit()).toBe(false);
        expect(cmp.activeCategories().map((c) => c.id)).toEqual(['k1']);
        cmp.setMethod('Transfer');
        expect(cmp.canSubmit()).toBe(true);
    });

    it('havale giderinde kasa gönderilmez; açıklama ve belge no kırpılır', async () => {
        const { cmp, createExpense } = create();
        const saved = vi.fn();

        cmp.saved.subscribe(saved);
        cmp.categoryId.set('k1');
        cmp.amount.set(12_500);
        cmp.setMethod('Transfer');
        cmp.description.set('  Aralık kirası ');
        cmp.documentNumber.set(' F-102 ');
        await cmp.submit();

        expect(createExpense).toHaveBeenCalledWith(
            expect.objectContaining({ clinicId: 'c1', categoryId: 'k1', amount: 12_500, method: 'Transfer', cashRegisterId: null, description: 'Aralık kirası', documentNumber: 'F-102' })
        );
        expect(saved).toHaveBeenCalledWith(expect.objectContaining({ expense: expect.objectContaining({ id: 'e1' }), failedFiles: 0 }));
    });

    it('birden fazla kasada nakit giderde kasa seçilir (varsayılan Ana kasa)', async () => {
        const { cmp, fixture, createExpense, el } = create();

        cmp.setMethod('Cash');
        fixture.detectChanges();
        expect(el.querySelector('#exRegister')).not.toBeNull();
        expect(el.querySelector('[data-testid="expense-cash-hint"]')?.textContent).toContain('seçilen kasadan');

        cmp.categoryId.set('k1');
        cmp.amount.set(300);
        cmp.registerId.set('r2');
        await cmp.submit();
        expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ method: 'Cash', cashRegisterId: 'r2' }));
    });

    it('Temel pakette kasa listesi istenmez; nakit gider Ana kasaya yazılır', async () => {
        const { cmp, fixture, list, createExpense, el } = create({ cashLocked: true, claims: ['Expenses.Create'] });

        expect(list).not.toHaveBeenCalled();
        expect(cmp.categoryCreate().canCreate).toBe(true);
        cmp.setMethod('Cash');
        fixture.detectChanges();
        expect(el.querySelector('#exRegister')).toBeNull();
        expect(el.querySelector('[data-testid="expense-cash-hint"]')?.textContent).toContain('Ana kasadan');

        cmp.categoryId.set('k1');
        cmp.amount.set(300);
        await cmp.submit();
        expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ method: 'Cash', cashRegisterId: null }));
    });
});
