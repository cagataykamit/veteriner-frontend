import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Observable, Subscription } from 'rxjs';

/**
 * Cep belgesi düğmelerinin ortak durumu: pencere açılınca belge verisini yükler; yükleniyor/hata/değer sinyalleri. Her açılışta
 * yeniden yüklenir (çıktı güncel kayıtla basılır). Bileşen alanı olarak oluşturulmalı (enjeksiyon bağlamı).
 */
export class PocketDocumentLoader<T> {
    readonly visible = signal(false);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly value = signal<T | null>(null);

    private readonly destroyRef = inject(DestroyRef);
    private subscription: Subscription | null = null;

    constructor(
        private readonly fetch: () => Observable<T>,
        private readonly fallbackError: string
    ) {}

    open(): void {
        this.visible.set(true);
        this.load();
    }

    load(): void {
        this.subscription?.unsubscribe();
        this.loading.set(true);
        this.error.set(null);
        this.value.set(null);
        this.subscription = this.fetch()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (v) => {
                    this.value.set(v);
                    this.loading.set(false);
                },
                error: (e: unknown) => {
                    this.error.set(e instanceof Error && e.message ? e.message : this.fallbackError);
                    this.loading.set(false);
                }
            });
    }
}
