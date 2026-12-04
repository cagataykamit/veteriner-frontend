import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DeviceCodeDisplayComponent } from '@/app/entities/device/components/device-code-display.component';
import { DeviceCodesService } from '@/app/entities/device/services/device-codes.service';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';

/**
 * "İstendi" durumundaki lab isteminin cihaz numarası (sözleşme §6). Bu numarayla gelen cihaz sonucu istemi doldurur.
 * Okuma ucu yok; numara alma tekrar çağrıda aynı numarayı döndüğü için düğme mevcut numarayı da gösterir.
 * Durum, izin (`LabResults.Create`) ve paket denetimi çağırandadır.
 */
@Component({
    selector: 'app-lab-request-device-code',
    standalone: true,
    imports: [ButtonModule, DeviceCodeDisplayComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <section class="card mb-0" aria-labelledby="lab-device-code-title" data-testid="lab-request-device-code">
            <h5 id="lab-device-code-title" class="mt-0 mb-1">Cihazdan sonuç</h5>
            @if (code(); as c) {
                <p class="mt-0 mb-2 text-sm text-muted-color">Cihazda hasta kimliği alanına bu numarayı yazın; sonuç bu isteme kendiliğinden işlenir.</p>
                <app-device-code-display [code]="c" />
            } @else {
                <p class="mt-0 mb-3 text-sm text-muted-color">Sonuç cihazdan gelecekse bu istem için numara alın ve cihaza girin. Daha önce alındıysa aynı numara gösterilir.</p>
                <button pButton type="button" size="small" [outlined]="true" [disabled]="busy()" (click)="assign()" data-testid="lab-request-device-code-assign"><i class="pi pi-hashtag"></i>Cihaz numarası al</button>
            }
            @if (error(); as e) {
                <p class="text-sm text-danger mt-2 mb-0" role="alert">{{ e }}</p>
            }
        </section>
    `
})
export class LabRequestDeviceCodeComponent {
    readonly labResultId = input.required<string>();

    private readonly codes = inject(DeviceCodesService);
    readonly code = signal<string | null>(null);
    readonly busy = signal(false);
    readonly error = signal<string | null>(null);

    constructor() {
        // Aynı sayfa başka isteme geçince önceki istemin numarası kalmaz.
        effect(() => {
            this.labResultId();
            untracked(() => {
                this.code.set(null);
                this.error.set(null);
            });
        });
    }

    assign(): void {
        this.busy.set(true);
        this.error.set(null);
        this.codes.assignLabRequestCode(this.labResultId()).subscribe({
            next: (c) => {
                this.code.set(c.code);
                this.busy.set(false);
            },
            error: (e: unknown) => {
                this.error.set(panelHttpFailureMessage(e, 'Cihaz numarası alınamadı.'));
                this.busy.set(false);
            }
        });
    }
}
