import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import type { ExpenseDto } from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import type { SupplierDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { StoredFilesService } from '@/app/shared/files/stored-files.service';
import { ExpenseFormComponent } from './expense-form.component';

const REGISTERS = [
    { id: 'r1', clinicId: 'c1', code: 'ANA', name: 'Ana kasa', isMain: true, isActive: true, kind: 'Cash', isDefault: false },
    { id: 'r2', clinicId: 'c1', code: 'K2', name: 'Resepsiyon', isMain: false, isActive: true, kind: 'Cash', isDefault: false },
    { id: 'p1', clinicId: 'c1', code: 'POS1', name: 'Banka POS', isMain: false, isActive: true, kind: 'Pos', isDefault: true }
];

const SUPPLIERS = [{ id: 's1', name: 'Anadolu Ecza', balance: 600, overdueAmount: 0, isActive: true } as SupplierDto];

describe('ExpenseFormComponent', () => {
    const create = (opts: { cashLocked?: boolean; claims?: string[]; supplier?: SupplierDto } = {}) => {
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
                { provide: SuppliersService, useValue: { listActive: () => of(SUPPLIERS), create: vi.fn() } },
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
            { id: 'k2', name: 'Malzeme ve ilaç alımı', isActive: true },
            { id: 'k0', name: 'Eski', isActive: false }
        ]);

        if (opts.supplier) {
            fixture.componentRef.setInput('supplier', opts.supplier);
        }

        fixture.detectChanges();

        return { cmp: fixture.componentInstance, fixture, createExpense, list, el: fixture.nativeElement as HTMLElement };
    };

    it('yöntem seçilmeden kaydedilmez; pasif tür listede yok', () => {
        const { cmp } = create();

        cmp.categoryId.set('k1');
        cmp.amount.set(1250);
        expect(cmp.canSubmit()).toBe(false);
        expect(cmp.activeCategories().map((c) => c.id)).toEqual(['k1', 'k2']);
        cmp.setMethod('Transfer');
        expect(cmp.canSubmit()).toBe(true);
    });

    it('banka hesabı yokken havale gideri hesapsız gönderilir; açıklama ve belge no kırpılır', async () => {
        const { cmp, createExpense } = create();
        const saved = vi.fn();

        cmp.saved.subscribe(saved);
        cmp.categoryId.set('k1');
        cmp.amount.set(12_500);
        cmp.setMethod('Transfer');
        cmp.description.set('  Aralık kirası ');
        cmp.documentNumber.set(' F-102 ');
        await cmp.submit();

        expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ clinicId: 'c1', categoryId: 'k1', amount: 12_500, method: 'Transfer', cashRegisterId: null, description: 'Aralık kirası', documentNumber: 'F-102' }));
        expect(saved).toHaveBeenCalledWith(expect.objectContaining({ expense: expect.objectContaining({ id: 'e1' }), failedFiles: 0 }));
    });

    it('birden fazla kasada nakit giderde kasa seçilir (varsayılan Ana kasa)', async () => {
        const { cmp, fixture, createExpense, el } = create();

        cmp.setMethod('Cash');
        fixture.detectChanges();
        expect(el.querySelector('#exRegister')).not.toBeNull();
        expect(el.textContent).toContain('Nakit bu kasadan çıkar.');
        expect(el.querySelector('[data-testid="expense-cash-hint"]')).toBeNull();
        expect(cmp.registerId()).toBe('r1');

        cmp.categoryId.set('k1');
        cmp.amount.set(300);
        cmp.registerId.set('r2');
        await cmp.submit();
        expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ method: 'Cash', cashRegisterId: 'r2' }));
    });

    it('kartla giderde POS hesabı sorulur, varsayılan POS önerilir (M3)', async () => {
        const { cmp, fixture, createExpense, el } = create();

        cmp.setMethod('Card');
        fixture.detectChanges();
        expect(el.querySelector('#exRegister')).not.toBeNull();
        expect(el.textContent).toContain('Tutar bu POS hesabından çıkar.');
        expect(cmp.registerId()).toBe('p1');

        cmp.categoryId.set('k1');
        cmp.amount.set(80);
        await cmp.submit();
        expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ method: 'Card', cashRegisterId: 'p1' }));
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

    it('tedarikçi seçilirse gider o tedarikçiye ödeme olarak gönderilir; borç ipucu görünür', async () => {
        const { cmp, fixture, createExpense, el } = create();

        cmp.categoryId.set('k1');
        cmp.amount.set(200);
        cmp.setMethod('Transfer');
        cmp.supplierId.set('s1');
        cmp.chosenSupplier.set(SUPPLIERS[0]);
        fixture.detectChanges();
        expect(el.querySelector('[data-testid="expense-supplier-hint"]')?.textContent).toContain('Bugünkü borcumuz');
        await cmp.submit();

        expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ supplierId: 's1', amount: 200 }));
    });

    it('tedarikçisiz gider supplierId boş gider', async () => {
        const { cmp, createExpense } = create();

        cmp.categoryId.set('k1');
        cmp.amount.set(50);
        cmp.setMethod('Card');
        await cmp.submit();

        expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ supplierId: null }));
    });

    it('tedarikçi kartından ödemede tedarikçi sabit, tutar borçla ve tür malzeme alımıyla önerilir', () => {
        const { cmp, el } = create({ supplier: SUPPLIERS[0] });

        expect(cmp.supplierId()).toBe('s1');
        expect(cmp.amount()).toBe(600);
        expect(cmp.categoryId()).toBe('k2');
        expect(el.querySelector('[data-testid="expense-fixed-supplier"]')?.textContent).toContain('Anadolu Ecza');
        expect(el.querySelector('#exSupplier')).toBeNull();
    });
});
