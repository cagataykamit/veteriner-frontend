import { labTestOptionGroups, type LabTestDefinition } from '@/app/entities/lab-result/services/lab-test-catalog.service';
import { appendLabTemplateLines, createLabResultLinesArray } from '@/app/entities/lab-result/utils/lab-result-lines-form.utils';

const def = (id: string, name: string, category: string | null, isSystem: boolean, isActive = true): LabTestDefinition => ({
    id,
    name,
    category,
    isSystem,
    isActive,
    serviceProductId: null,
    parameters: []
});

describe('lab test kataloğu (ADR-056 K5)', () => {
    it('aktif testler kategoriye göre gruplanır; kliniğin testi hazır şablondan önce, pasif test yok', () => {
        const groups = labTestOptionGroups([
            def('s1', 'Hemogram (tam kan sayımı)', 'Hematoloji', true),
            def('t1', 'Hemogram (cihaz)', 'Hematoloji', false),
            def('s2', 'Biyokimya paneli', 'Biyokimya', true),
            def('t2', 'Eski test', null, false, false),
            def('t3', 'Parazit', null, false)
        ]);

        expect(groups).toEqual([
            { label: 'Biyokimya', items: [{ value: 's2', label: 'Biyokimya paneli (hazır şablon)' }] },
            { label: 'Diğer', items: [{ value: 't3', label: 'Parazit' }] },
            {
                label: 'Hematoloji',
                items: [
                    { value: 't1', label: 'Hemogram (cihaz)' },
                    { value: 's1', label: 'Hemogram (tam kan sayımı) (hazır şablon)' }
                ]
            }
        ]);
    });

    it('şablon satırları değer boş eklenir; formda olan parametre yinelenmez', () => {
        const lines = createLabResultLinesArray([{ parameterName: 'WBC', value: 12, unit: '10⁹/L', referenceLow: 5, referenceHigh: 16 }]);
        const added = appendLabTemplateLines(lines, [
            { name: 'wbc', unit: '10⁹/L', referenceLow: 5.05, referenceHigh: 16.76 },
            { name: 'Hematokrit (HCT)', unit: '%', referenceLow: 37.3, referenceHigh: 61.7 }
        ]);

        expect(added).toBe(1);
        expect(lines.getRawValue()[1]).toEqual({ parameterName: 'Hematokrit (HCT)', value: '', unit: '%', referenceLow: '37,3', referenceHigh: '61,7' });
        expect(lines.at(1).controls.value.hasError('required')).toBe(true);
    });
});
