/** Vurgu çerçevesi: kart ya da düğmenin çevresinde birincil renkte halka. */
const FLASH_CLASSES = ['ring-2', 'ring-primary', 'ring-offset-2', 'ring-offset-surface-0', 'dark:ring-offset-surface-900'];

/** Vurgunun ekranda kalma süresi. */
const FLASH_MS = 1800;

const flashTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** Öğeyi kısa süre birincil renkte halkayla vurgular; üst üste çağrılınca süre yeniden başlar. */
export function flashHighlight(element: HTMLElement): void {
    clearTimeout(flashTimers.get(element));
    element.classList.add(...FLASH_CLASSES);
    flashTimers.set(
        element,
        setTimeout(() => {
            element.classList.remove(...FLASH_CLASSES);
            flashTimers.delete(element);
        }, FLASH_MS)
    );
}

/**
 * Sayfadaki bir bölüme götürür (2026-12-03, kimlik kartı durum etiketleri): bölüm ortaya kaydırılır, kısa süre vurgulanır, odak
 * `focusTarget`'a (yoksa bölüme) geçer; klavye kullanıcısı gidilen yerden devam eder. Hareket azaltma tercihinde kaydırma anlıktır.
 */
export function revealSection(section: HTMLElement, focusTarget: HTMLElement | null = null): void {
    const reduceMotion = section.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    section.scrollIntoView?.({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });

    if (!focusTarget && !section.hasAttribute('tabindex')) {
        section.setAttribute('tabindex', '-1');
    }

    (focusTarget ?? section).focus({ preventScroll: true });
    flashHighlight(section);
}
