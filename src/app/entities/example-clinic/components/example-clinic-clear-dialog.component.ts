import { Component, inject, input, model, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { ExampleClinicSummaryComponent } from '@/app/entities/example-clinic/components/example-clinic-summary.component';
import { exampleClinicDeactivatedProducts, exampleClinicOtherRecords, exampleClinicSummaryShortText } from '@/app/entities/example-clinic/data/example-clinic.mapper';
import type { ExampleClinicDataCountsDto } from '@/app/entities/example-clinic/models/example-clinic-api.model';
import { ExampleClinicError, ExampleClinicService } from '@/app/entities/example-clinic/services/example-clinic.service';
import { ExampleClinicStatusStore } from '@/app/entities/example-clinic/services/example-clinic-status.store';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

/**
 * "Örnek veriyi kalıcı olarak sil" onayı (`EXAMPLE_CLINIC_API_CONTRACT.md` §10.3). Abonelik kartı, içe aktarma uyarısı ve üst
 * çubuk rozeti bu tek pencereyi açar. Silinince ortak durum güncellenir (rozet ve uyarı kaybolur) ve `cleared` silinen sayıları
 * verir; örnek veri zaten silinmişse pencere kapanır, durum yenilenir.
 */
@Component({
    selector: 'app-example-clinic-clear-dialog',
    standalone: true,
    imports: [ButtonModule, DialogModule, DialogFocusReturnDirective, ExampleClinicSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog header="Örnek veriyi kalıcı olarak sil" [modal]="true" [dismissableMask]="!clearing()" [closable]="!clearing()" [style]="{ width: 'min(40rem, 95vw)' }" [visible]="visible()" (visibleChange)="visible.set($event)" (onShow)="clearError.set(null)">
            @if (counts(); as c) {
                <p class="mt-0 mb-3">Aşağıdaki örnek kayıtlar ve bunlara bağlı her şey kalıcı olarak silinecek. <strong>Bu işlem geri alınamaz.</strong></p>
                <app-example-clinic-summary [summary]="c" [note]="false" />
                <ul class="text-sm text-muted-color mt-3 mb-0 pl-5 list-disc" data-testid="example-clinic-clear-notes">
                    <li>Örnek müşteri ve hastalara sonradan eklediğiniz muayene, ödeme, randevu gibi kayıtlar da silinir.</li>
                    @if (otherRecords(c) > 0) {
                        <li>Bunlara bağlı {{ otherRecords(c) }} kayıt daha (ziyaret, reçete, görüntüleme, yatış vb.) silinir.</li>
                    }
                    @if (deactivatedProducts(c) > 0) {
                        <li data-testid="example-clinic-clear-deactivated">{{ deactivatedProducts(c) }} örnek ürün kendi kayıtlarınızda kullanıldığı için silinmez, pasife alınır.</li>
                    }
                    <li>Kendi eklediğiniz müşteri, hasta ve ürünler etkilenmez.</li>
                </ul>
                @if (clearError()) {
                    <p class="text-danger mt-3 mb-0" role="alert" data-testid="example-clinic-clear-error">{{ clearError() }}</p>
                }
            }
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="visible.set(false)" [disabled]="clearing()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="button" severity="danger" [disabled]="clearing()" (click)="clear()" data-testid="example-clinic-clear-confirm"><i class="p-button-icon" [class]="clearing() ? 'pi pi-spin pi-spinner' : 'pi pi-trash'"></i>Kalıcı olarak sil</button>
            </ng-template>
        </p-dialog>
    `
})
export class ExampleClinicClearDialogComponent {
    readonly visible = model(false);
    /** Silinecek sayılar (durum sorgusu). */
    readonly counts = input<ExampleClinicDataCountsDto | null>(null);
    /** Toast izinde kaynak ekran (ör. `/panel/imports`). */
    readonly source = input('/panel/settings/subscription');
    /** Silinen ve pasife alınan sayılar. */
    readonly cleared = output<ExampleClinicDataCountsDto>();

    readonly clearing = signal(false);
    readonly clearError = signal<string | null>(null);
    readonly deactivatedProducts = exampleClinicDeactivatedProducts;
    readonly otherRecords = exampleClinicOtherRecords;

    private readonly exampleClinic = inject(ExampleClinicService);
    private readonly status = inject(ExampleClinicStatusStore);
    private readonly messageService = inject(MessageService);

    clear(): void {
        if (this.clearing()) {
            return;
        }

        this.clearing.set(true);
        this.clearError.set(null);
        this.exampleClinic.clear().subscribe({
            next: (counts) => {
                this.clearing.set(false);
                this.visible.set(false);
                this.status.markCleared();
                this.cleared.emit(counts);
                addTracedToast(this.messageService, 'ExampleClinicClearDialog', this.source(), {
                    severity: 'success',
                    summary: 'Örnek veriler silindi',
                    detail: exampleClinicSummaryShortText(counts),
                    life: 6000
                });
            },
            error: (e: unknown) => {
                this.clearing.set(false);

                if (e instanceof ExampleClinicError && e.isNotLoaded) {
                    // Başka sekmede/oturumda zaten silinmiş: pencere kapanır, ortak durum yenilenir.
                    this.visible.set(false);
                    this.status.refresh();
                    addTracedToast(this.messageService, 'ExampleClinicClearDialog', this.source(), { severity: 'info', summary: 'Örnek veri yok', detail: e.message, life: 5000 });

                    return;
                }

                this.clearError.set(e instanceof Error ? e.message : 'Örnek veri temizlenemedi.');
            }
        });
    }
}
