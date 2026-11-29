import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { ExaminationFeeService } from '@/app/entities/examination/services/examination-fee.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { AppointmentReasonsService } from '@/app/entities/online-booking/services/online-booking.service';
import { ExaminationFeesPageComponent } from '@/app/features/examination-fees/pages/examination-fees-page.component';

describe('ExaminationFeesPageComponent (ADR-056 K4)', () => {
    const setup = (claims: string[]) => {
        const fees = {
            getClinicSettings: vi.fn().mockReturnValue(of({ defaultExaminationFeeProductId: 's1', reasonFees: [{ appointmentReasonId: 'r2', productId: 's2' }] })),
            saveClinicSettings: vi.fn().mockImplementation((_c: string, v: unknown) => of(v))
        };

        TestBed.configureTestingModule({
            imports: [ExaminationFeesPageComponent],
            providers: [
                provideRouter([]),
                { provide: AuthService, useValue: { getClinicId: () => 'c1', hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: ExaminationFeeService, useValue: fees },
                {
                    provide: AppointmentReasonsService,
                    useValue: {
                        list: () =>
                            of([
                                { id: 'r1', name: 'Aşı', isActive: true },
                                { id: 'r2', name: 'Kontrol', isActive: true },
                                { id: 'r3', name: 'Eski neden', isActive: false }
                            ])
                    }
                },
                { provide: ProductService, useValue: { getProducts: () => of({ items: [{ id: 's1', name: 'Genel muayene', unitPriceText: '₺500,00' }, { id: 's2', name: 'Kontrol muayenesi', unitPriceText: '₺200,00' }] }) } }
            ]
        });
        const fixture = TestBed.createComponent(ExaminationFeesPageComponent);

        fixture.detectChanges();

        return { c: fixture.componentInstance, fees, el: fixture.nativeElement as HTMLElement };
    };

    it('varsayılan ve neden ücretleri yüklenir; pasif ve ücretsiz neden listelenmez', () => {
        const { c } = setup(['Clinics.Update']);

        expect(c.defaultId()).toBe('s1');
        expect(c.reasons().map((r) => r.id)).toEqual(['r1', 'r2']);
        expect(c.reasonFees()).toEqual({ r2: 's2' });
    });

    it('kaydet tüm kuralı yazar; "Varsayılan ücret" seçilen neden gönderilmez', () => {
        const { c, fees } = setup(['Clinics.Update']);

        c.setReasonFee('r1', 's2');
        c.setReasonFee('r2', '');
        expect(c.hasUnsavedChanges()).toBe(true);
        c.save();

        expect(fees.saveClinicSettings).toHaveBeenCalledWith('c1', { defaultExaminationFeeProductId: 's1', reasonFees: [{ appointmentReasonId: 'r1', productId: 's2' }] });
        expect(c.hasUnsavedChanges()).toBe(false);
    });

    it('Clinics.Update yoksa kaydet düğmesi yok', () => {
        const { el } = setup(['Clinics.Read']);

        expect(el.querySelector('[data-testid="fees-save"]')).toBeNull();
    });
});
