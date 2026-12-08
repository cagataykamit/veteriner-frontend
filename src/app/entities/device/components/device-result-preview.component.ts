import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { DeviceResultsService } from '@/app/entities/device/services/device-results.service';
import { pxToRem } from '@/app/shared/utils/root-scale.utils';

/**
 * Cihazdan gelen görüntünün küçük önizlemesi. PNG kimlikli istekle blob olarak alınır (adres `<img src>`'ye yazılmaz);
 * nesne adresi bileşen kapanınca ya da kayıt değişince bırakılır. Önizleme yoksa ya da alınamazsa simge gösterilir.
 */
@Component({
    selector: 'app-device-result-preview',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'inline-flex shrink-0' },
    template: `
        <span class="inline-flex items-center justify-center overflow-hidden rounded-border border border-surface-200 dark:border-surface-700 bg-surface-950" [style.width.rem]="rem(size())" [style.height.rem]="rem(size())" data-testid="device-result-preview">
            @if (url(); as u) {
                <img [src]="u" [alt]="alt()" class="block w-full h-full object-contain" />
            } @else {
                <i [class]="failed() ? 'pi pi-image text-surface-400' : 'pi pi-spin pi-spinner text-surface-400'" aria-hidden="true"></i>
                <span class="sr-only">{{ failed() ? 'Önizleme yok' : 'Önizleme yükleniyor' }}</span>
            }
        </span>
    `
})
export class DeviceResultPreviewComponent {
    readonly resultId = input.required<string>();
    readonly alt = input('Cihaz görüntüsü önizlemesi');
    /** Kenar uzunluğu, 14 px köke göre px (geniş ekranda kökle büyür). */
    readonly size = input(64);
    protected readonly rem = pxToRem;

    private readonly service = inject(DeviceResultsService);
    readonly url = signal<string | null>(null);
    readonly failed = signal(false);
    private sub: Subscription | null = null;

    constructor() {
        effect(() => {
            const id = this.resultId();

            untracked(() => this.load(id));
        });
        inject(DestroyRef).onDestroy(() => {
            this.sub?.unsubscribe();
            this.release();
        });
    }

    private load(id: string): void {
        this.sub?.unsubscribe();
        this.release();
        this.failed.set(false);
        this.sub = this.service.preview(id).subscribe({
            next: (blob) => this.url.set(URL.createObjectURL(blob)),
            error: () => this.failed.set(true)
        });
    }

    private release(): void {
        const u = this.url();

        if (u) {
            URL.revokeObjectURL(u);
            this.url.set(null);
        }
    }
}
