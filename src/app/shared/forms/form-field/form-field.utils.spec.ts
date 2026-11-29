import { revealField } from './form-field.utils';

describe('revealField', () => {
    afterEach(() => {
        vi.useRealTimers();
        document.body.innerHTML = '';
    });

    const setup = () => {
        document.body.innerHTML = '<div id="alan"><textarea id="yorum"></textarea></div>';
        const element = document.getElementById('alan')!;
        const scroll = vi.fn();

        element.scrollIntoView = scroll;

        return { element, scroll, textarea: document.getElementById('yorum')! };
    };

    it('alanı ortalar ve içindeki girişe odaklanır', () => {
        const { element, scroll, textarea } = setup();

        revealField(element);

        expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
        expect(document.activeElement).toBe(textarea);
    });

    it('telefonda klavye görünür alanı küçültürse bir kez daha ortalar; süre geçince dinlemez', () => {
        vi.useFakeTimers();
        const { element, scroll } = setup();
        const viewport = window.visualViewport;

        if (!viewport) {
            return;
        }

        revealField(element);
        viewport.dispatchEvent(new Event('resize'));
        viewport.dispatchEvent(new Event('resize'));

        expect(scroll).toHaveBeenCalledTimes(2);

        revealField(element);
        vi.advanceTimersByTime(1000);
        viewport.dispatchEvent(new Event('resize'));

        expect(scroll).toHaveBeenCalledTimes(3);
    });
});
