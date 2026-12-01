import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { DiscountCodeDto } from '@/app/entities/sales-partner/models/sales-partner.model';
import { SalesPartnersService } from '@/app/features/sales-partners/services/sales-partners.service';
import { DiscountCodeFormDialogComponent } from './discount-code-form-dialog.component';

const CODE: DiscountCodeDto = {
    id: 'c1',
    salesPartnerId: 'p1',
    code: 'ONCU10',
    discountPercent: 20,
    commissionPercent: 0,
    validFromUtc: null,
    validUntilUtc: null,
    maxRedemptions: 10,
    redemptionCount: 0,
    isActive: true,
    createdAtUtc: '2026-12-01T09:00:00Z',
    deactivatedAtUtc: null,
    freeMonths: 3,
    priceLockMonths: 0,
    discountMonths: 24
};

describe('DiscountCodeFormDialogComponent: indirim süresi (2026-12-01)', () => {
    let partners: MockedObject<SalesPartnersService>;

    const create = (code: DiscountCodeDto | null) => {
        partners = {
            createCode: vi.fn().mockName('SalesPartnersService.createCode').mockReturnValue(of(CODE)),
            updateCode: vi.fn().mockName('SalesPartnersService.updateCode').mockReturnValue(of(CODE))
        } as unknown as MockedObject<SalesPartnersService>;
        TestBed.configureTestingModule({
            imports: [DiscountCodeFormDialogComponent],
            providers: [{ provide: SalesPartnersService, useValue: partners }]
        });
        const fixture = TestBed.createComponent(DiscountCodeFormDialogComponent);

        fixture.componentRef.setInput('partnerId', 'p1');
        fixture.componentRef.setInput('code', code);
        fixture.componentInstance.visible.set(true);
        fixture.detectChanges();

        return fixture.componentInstance;
    };

    it('yeni kodda süre 12 ay gelir ve gövdeye yazılır', () => {
        const c = create(null);

        expect(c.form.controls.discountMonths.value).toBe(12);

        c.form.patchValue({ code: 'ISIK10', discountPercent: 10, commissionPercent: 20 });
        c.submit();

        expect(partners.createCode).toHaveBeenCalledWith('p1', expect.objectContaining({ code: 'ISIK10', discountMonths: 12 }));
    });

    it('düzenlemede koddaki süre gelir; 1–36 dışı geçersiz', () => {
        const c = create(CODE);

        expect(c.form.controls.discountMonths.value).toBe(24);

        c.form.controls.discountMonths.setValue(37);
        expect(c.form.controls.discountMonths.invalid).toBe(true);
        c.form.controls.discountMonths.setValue(0);
        expect(c.form.controls.discountMonths.invalid).toBe(true);

        c.form.controls.discountMonths.setValue(24);
        c.submit();

        expect(partners.updateCode).toHaveBeenCalledWith('p1', 'c1', expect.objectContaining({ discountMonths: 24, priceLockMonths: 0, freeMonths: 3 }));
    });
});
