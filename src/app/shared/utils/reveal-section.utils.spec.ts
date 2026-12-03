import { flashHighlight, revealSection } from './reveal-section.utils';

describe('revealSection / flashHighlight', () => {
    let section: HTMLElement;

    beforeEach(() => {
        vi.useFakeTimers();
        section = document.createElement('section');
        section.innerHTML = '<button type="button">Davet gönder</button>';
        section.scrollIntoView = vi.fn();
        document.body.appendChild(section);
    });

    afterEach(() => {
        section.remove();
        vi.useRealTimers();
    });

    it('bölümü ortaya kaydırır, kısa süre vurgular ve hedefi odaklar', () => {
        const button = section.querySelector('button')!;

        revealSection(section, button);

        expect(section.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
        expect(section.classList).toContain('ring-2');
        expect(document.activeElement).toBe(button);

        vi.advanceTimersByTime(1800);

        expect(section.classList).not.toContain('ring-2');
    });

    it('hedef yoksa bölümün kendisi odaklanabilir yapılıp odaklanır', () => {
        revealSection(section);

        expect(section.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(section);
    });

    it('arka arkaya vurgulamada süre baştan sayılır', () => {
        flashHighlight(section);
        vi.advanceTimersByTime(1000);
        flashHighlight(section);
        vi.advanceTimersByTime(1000);

        expect(section.classList).toContain('ring-2');

        vi.advanceTimersByTime(800);

        expect(section.classList).not.toContain('ring-2');
    });
});
