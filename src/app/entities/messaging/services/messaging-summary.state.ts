import { computed, inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import type { MessagingSummary } from '@/app/entities/messaging/models/messaging.model';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';

/**
 * Mesajlaşma özeti tek yerde: menü satırı ve sayısı, Bugün çipi ve Mesajlar başlığı aynı değeri gösterir. Menü sayacı 60 saniyede bir
 * yeniler (`MenuBadgeService`); Mesajlar sayfası ve ayar anahtarı kendi işleminden sonra hemen yeniler. Hata olursa son değer kalır.
 */
@Injectable({ providedIn: 'root' })
export class MessagingSummaryState {
    private readonly service = inject(MessagingService);

    readonly summary = signal<MessagingSummary | null>(null);
    /** Klinik mesajlaşmayı açtı; bilinmiyorken `false` (menü satırı ve çip görünmez). */
    readonly isEnabled = computed(() => this.summary()?.isEnabled === true);
    /** Mesajlaşma kapalıyken 0: menüde ve Bugün'de sayı da görünmez. */
    readonly awaitingCount = computed(() => (this.isEnabled() ? (this.summary()?.awaitingClinicCount ?? 0) : 0));

    load(): Observable<MessagingSummary> {
        return this.service.summary().pipe(tap((s) => this.summary.set(s)));
    }

    refresh(): void {
        this.load().subscribe({ error: () => undefined });
    }

    /** Aktif klinik ya da oturum değişti. */
    clear(): void {
        this.summary.set(null);
    }
}
