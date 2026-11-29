/** Klavyeyle odaklanabilen ilk öğe: yerel alan ya da PrimeNG bileşeninin içindeki giriş/combobox. */
const FOCUSABLE = 'input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled]), [role=combobox]:not([aria-disabled=true]), [tabindex]:not([tabindex="-1"])';

export function focusableIn(element: HTMLElement): HTMLElement | null {
    return element.matches(FOCUSABLE) ? element : element.querySelector<HTMLElement>(FOCUSABLE);
}

/** Etiket metninden zorunlu işaretini ve "(isteğe bağlı)" ekini atar: "Telefon *" → "Telefon". */
export function cleanFieldLabel(text: string | null | undefined): string {
    return (text ?? '')
        .replace(/\(isteğe bağlı\)/gi, '')
        .replace(/[*:]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Alanın ekrandaki adı: bağlı `<label for>`, yoksa `aria-label`. */
export function fieldLabelFromDom(element: HTMLElement): string {
    const target = focusableIn(element) ?? element;
    const id = target.id || element.id;
    const root = element.closest('form') ?? element.ownerDocument;
    const label = id ? root.querySelector(`label[for="${CSS.escape(id)}"]`) : null;

    return cleanFieldLabel(label?.textContent ?? target.getAttribute('aria-label') ?? element.getAttribute('aria-label'));
}

/** Telefonda klavyenin açılıp görünür alanı küçültmesini bekleme süresi; sonra alan yeniden ortalanmaz. */
const KEYBOARD_SETTLE_MS = 1000;

/**
 * Alanı ekranın ortasına kaydırıp odaklar (O3). Telefonda odak klavyeyi açar ve görünür alan küçülür; ilk kaydırma
 * klavyeden önce olduğu için alan klavyenin ya da alt çubuğun arkasında kalabilir. Görünür alan bu sürede küçülürse
 * alan bir kez daha ortalanır.
 */
export function revealField(element: HTMLElement): void {
    const target = focusableIn(element) ?? element;

    element.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    target.focus({ preventScroll: true });

    const viewport = element.ownerDocument.defaultView?.visualViewport;

    if (!viewport) {
        return;
    }

    const recenter = (): void => {
        viewport.removeEventListener('resize', recenter);
        element.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    };

    viewport.addEventListener('resize', recenter);
    setTimeout(() => viewport.removeEventListener('resize', recenter), KEYBOARD_SETTLE_MS);
}
