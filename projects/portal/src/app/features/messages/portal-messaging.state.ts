import { computed, inject, Injectable, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { PortalMessagesApi, PortalMessagingStatus } from './portal-messages.api';

/**
 * Seçili kliniğin mesajlaşma durumu: üst çubuktaki simge ve okunmamış sayısı ile mesaj sayfaları aynı değeri kullanır. Kabuk belirli
 * aralıkla, konuşma sayfası okudukça yeniler. Alınamazsa son değer kalır (simge kaybolmaz).
 */
@Injectable({ providedIn: 'root' })
export class PortalMessagingState {
    private readonly api = inject(PortalMessagesApi);
    private readonly loaded = signal<{ readonly linkId: string; readonly status: PortalMessagingStatus } | null>(null);
    private request: Subscription | null = null;

    readonly status = computed(() => this.loaded()?.status ?? null);
    readonly canWrite = computed(() => this.status()?.canWrite === true);
    /** Mesajlar girişi: yazılabiliyorsa ya da okunacak eski yazışma varsa. */
    readonly isVisible = computed(() => this.canWrite() || this.status()?.hasConversations === true);
    readonly unreadCount = computed(() => this.status()?.unreadConversationCount ?? 0);

    /** Klinik değişince önceki kliniğin durumu hemen düşer. */
    refresh(linkId: string | null): void {
        this.request?.unsubscribe();

        if (this.loaded()?.linkId !== linkId) {
            this.loaded.set(null);
        }

        if (linkId) {
            this.request = this.api.status(linkId).subscribe({ next: (status) => this.loaded.set({ linkId, status }), error: () => undefined });
        }
    }
}
