import { POCKET_DOCUMENT_PAGE_CSS, printPocketDocument, printWithPageStyle } from './print.utils';

describe('printWithPageStyle', () => {
    it('yazdırma süresince gövde sınıfı ve sayfa kuralı ekler, yazdırma bitince geri alır', () => {
        const win = new EventTarget() as Window;
        const print = vi
            .fn()
            .mockName('print')
            .mockImplementation(() => {
                expect(document.body.classList).toContain('test-print-active');
                expect(Array.from(document.head.querySelectorAll('style')).some((s) => s.textContent === '@page { size: A4 portrait; }')).toBe(true);
            });

        (
            win as unknown as {
                print: () => void;
            }
        ).print = print;

        printWithPageStyle('test-print-active', '@page { size: A4 portrait; }', document, win);
        expect(print).toHaveBeenCalled();

        win.dispatchEvent(new Event('afterprint'));
        expect(document.body.classList).not.toContain('test-print-active');
        expect(Array.from(document.head.querySelectorAll('style')).some((s) => s.textContent === '@page { size: A4 portrait; }')).toBe(false);
    });
});

describe('printPocketDocument', () => {
    it('belgenin kopyasını gövdeye koyup A5 basar, yazdırma bitince kopyayı kaldırır', () => {
        const win = new EventTarget() as Window;
        const el = document.createElement('article');

        el.className = 'pocket-doc';
        el.textContent = 'Karamel';
        const print = vi.fn().mockImplementation(() => {
            const root = document.body.querySelector(':scope > .pocket-print-root');

            expect(root?.querySelector('.pocket-doc')?.textContent).toBe('Karamel');
            expect(document.body.classList).toContain('pocket-print-active');
            expect(Array.from(document.head.querySelectorAll('style')).some((s) => s.textContent === POCKET_DOCUMENT_PAGE_CSS)).toBe(true);
        });

        (win as unknown as { print: () => void }).print = print;

        printPocketDocument(el, document, win);
        expect(print).toHaveBeenCalled();

        win.dispatchEvent(new Event('afterprint'));
        expect(document.body.querySelector('.pocket-print-root')).toBeNull();
        expect(document.body.classList).not.toContain('pocket-print-active');
    });
});
