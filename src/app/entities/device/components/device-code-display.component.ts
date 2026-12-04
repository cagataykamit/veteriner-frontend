import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';

/** Cihaz numarasının büyük, okunur ve kopyalanabilir gösterimi; cihazda hasta kimliği alanına bu numara yazılır. */
@Component({
    selector: 'app-device-code-display',
    standalone: true,
    imports: [ButtonModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-2xl font-semibold tracking-[0.2em] text-surface-900 dark:text-surface-0 tabular-nums" [attr.aria-label]="'Cihaz numarası ' + code()" data-testid="device-code-value">{{ code() }}</span>
            <button pButton type="button" severity="secondary" [outlined]="true" size="small" (click)="copy()" data-testid="device-code-copy"><i class="pi pi-copy"></i>{{ copied() ? 'Kopyalandı' : 'Kopyala' }}</button>
        </div>
    `
})
export class DeviceCodeDisplayComponent {
    readonly code = input.required<string>();
    readonly copied = signal(false);

    copy(): void {
        void navigator.clipboard?.writeText(this.code()).then(() => {
            this.copied.set(true);
            setTimeout(() => this.copied.set(false), 2000);
        });
    }
}
