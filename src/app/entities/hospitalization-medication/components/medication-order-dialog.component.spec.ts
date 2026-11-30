import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MedicationOrderDialogComponent } from '@/app/entities/hospitalization-medication/components/medication-order-dialog.component';
import { HospitalizationMedicationService } from '@/app/entities/hospitalization-medication/services/hospitalization-medication.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';

describe('MedicationOrderDialogComponent (bulgu 38)', () => {
    let fixture: ComponentFixture<MedicationOrderDialogComponent>;
    let service: MockedObject<HospitalizationMedicationService>;

    beforeEach(async () => {
        service = { createOrder: vi.fn().mockReturnValue(of({ id: 'o1' })) } as unknown as MockedObject<HospitalizationMedicationService>;
        await TestBed.configureTestingModule({
            imports: [MedicationOrderDialogComponent],
            providers: [
                { provide: HospitalizationMedicationService, useValue: service },
                { provide: ProductService, useValue: { getProducts: vi.fn().mockReturnValue(of({ items: [{ id: 'p1', name: 'Amoksisilin', sku: '—', unit: 'tablet' }] })) } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(MedicationOrderDialogComponent);
        fixture.componentRef.setInput('hospitalizationId', 'h1');
        fixture.componentInstance.visible.set(true);
        fixture.detectChanges();
    });

    it('ürünsüz talimatta ad zorunlu; ürün seçilince doz miktarı zorunlu, ad isteğe bağlı', () => {
        const form = fixture.componentInstance.form;

        expect(form.controls.name.hasError('required')).toBe(true);
        expect(form.controls.doseQuantity.valid).toBe(true);

        form.controls.productId.setValue('p1');

        expect(form.controls.name.valid).toBe(true);
        expect(form.controls.doseQuantity.hasError('required')).toBe(true);
    });

    it('ürünsüz talimat: miktar gönderilmez, ilk doz UTC olarak gider', () => {
        const c = fixture.componentInstance;

        c.form.patchValue({ name: 'Ringer laktat', doseText: '50 ml/saat', route: 'Intravenous', intervalHours: 12, firstDoseAtLocal: '2026-11-30T09:00' });
        c.onSubmit();

        expect(service.createOrder).toHaveBeenCalledWith('h1', {
            productId: null,
            name: 'Ringer laktat',
            doseQuantity: null,
            doseText: '50 ml/saat',
            route: 'Intravenous',
            intervalHours: 12,
            firstDoseAtUtc: '2026-11-30T06:00:00.000Z',
            endsAtUtc: null,
            notes: null
        });
        expect(c.visible()).toBe(false);
    });
});
