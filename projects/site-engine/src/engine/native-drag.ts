/**
 * Bağlantı ve görseller fareyle tutulup çekilemez: tıklarken fare az da olsa kayınca tarayıcı öğeyi sürüklemeye başlıyor, tıklama hiç
 * oluşmuyordu. Kural sayfa kökünde tek yerdedir; bilerek sürüklenen öğe (`draggable="true"`) ve seçili metin etkilenmez.
 */
export function preventLinkAndImageDrag(doc: Document): void {
    doc.addEventListener('dragstart', (event) => {
        const target = event.target;

        if (target instanceof Element && target.closest('a, img, picture, svg') && !target.closest('[draggable="true"]')) {
            event.preventDefault();
        }
    });
}
