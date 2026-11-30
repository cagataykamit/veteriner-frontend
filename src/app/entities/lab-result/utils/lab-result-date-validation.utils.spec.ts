import { labResultRequestMinLocal } from './lab-result-date-validation.utils';

describe('labResultRequestMinLocal (süreç denetimi 25)', () => {
    it('ayrı istemde en erken sonuç tarihi istemin dakikasıdır (İstanbul)', () => {
        expect(labResultRequestMinLocal({ status: 'Requested', requestedAtUtc: '2026-11-29T17:29:37Z', resultDateUtc: null })).toBe('2026-11-29T20:29');
        expect(labResultRequestMinLocal({ status: 'Resulted', requestedAtUtc: '2026-11-29T17:29:37Z', resultDateUtc: '2026-11-29T18:00:00Z' })).toBe('2026-11-29T20:29');
    });

    it('sonuçla birlikte açılmış kayıtta (istem = sonuç) sınır yoktur', () => {
        expect(labResultRequestMinLocal({ status: 'Resulted', requestedAtUtc: '2026-11-29T18:00:00Z', resultDateUtc: '2026-11-29T18:00:00Z' })).toBeNull();
        expect(labResultRequestMinLocal({ status: 'Requested', requestedAtUtc: null, resultDateUtc: null })).toBeNull();
    });
});
