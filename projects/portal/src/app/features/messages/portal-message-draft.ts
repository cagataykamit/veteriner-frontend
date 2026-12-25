import { computed, signal } from '@angular/core';
import { PORTAL_MESSAGE_FILE_ACCEPT, PORTAL_MESSAGE_FILE_MAX_BYTES, PORTAL_MESSAGE_FILES_MAX } from './portal-messages.format';

/**
 * Yazılan mesaj: metin, dosyalar ve istek anahtarı. Anahtar içerik değişmedikçe aynı kalır; bağlantı koparsa yeniden gönderim aynı mesajı
 * ikinci kez yazmaz. Dosya denetimi yalnız erken bilgi içindir, asıl denetim sunucudadır.
 */
export class PortalMessageDraft {
    readonly text = signal('');
    readonly files = signal<readonly File[]>([]);
    readonly fileError = signal<string | null>(null);
    readonly isEmpty = computed(() => !this.text().trim() && this.files().length === 0);
    requestId = crypto.randomUUID();

    setText(text: string): void {
        this.text.set(text);
        this.requestId = crypto.randomUUID();
    }

    addFiles(picker: HTMLInputElement): void {
        const allowed = PORTAL_MESSAGE_FILE_ACCEPT.split(',');
        const room = PORTAL_MESSAGE_FILES_MAX - this.files().length;
        const picked = [...(picker.files ?? [])];
        const accepted = picked.filter((f) => allowed.includes(f.type.toLowerCase()) && f.size > 0 && f.size <= PORTAL_MESSAGE_FILE_MAX_BYTES);

        // Aynı dosya yeniden seçilebilsin.
        picker.value = '';
        this.setFiles([...this.files(), ...accepted.slice(0, room)]);

        if (accepted.length < picked.length) {
            this.fileError.set('Yalnız fotoğraf (JPEG, PNG, WebP) ve PDF, dosya başına en çok 15 MB gönderilebilir.');
        } else if (accepted.length > room) {
            this.fileError.set(`Bir mesaja en çok ${PORTAL_MESSAGE_FILES_MAX} dosya eklenebilir.`);
        }
    }

    removeFile(index: number): void {
        this.setFiles(this.files().filter((_, i) => i !== index));
    }

    clear(): void {
        this.setText('');
        this.setFiles([]);
    }

    private setFiles(files: readonly File[]): void {
        this.files.set(files);
        this.fileError.set(null);
        this.requestId = crypto.randomUUID();
    }
}
