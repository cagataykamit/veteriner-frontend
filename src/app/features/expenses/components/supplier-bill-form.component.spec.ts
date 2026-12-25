import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { CreateSupplierBillBody, SupplierBillDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { SupplierBillFormComponent } from './supplier-bill-form.component';

describe('SupplierBillFormComponent', () => {
    it('yanıtı kaybolan kayıt aynı requestId ile tekrar gönderilir (borç ikinci kez yazılmaz)', async () => {
        const createBill = vi
            .fn()
            .mockReturnValueOnce(throwError(() => new Error('bağlantı koptu')))
            .mockReturnValueOnce(of({ id: 'b1' } as SupplierBillDto));

        TestBed.configureTestingModule({
            imports: [SupplierBillFormComponent],
            providers: [{ provide: SuppliersService, useValue: { createBill } }]
        });
        const fixture = TestBed.createComponent(SupplierBillFormComponent);

        fixture.componentRef.setInput('supplierId', 's1');
        fixture.componentRef.setInput('clinicId', 'c1');
        fixture.detectChanges();
        fixture.componentInstance.amount.set(750);

        await fixture.componentInstance.submit();
        await fixture.componentInstance.submit();

        const [first, second] = createBill.mock.calls.map((call) => (call[1] as CreateSupplierBillBody).requestId);

        expect(first).toBeTruthy();
        expect(second).toBe(first);
    });
});
