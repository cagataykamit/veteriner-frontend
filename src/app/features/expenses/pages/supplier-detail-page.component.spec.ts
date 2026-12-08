import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import type { SupplierDto, SupplierStatementDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { SupplierDetailPageComponent } from './supplier-detail-page.component';
import { supplierBalanceText, supplierDueText, supplierPhoneText } from '@/app/features/expenses/utils/supplier.utils';

const SUPPLIER = {
    id: 's1',
    name: 'Anadolu Ecza',
    taxIdentity: '100******46',
    phone: '0212 555 00 00',
    email: null,
    address: null,
    notes: 'Temsilci Ayşe',
    isActive: true,
    currency: 'TRY',
    balance: 600,
    overdueAmount: 300,
    oldestOverdueDueDate: '2026-12-05',
    nextDueDate: '2026-12-18',
    lastMovementDate: '2026-12-08'
} as SupplierDto;

const STATEMENT: SupplierStatementDto = {
    supplierId: 's1',
    supplierName: 'Anadolu Ecza',
    taxIdentity: null,
    clinicId: 'c1',
    currency: 'TRY',
    from: '2026-01-01',
    to: '2026-12-08',
    openingBalance: 0,
    purchaseTotal: 800,
    paymentTotal: 200,
    closingBalance: 600,
    lines: [
        { referenceId: 'b1', kind: 'Purchase', date: '2026-11-28', description: 'Mal kabul', documentNumber: 'IRS-77', dueDate: '2026-12-05', purchaseAmount: 500, paymentAmount: 0, balance: 500, openAmount: 300 },
        { referenceId: 'b2', kind: 'Purchase', date: '2026-12-08', description: 'Cihaz bakımı', documentNumber: 'F-12', dueDate: '2026-12-18', purchaseAmount: 300, paymentAmount: 0, balance: 800, openAmount: 300 },
        { referenceId: 'e1', kind: 'Payment', date: '2026-12-08', description: 'Ödeme (Havale-EFT)', documentNumber: null, dueDate: null, purchaseAmount: 0, paymentAmount: 200, balance: 600, openAmount: null }
    ]
};

describe('SupplierDetailPageComponent', () => {
    const create = (opts: { claims?: string[]; clinicId?: string | null; supplier?: SupplierDto } = {}) => {
        const claims = opts.claims ?? ['Expenses.Read', 'Expenses.Create', 'Expenses.Void'];
        const service = {
            get: vi.fn().mockReturnValue(of(opts.supplier ?? SUPPLIER)),
            statement: vi.fn().mockReturnValue(of(STATEMENT)),
            exportStatement: vi.fn().mockReturnValue(of({ blob: new Blob([]), fileName: 'x.pdf' })),
            voidBill: vi.fn().mockReturnValue(of(undefined))
        };

        TestBed.configureTestingModule({
            imports: [SupplierDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 's1' }) } } },
                { provide: SuppliersService, useValue: service },
                { provide: CashRegistersService, useValue: { listCategories: () => of([]) } },
                { provide: AuthService, useValue: { getClinicId: () => (opts.clinicId === undefined ? 'c1' : opts.clinicId), hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false, lockedPlanFeature: () => null } }
            ]
        });
        const fixture = TestBed.createComponent(SupplierDetailPageComponent);

        fixture.detectChanges();

        return { cmp: fixture.componentInstance, service, el: fixture.nativeElement as HTMLElement };
    };

    it('kart özeti ve ekstre satırları; ödemeli alışın kalanı, ödemede iptal yerine Giderler bağlantısı', () => {
        const { el, service } = create();

        expect(service.statement).toHaveBeenCalledWith('s1', { from: expect.stringMatching(/-01-01$/), to: expect.any(String) });
        expect(el.querySelector('[data-testid="supplier-balance"]')?.textContent).toContain('600');
        expect(el.querySelector('[data-testid="supplier-statement-closing"]')?.textContent).toContain('borcumuz');
        expect(el.querySelectorAll('[data-testid="supplier-line-void"]').length).toBe(2);
        expect(el.querySelector('[data-testid="supplier-line-e1"]')?.textContent).toContain('Giderler');
    });

    it('borç yoksa, tedarikçi pasifse ya da klinik seçili değilse ödeme düğmesi kapalı ve nedeni yazılı', () => {
        expect(create().cmp.canPay()).toBe(true);
        TestBed.resetTestingModule();
        expect(create({ supplier: { ...SUPPLIER, balance: 0 } }).cmp.payHint()).toBe('Bu tedarikçiye borç yok.');
        TestBed.resetTestingModule();
        expect(create({ supplier: { ...SUPPLIER, isActive: false } }).cmp.payHint()).toBe('Pasif tedarikçiye ödeme yazılmaz.');
        TestBed.resetTestingModule();
        expect(create({ clinicId: null }).cmp.payHint()).toContain('önce klinik seçin');
    });

    it('yalnız okuyan kullanıcı ödeme, alış, düzenleme ve iptal görmez', () => {
        const { el } = create({ claims: ['Expenses.Read'] });

        expect(el.querySelector('[data-testid="supplier-pay"]')).toBeNull();
        expect(el.querySelector('[data-testid="supplier-add-bill"]')).toBeNull();
        expect(el.querySelector('[data-testid="supplier-line-void"]')).toBeNull();
    });

    it('PDF ve Excel ekrandaki dönemle iner; alış iptali alış kimliğiyle gider', () => {
        const { cmp, service } = create();

        cmp.download('xlsx');
        expect(service.exportStatement).toHaveBeenCalledWith('s1', 'xlsx', { from: '2026-01-01', to: '2026-12-08' });

        cmp.openVoid(STATEMENT.lines[1]);
        cmp.voidBill('Yanlış tedarikçi').subscribe();
        expect(service.voidBill).toHaveBeenCalledWith('b2', 'Yanlış tedarikçi');
    });

    it('vade, bakiye ve telefon metinleri', () => {
        expect(supplierDueText({ oldestOverdueDueDate: '2026-12-05', nextDueDate: '2026-12-18' })).toBe('05.12.2026 geçti');
        expect(supplierDueText({ oldestOverdueDueDate: null, nextDueDate: null })).toBe('—');
        expect(supplierBalanceText(600)).toContain('borcumuz');
        expect(supplierBalanceText(-50)).toContain('alacağımız');
        expect(supplierPhoneText(' ')).toBeNull();
        expect(supplierPhoneText('0212 555 00 11')).toBe('0212 555 00 11');
        expect(supplierPhoneText('905324440033')).not.toBe('905324440033');
    });
});
