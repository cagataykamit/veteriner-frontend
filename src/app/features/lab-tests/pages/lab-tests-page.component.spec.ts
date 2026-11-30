import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { LabTestCatalogService, type LabTestDefinition } from '@/app/entities/lab-result/services/lab-test-catalog.service';
import { SpeciesService } from '@/app/entities/species/services/species.service';
import { LabTestsPageComponent } from '@/app/features/lab-tests/pages/lab-tests-page.component';

const system: LabTestDefinition = {
    id: 'sys',
    name: 'Hemogram (tam kan sayımı)',
    category: 'Hematoloji',
    isSystem: true,
    isActive: true,
    serviceProductId: null,
    parameters: [{ code: 'WBC', name: 'Lökosit (WBC)', unit: '10⁹/L', referenceLow: null, referenceHigh: null, speciesRanges: [{ speciesId: 'cat', low: 2.87, high: 17.02 }] }]
};

describe('LabTestsPageComponent (ADR-056 K5)', () => {
    const setup = (claims: string[]) => {
        const catalog = {
            list: vi.fn().mockReturnValue(of([system])),
            copy: vi.fn().mockReturnValue(of({ ...system, id: 'copy', isSystem: false })),
            update: vi.fn().mockImplementation((id: string, v: object) => of({ ...system, ...v, id, isSystem: false })),
            create: vi.fn()
        };

        TestBed.configureTestingModule({
            imports: [LabTestsPageComponent],
            providers: [
                provideRouter([]),
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: LabTestCatalogService, useValue: catalog },
                { provide: ProductService, useValue: { getProducts: () => of({ items: [{ id: 'svc', name: 'Hemogram testi', unitPriceText: '₺400,00' }] }) } },
                { provide: SpeciesService, useValue: { getSpeciesList: () => of([{ id: 'cat', code: 'CAT', name: 'Kedi', isActive: true, displayOrder: 1 }]) } }
            ]
        });
        const fixture = TestBed.createComponent(LabTestsPageComponent);

        fixture.detectChanges();

        return { c: fixture.componentInstance, catalog, el: fixture.nativeElement as HTMLElement };
    };

    it('hazır şablon "Kopyala ve düzenle" ile kliniğe kopyalanır ve düzenleme açılır', () => {
        const { c, catalog, el } = setup(['Clinics.Update']);

        expect(el.textContent).toContain('Hazır şablon');
        c.copy(system);

        expect(catalog.copy).toHaveBeenCalledWith('sys');
        expect(c.editingId()).toBe('copy');
        expect(c.dialogOpen()).toBe(true);
        expect(c.parameters.length).toBe(1);
        expect(c.rangesOf(0).length).toBe(1);
    });

    it('form gövdesi: virgüllü sınırlar sayıya, türe özel aralık ve ücret hizmeti yazılır', () => {
        const { c, catalog } = setup(['Clinics.Update']);

        c.copy(system);
        c.form.controls.serviceProductId.setValue('svc');
        c.parameters.at(0).patchValue({ low: '5,05', high: '16,76' });
        c.save();

        expect(catalog.update).toHaveBeenCalledWith('copy', {
            name: 'Hemogram (tam kan sayımı)',
            category: 'Hematoloji',
            serviceProductId: 'svc',
            isActive: true,
            parameters: [{ code: 'WBC', name: 'Lökosit (WBC)', unit: '10⁹/L', referenceLow: 5.05, referenceHigh: 16.76, speciesRanges: [{ speciesId: 'cat', low: 2.87, high: 17.02 }] }]
        });
        expect(c.dialogOpen()).toBe(false);
    });

    it('eksik giriş kaydedilmez ve nedeni söylenir', () => {
        const { c, catalog } = setup(['Clinics.Update']);

        c.openNew();
        c.form.controls.name.setValue('Parazit');
        c.save();

        expect(c.formError()).toBe('1. parametrenin adı zorunludur.');
        expect(catalog.create).not.toHaveBeenCalled();
    });

    it('Clinics.Update yoksa düzenleme düğmeleri yok', () => {
        const { el } = setup([]);

        expect(el.textContent).not.toContain('Kopyala ve düzenle');
        expect(el.querySelector('[data-testid="lab-test-new"]')).toBeNull();
    });
});
