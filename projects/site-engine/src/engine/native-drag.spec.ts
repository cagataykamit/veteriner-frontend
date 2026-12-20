import { preventLinkAndImageDrag } from './native-drag';

describe('preventLinkAndImageDrag', () => {
    const doc = document.implementation.createHTMLDocument('');

    /** Sürüklemeyi başlatır; engellendiyse `true`. */
    function dragPrevented(target: Node): boolean {
        return !target.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    }

    beforeAll(() => preventLinkAndImageDrag(doc));

    beforeEach(() => {
        doc.body.innerHTML = '<a href="/paketler"><span>Paketler</span></a><img alt="" /><ul draggable="true"><li><img alt="" /></li></ul><p>Metin</p>';
    });

    it('bağlantı ve görsel sürüklenemez', () => {
        expect(dragPrevented(doc.querySelector('a')!)).toBe(true);
        expect(dragPrevented(doc.querySelector('a span')!)).toBe(true);
        expect(dragPrevented(doc.querySelector('img')!)).toBe(true);
    });

    it('bilerek sürüklenen öğe ve seçili metin etkilenmez', () => {
        expect(dragPrevented(doc.querySelector('ul')!)).toBe(false);
        expect(dragPrevented(doc.querySelector('li img')!)).toBe(false);
        expect(dragPrevented(doc.querySelector('p')!.firstChild!)).toBe(false);
    });
});
