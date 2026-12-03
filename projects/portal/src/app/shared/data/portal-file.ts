/** Tarayıcıya dosyayı kaydettirir (geçici nesne adresi, tıklamadan sonra bırakılır). Takvim dosyası ve sonuç dosyaları aynı yolu kullanır. */
export function savePortalFile(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
}
