import { TestBed } from '@angular/core/testing';
import { ImportMappingStepComponent } from '@/app/features/imports/components/import-mapping-step.component';
import type { ImportBatchDto, ImportTableInfoDto } from '@/app/features/imports/models/import-api.model';
import { initialColumnMaps } from '@/app/features/imports/utils/import-schema.utils';

const customers: ImportTableInfoDto = {
    table: 'customers',
    rowCount: 52,
    columns: ['MusteriNo', 'AdSoyad', 'Telefon'].map((c) => ({ source: c, suggested: c, confidence: 'Exact' as const, mapped: null }))
};

const batch = (sourceProfile: ImportBatchDto['sourceProfile']): ImportBatchDto => ({ id: 'b1', status: 'Mapped', sourceProfile, tables: [customers] }) as unknown as ImportBatchDto;

function render(b: ImportBatchDto): HTMLElement {
    const fixture = TestBed.createComponent(ImportMappingStepComponent);

    fixture.componentRef.setInput('batch', b);
    fixture.componentRef.setInput('maps', initialColumnMaps(b.tables ?? []));
    fixture.detectChanges();

    return fixture.nativeElement as HTMLElement;
}

describe('ImportMappingStepComponent', () => {
    beforeEach(() => TestBed.configureTestingModule({ imports: [ImportMappingStepComponent] }));

    it('K-38: Kolayvet dosyasında eşleme kendiliğinden tamdır; adım özetle açılır, ayrıntı katlıdır', () => {
        const el = render(batch('Kolayvet'));

        expect(el.querySelector('[data-testid="import-mapping-converted"]')?.textContent).toContain('Kolayvet dosyaları Vetinity alanlarına kendiliğinden eşlendi');
        expect(el.querySelector('[data-testid="import-mapping-converted"]')?.textContent).toContain('52 satır');
        expect((el.querySelector('[data-testid="import-mapping-details"]') as HTMLDetailsElement).open).toBe(false);
    });

    it('genel Excel yüklemesinde alan listesi açık, özet yok', () => {
        const el = render(batch('Generic'));

        expect(el.querySelector('[data-testid="import-mapping-converted"]')).toBeNull();
        expect((el.querySelector('[data-testid="import-mapping-details"]') as HTMLDetailsElement).open).toBe(true);
    });
});
