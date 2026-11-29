import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ExaminationFeeService, mapExaminationFeeState } from '@/app/entities/examination/services/examination-fee.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { ExaminationFeeCardComponent } from '@/app/features/examinations/components/examination-fee-card.component';
import { ExaminationFeePickerComponent } from '@/app/features/examinations/components/examination-fee-picker.component';

const products = {
    getProducts: () =>
        of({ items: [{ id: 's1', name: 'Genel muayene', unitPriceText: '₺500,00' }, { id: 's2', name: 'Kontrol', unitPriceText: '—' }], page: 1, pageSize: 200, totalItems: 2, totalPages: 1 })
};

describe('mapExaminationFeeState (ADR-055 K4)', () => {
    it('çevrilmiş ve ücretsiz sayılmış ücret kilitlidir', () => {
        expect(mapExaminationFeeState({ fee: { productId: 's1', name: 'Genel muayene', unitPrice: 500 }, status: 'Pending' })).toEqual(
            expect.objectContaining({ locked: false, statusText: 'Ücret bekliyor; resepsiyon ücrete çevirir.' })
        );
        expect(mapExaminationFeeState({ fee: null, status: 'Converted' }).locked).toBe(true);
        expect(mapExaminationFeeState({ fee: null, status: 'Waived' }).locked).toBe(true);
    });
});

describe('ExaminationFeeCardComponent', () => {
    let fixture: ComponentFixture<ExaminationFeeCardComponent>;
    let fees: { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> };

    const create = (status: 'None' | 'Pending' | 'Converted', canEdit = true) => {
        fees = {
            get: vi.fn().mockReturnValue(of(mapExaminationFeeState({ fee: status === 'None' ? null : { productId: 's1', name: 'Genel muayene', unitPrice: 500 }, status }))),
            set: vi.fn().mockReturnValue(of(mapExaminationFeeState({ fee: { productId: 's2', name: 'Kontrol' }, status: 'Pending' })))
        };
        TestBed.configureTestingModule({
            imports: [ExaminationFeeCardComponent],
            providers: [
                { provide: ExaminationFeeService, useValue: fees },
                { provide: ProductService, useValue: products }
            ]
        });
        fixture = TestBed.createComponent(ExaminationFeeCardComponent);
        fixture.componentRef.setInput('examinationId', 'e1');
        fixture.componentRef.setInput('canEdit', canEdit);
        fixture.detectChanges();

        return fixture.componentInstance;
    };

    it('seçenekler "Ücret yok" ve hizmetlerdir; seçili ücret gelir', () => {
        const c = create('Pending');

        expect(c.options().map((o) => o.label)).toEqual(['Ücret yok', 'Genel muayene · ₺500,00', 'Kontrol']);
        expect(c.selected()).toBe('s1');
    });

    it('değişiklik PUT ile yazılır ve özet yenilensin diye changed yayılır; "Ücret yok" null gönderir', () => {
        const c = create('Pending');
        const changed = vi.fn();

        c.changed.subscribe(changed);
        c.change('s2');
        expect(fees.set).toHaveBeenCalledWith('e1', 's2');
        expect(changed).toHaveBeenCalledTimes(1);

        c.change('__none__');
        expect(fees.set).toHaveBeenLastCalledWith('e1', null);
    });

    it('çevrilmiş ücret seçicisiz, yalnız okunur gösterilir', () => {
        create('Converted');

        const el = fixture.nativeElement as HTMLElement;

        expect(el.querySelector('p-select')).toBeNull();
        expect(el.textContent).toContain('Ücrete çevrildi.');
    });

    it('kaydetme hatası gösterilir ve durum sunucudan yeniden okunur', () => {
        const c = create('Pending');

        fees.set.mockReturnValue(throwError(() => new Error('Muayene ücreti ücrete çevrilmiş ya da ücretsiz sayılmış; artık değiştirilemez.')));
        c.change('s2');

        expect(c.error()).toContain('değiştirilemez');
        expect(fees.get).toHaveBeenCalledTimes(2);
    });
});

describe('ExaminationFeePickerComponent', () => {
    it('öneri seçili gelir; dokunulmazsa seçim undefined kalır, değişince açık seçim olur', () => {
        TestBed.configureTestingModule({
            imports: [ExaminationFeePickerComponent],
            providers: [
                { provide: ExaminationFeeService, useValue: { getDefault: vi.fn().mockReturnValue(of({ productId: 's1', name: 'Genel muayene', label: 'Genel muayene · ₺500,00' })) } },
                { provide: ProductService, useValue: products }
            ]
        });
        const fixture = TestBed.createComponent(ExaminationFeePickerComponent);

        fixture.componentRef.setInput('clinicId', 'c1');
        fixture.componentRef.setInput('appointmentId', 'a1');
        fixture.detectChanges();
        const c = fixture.componentInstance;

        expect(c.selected()).toBe('s1');
        expect(c.choice()).toBeUndefined();

        c.pick('__none__');
        expect(c.choice()).toEqual({ productId: null });
        c.pick('s2');
        expect(c.choice()).toEqual({ productId: 's2' });
    });
});
