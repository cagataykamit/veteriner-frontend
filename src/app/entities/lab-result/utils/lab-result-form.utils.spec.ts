import { FormControl, FormGroup } from '@angular/forms';
import { labResultIncompleteField, labResultResultFieldsValidator, suggestLabResultDate } from '@/app/entities/lab-result/utils/lab-result-form.utils';

const group = (
    v: {
        d?: string;
        t?: string;
        i?: string;
    },
    required = false
) =>
    new FormGroup(
        {
            resultDateLocal: new FormControl(v.d ?? ''),
            resultText: new FormControl(v.t ?? ''),
            interpretation: new FormControl(v.i ?? '')
        },
        { validators: labResultResultFieldsValidator(() => required) }
    );

describe('labResultResultFieldsValidator', () => {
    it('ikisi de boş (istem) geçerli; ikisi de dolu geçerli', () => {
        expect(group({}).valid).toBe(true);
        expect(group({ d: '2026-10-12T10:00', t: 'Normal' }).valid).toBe(true);
    });
    it('yalnız biri dolu geçersiz', () => {
        expect(group({ t: 'Normal' }).hasError('labResultResultIncomplete')).toBe(true);
        expect(group({ d: '2026-10-12T10:00' }).hasError('labResultResultIncomplete')).toBe(true);
    });
    it('sonuç yokken yorum geçersiz', () => {
        expect(group({ i: 'yorum' }).hasError('labResultInterpretationWithoutResult')).toBe(true);
    });
    it('sonuçlanmış kayıtta sonuç zorunlu', () => {
        expect(group({}, true).hasError('labResultResultIncomplete')).toBe(true);
    });
});

describe('eksik sonuç alanı ve tarih önerisi (süreç denetimi 23)', () => {
    it('hata eksik olan alana gider: sonuç var tarih yoksa tarih, aksi halde sonuç metni', () => {
        expect(labResultIncompleteField(group({ t: 'Normal' }))).toBe('resultDateLocal');
        expect(labResultIncompleteField(group({ d: '2026-10-12T10:00' }))).toBe('resultText');
        expect(labResultIncompleteField(group({}, true))).toBe('resultText');
        expect(labResultIncompleteField(group({ d: '2026-10-12T10:00', t: 'Normal' }))).toBeNull();
    });

    it('sonuç yazılınca boş ve dokunulmamış tarihe şimdi önerilir; dokunulmuş ya da dolu tarihe yazılmaz', () => {
        const now = () => '2026-11-29T20:29';
        const fresh = group({ t: 'Normal' });

        suggestLabResultDate(fresh, now);
        expect(fresh.controls.resultDateLocal.value).toBe('2026-11-29T20:29');

        const touched = group({ t: 'Normal' });

        touched.controls.resultDateLocal.markAsTouched();
        suggestLabResultDate(touched, now);
        expect(touched.controls.resultDateLocal.value).toBe('');

        const empty = group({});

        suggestLabResultDate(empty, now);
        expect(empty.controls.resultDateLocal.value).toBe('');
    });
});
