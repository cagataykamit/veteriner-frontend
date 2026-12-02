import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { Popover, PopoverModule } from 'primeng/popover';
import { ToastModule } from 'primeng/toast';
import { AuthService } from '@/app/core/auth/auth.service';
import { ExampleClinicClearDialogComponent } from '@/app/entities/example-clinic/components/example-clinic-clear-dialog.component';
import { ExampleClinicStatusStore } from '@/app/entities/example-clinic/services/example-clinic-status.store';

/**
 * Üst çubukta "Örnek veri" rozeti (ASAMA8 §6.1 madde 4): kurumda örnek klinik verisi varken her sayfada görünür. Tıklanınca kısa
 * açıklama ve "Örnek veriyi temizle" eylemi açılır (ortak onay penceresi); temizlenince rozet kaybolur. Durum oturumdaki kiracı
 * için bir kez yüklenir (`ExampleClinicStatusStore`); kiracı değişince yeniden.
 */
@Component({
    selector: 'app-example-clinic-badge',
    standalone: true,
    imports: [ButtonModule, PopoverModule, ToastModule, ExampleClinicClearDialogComponent],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    // Kutusuz host: örnek veri yokken üst çubukta aralık bırakmaz.
    host: { class: 'contents' },
    template: `
        @if (status.exampleData()) {
            <button
                type="button"
                class="inline-flex items-center gap-1.5 h-8 px-2 sm:px-3 rounded-full border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold whitespace-nowrap cursor-pointer hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50"
                aria-haspopup="dialog"
                [attr.aria-expanded]="open()"
                (click)="panel.toggle($event)"
                data-testid="example-clinic-badge"
            >
                <!-- Telefonda simge yok: üst çubuk sığsın (MOBILE-004). -->
                <i class="pi pi-database text-xs hidden sm:inline" aria-hidden="true"></i>Örnek veri
            </button>
        }

        <!-- Panel, pencere ve bildirim akış dışında ve koşulun dışında: temizlenince rozet kalkar, açık panel sökülmez, bildirim görünür. -->
        <div class="absolute">
            <p-popover #panel styleClass="layout-topbar-panel layout-topbar-example-panel" ariaLabel="Örnek klinik verisi">
                <div class="p-4 flex flex-col gap-3" data-testid="example-clinic-badge-panel">
                    <span class="font-semibold">Örnek klinik verisi</span>
                    <p class="m-0 text-sm text-muted-color">
                        Kurumunuzda denemek için yüklenen örnek müşteri, hasta ve kayıtlar var. Kendi verinizle çalışmaya hazır olduğunuzda tek seferde temizleyebilirsiniz; kendi eklediğiniz kayıtlar silinmez.
                    </p>
                    @if (status.canManage()) {
                        <button pButton type="button" size="small" severity="secondary" class="self-start" (click)="openDialog()" data-testid="example-clinic-badge-clear"><i class="p-button-icon pi pi-trash"></i>Örnek veriyi temizle</button>
                    } @else {
                        <p class="m-0 text-sm" data-testid="example-clinic-badge-admin">Kurum yöneticiniz temizleyebilir.</p>
                    }
                </div>
            </p-popover>

            <app-example-clinic-clear-dialog [(visible)]="dialogVisible" [counts]="status.exampleData()" source="topbar" />
            <p-toast position="top-right" />
        </div>
    `
})
export class AppExampleClinicBadge {
    readonly status = inject(ExampleClinicStatusStore);
    private readonly auth = inject(AuthService);
    private readonly panel = viewChild<Popover>('panel');

    readonly dialogVisible = signal(false);
    readonly open = computed(() => this.panel()?.overlayVisible() ?? false);

    constructor() {
        // Giriş, klinik değişimi ve belirteç yenilemede çağrılır; depo aynı kiracı için yeniden istek atmaz.
        effect(() => {
            this.auth.getAccessToken();
            untracked(() => this.status.ensureLoaded());
        });
    }

    openDialog(): void {
        this.panel()?.hide();
        this.dialogVisible.set(true);
    }
}
