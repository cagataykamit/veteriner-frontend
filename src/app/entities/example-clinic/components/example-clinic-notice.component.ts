import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { IMPORTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { ExampleClinicClearDialogComponent } from '@/app/entities/example-clinic/components/example-clinic-clear-dialog.component';
import { ExampleClinicStatusStore } from '@/app/entities/example-clinic/services/example-clinic-status.store';

/**
 * Veri içe aktarma sayfalarının üstünde (ASAMA8 §6.1 madde 4): kurumda örnek klinik verisi varsa kendi veriyi aktarmadan önce
 * temizlemeyi önerir ve ortak onay penceresini açar. Örnek veri yoksa ya da durum bilinmiyorsa hiçbir şey çizilmez.
 */
@Component({
    selector: 'app-example-clinic-notice',
    standalone: true,
    imports: [ButtonModule, ToastModule, ExampleClinicClearDialogComponent],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (status.exampleData(); as counts) {
            <div class="mb-4 rounded-border border border-primary-200 bg-primary-50 px-4 py-3 dark:border-primary-800 dark:bg-primary-950/40" role="status" data-testid="example-clinic-notice">
                <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <div class="flex items-start gap-3 min-w-0 flex-1 basis-80">
                        <i class="pi pi-info-circle text-primary mt-0.5" aria-hidden="true"></i>
                        <p class="m-0 text-sm text-surface-900 dark:text-surface-0">
                            Kurumunuzda örnek klinik verisi var. Kendi verinizi aktarmadan önce temizlemenizi öneririz; kendi eklediğiniz kayıtlar silinmez.
                        </p>
                    </div>
                    @if (status.canManage()) {
                        <button pButton type="button" size="small" severity="secondary" (click)="dialogVisible.set(true)" data-testid="example-clinic-notice-clear"><i class="p-button-icon pi pi-trash"></i>Örnek veriyi temizle</button>
                    } @else {
                        <span class="text-sm text-muted-color">Kurum yöneticiniz temizleyebilir.</span>
                    }
                </div>
            </div>
            <app-example-clinic-clear-dialog [(visible)]="dialogVisible" [counts]="counts" [source]="importsRoute" />
        }
        <!-- Koşulun dışında: temizlenince uyarı kalkar, bildirim görünür kalır. -->
        <p-toast position="top-right" />
    `
})
export class ExampleClinicNoticeComponent implements OnInit {
    readonly status = inject(ExampleClinicStatusStore);
    readonly dialogVisible = signal(false);
    readonly importsRoute = IMPORTS_ROUTE;

    ngOnInit(): void {
        this.status.ensureLoaded();
    }
}
