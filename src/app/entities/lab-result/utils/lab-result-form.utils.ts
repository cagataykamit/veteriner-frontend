import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const LAB_RESULT_INCOMPLETE_ERROR_KEY = 'labResultResultIncomplete';
export const LAB_RESULT_INTERPRETATION_WITHOUT_RESULT_ERROR_KEY = 'labResultInterpretationWithoutResult';

/** Eksik olan alanın altında gösterilir (süreç denetimi 23): sonuç var tarih yoksa tarihte, aksi halde sonuç metninde. */
export const LAB_RESULT_DATE_MISSING_MESSAGE = 'Sonuç tarihini girin.';
export const LAB_RESULT_RESULT_MISSING_MESSAGE = 'Sonuç metnini ya da en az bir değer satırını girin.';
export const LAB_RESULT_INTERPRETATION_WITHOUT_RESULT_MESSAGE = 'Sonuç girilmeden yorum yazılamaz.';

function filled(c: AbstractControl | null): boolean {
    return !!(c?.value ?? '').toString().trim();
}

/** Değer satırı dizisi (`lines`) boş değilse sonuç sayılır (LAB_RESULT_LINES_API_CONTRACT §1). */
function hasLines(group: AbstractControl): boolean {
    const lines = group.get('lines')?.value;

    return Array.isArray(lines) && lines.length > 0;
}

/**
 * Form grubu kuralı (sözleşme §3): sonuç (metin ya da değer satırı) ve tarihi birlikte dolu ya da birlikte boş; sonuç
 * yokken yorum yazılamaz. `resultRequired`: sonuçlanmış kayıtta sonuç geri silinemez.
 */
export function labResultResultFieldsValidator(resultRequired: () => boolean = () => false): ValidatorFn {
    return (group: AbstractControl): ValidationErrors | null => {
        const hasDate = filled(group.get('resultDateLocal'));
        const hasResult = filled(group.get('resultText')) || hasLines(group);

        if (hasDate !== hasResult || (resultRequired() && !hasResult)) {
            return { [LAB_RESULT_INCOMPLETE_ERROR_KEY]: true };
        }

        if (!hasResult && filled(group.get('interpretation'))) {
            return { [LAB_RESULT_INTERPRETATION_WITHOUT_RESULT_ERROR_KEY]: true };
        }

        return null;
    };
}

/** Eksik sonuç kuralında hangi alanın eksik olduğu: hata yoksa `null`. */
export function labResultIncompleteField(group: AbstractControl): 'resultDateLocal' | 'resultText' | null {
    if (!group.hasError(LAB_RESULT_INCOMPLETE_ERROR_KEY)) {
        return null;
    }

    const hasResult = filled(group.get('resultText')) || hasLines(group);

    return hasResult && !filled(group.get('resultDateLocal')) ? 'resultDateLocal' : 'resultText';
}

/**
 * Sonuç girilmeye başlanınca (metin ya da değer satırı) boş ve kullanıcının dokunmadığı sonuç tarihine "şimdi" önerilir
 * (süreç denetimi 23). Formun `valueChanges` aboneliğinde çağrılır.
 */
export function suggestLabResultDate(group: AbstractControl, nowLocal: () => string): void {
    const date = group.get('resultDateLocal');
    const hasResult = filled(group.get('resultText')) || hasLines(group);

    if (date && hasResult && !filled(date) && !date.touched && !date.dirty) {
        date.setValue(nowLocal());
    }
}
