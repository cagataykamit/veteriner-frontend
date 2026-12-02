import { Component, computed, effect, inject, input, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TODAY_ROUTE } from '@/app/core/routing/panel-navigation';
import { ExampleClinicClearDialogComponent } from '@/app/entities/example-clinic/components/example-clinic-clear-dialog.component';
import { ExampleClinicSummaryComponent } from '@/app/entities/example-clinic/components/example-clinic-summary.component';
import { exampleClinicDeactivatedProducts, exampleClinicSummaryShortText } from '@/app/entities/example-clinic/data/example-clinic.mapper';
import type { ExampleClinicDataCountsDto, ExampleClinicLoadSummaryDto } from '@/app/entities/example-clinic/models/example-clinic-api.model';
import { ExampleClinicError, ExampleClinicService } from '@/app/entities/example-clinic/services/example-clinic.service';
import { ExampleClinicStatusStore } from '@/app/entities/example-clinic/services/example-clinic-status.store';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

/**
 * Abonelik sayfasında "Örnek Veteriner Kliniği" kartı (ADR-002): boş başlayan deneme kiracısı örnek kliniği sonradan yükler
 * (TRIAL-002); örnek verisi olan kiracı onu kalıcı olarak temizler (`EXAMPLE_CLINIC_API_CONTRACT.md` §10). Durum ortak depodan
 * (`ExampleClinicStatusStore`; üst çubuk rozeti ve içe aktarma uyarısıyla aynı) okunur; okunamazsa yalnız yükleme eylemi kalır ve
 * 409 (dolu kurum / deneme dışı) yanıtında düğme gizlenir. Temizlik onayı ortak pencerededir.
 */
@Component({
    selector: 'app-example-clinic-load-card',
    standalone: true,
    imports: [ButtonModule, RouterLink, ExampleClinicSummaryComponent, ExampleClinicClearDialogComponent],
    // Gösterilecek bir şey yoksa ızgarada boş satır (aralık) bırakmasın.
    host: { '[class.hidden]': '!visible()' },
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (visible()) {
            <div class="card mb-0" data-testid="example-clinic-load-card">
                <h5 class="mt-0 mb-3">Örnek Veteriner Kliniği</h5>
                @if (cleared(); as c) {
                    <p class="text-sm text-muted-color mt-0 mb-3" data-testid="example-clinic-cleared">Örnek veriler kalıcı olarak silindi. Kurumunuz kendi verilerinizle çalışmaya hazır.</p>
                    <app-example-clinic-summary [summary]="c" [note]="false" />
                    @if (deactivatedProducts(c) > 0) {
                        <p class="text-sm text-muted-color mt-3 mb-0">{{ deactivatedProducts(c) }} örnek ürün kendi kayıtlarınızda kullanıldığı için silinmedi, pasife alındı.</p>
                    }
                } @else if (summary(); as s) {
                    <p class="text-sm text-muted-color mt-0 mb-3" data-testid="example-clinic-loaded">Örnek klinik yüklendi. Bugün ekranında randevuları ve bekleyen işleri görebilirsiniz.</p>
                    <app-example-clinic-summary [summary]="s" />
                    <div class="mt-3">
                        <a [routerLink]="todayRoute" class="no-underline">
                            <button pButton type="button" severity="secondary"><i class="p-button-icon pi pi-calendar"></i>Bugün'e git</button>
                        </a>
                    </div>
                } @else if (exampleData(); as counts) {
                    <p class="text-sm text-muted-color mt-0 mb-3" data-testid="example-clinic-present">
                        Kurumunuzda örnek klinik verisi var. Kendi verilerinizle çalışmaya hazır olduğunuzda örnek veriyi tek seferde temizleyebilirsiniz; kendi eklediğiniz müşteri, hasta ve ürünler etkilenmez.
                    </p>
                    <app-example-clinic-summary [summary]="counts" />
                    <div class="mt-3 flex flex-wrap gap-2">
                        <a [routerLink]="todayRoute" class="no-underline">
                            <button pButton type="button" severity="secondary"><i class="p-button-icon pi pi-calendar"></i>Bugün'e git</button>
                        </a>
                        <button pButton type="button" severity="danger" [outlined]="true" (click)="openClearConfirm()" data-testid="example-clinic-clear-button"><i class="p-button-icon pi pi-trash"></i>Örnek veriyi temizle</button>
                    </div>
                } @else {
                    <p class="text-sm text-muted-color mt-0 mb-3">
                        Boş klinikle başladıysanız örnek müşteri, hasta, randevu, muayene, aşı, ödeme ve stok kayıtlarıyla dolu bir klinik yükleyip ürünü ilk dakikadan deneyebilirsiniz. Veriler tamamen sentetiktir, gerçek müşteri verisi içermez ve
                        "ÖRNEK" olarak işaretlidir. Yalnız henüz müşteri ya da hasta kaydı olmayan kuruma yüklenir.
                    </p>
                    @if (!blocked()) {
                        <button pButton type="button" [disabled]="loading()" (click)="load()" data-testid="example-clinic-load-button"><i class="p-button-icon" [class]="loading() ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>Örnek Veteriner Kliniğini yükle</button>
                    }
                    @if (error()) {
                        <p class="text-sm mt-3 mb-0" [class.text-danger]="!blocked()" [class.text-muted-color]="blocked()" role="alert" data-testid="example-clinic-error">{{ error() }}</p>
                    }
                }
            </div>

            <app-example-clinic-clear-dialog [(visible)]="clearConfirmVisible" [counts]="exampleData()" (cleared)="onCleared($event)" />
        }
    `
})
export class ExampleClinicLoadCardComponent {
    /** Özet `canManageSubscription` + JWT `Subscriptions.Manage`. */
    readonly canManage = input(false);
    /** Yükleme yalnız aktif deneme (Trialing) aboneliğinde çalışır (sözleşme §1). */
    readonly trialing = input(false);
    /** Salt okunur/iptal kiracıda yazma kapalı: durum okunmaz, temizlik sunulmaz (sözleşme §10). */
    readonly writable = input(true);

    readonly loading = signal(false);
    readonly summary = signal<ExampleClinicLoadSummaryDto | null>(null);
    readonly error = signal<string | null>(null);
    /** 409: kurum dolu ya da deneme dışı — düğme gizlenir, açıklama kalır. */
    readonly blocked = signal(false);

    private readonly exampleClinic = inject(ExampleClinicService);
    private readonly statusStore = inject(ExampleClinicStatusStore);
    private readonly messageService = inject(MessageService);

    readonly status = this.statusStore.status;
    readonly cleared = signal<ExampleClinicDataCountsDto | null>(null);
    readonly clearConfirmVisible = signal(false);

    /** Temizlenecek örnek veri varsa sayıları; salt okunur kiracıda temizlik sunulmaz. */
    readonly exampleData = computed(() => (this.writable() ? this.statusStore.exampleData() : null));

    readonly visible = computed(() => this.canManage() && (this.trialing() || this.exampleData() !== null || this.cleared() !== null));
    readonly todayRoute = TODAY_ROUTE;
    readonly deactivatedProducts = exampleClinicDeactivatedProducts;

    constructor() {
        effect(() => {
            if (this.canManage() && this.writable()) {
                untracked(() => this.statusStore.ensureLoaded());
            }
        });
    }

    load(): void {
        if (this.loading() || this.blocked()) {
            return;
        }

        this.loading.set(true);
        this.error.set(null);
        this.exampleClinic.load().subscribe({
            next: (s) => {
                this.loading.set(false);
                this.summary.set(s);
                this.statusStore.refresh();
                addTracedToast(this.messageService, 'ExampleClinicLoadCard', '/panel/settings/subscription', {
                    severity: 'success',
                    summary: 'Örnek Veteriner Kliniği yüklendi',
                    detail: exampleClinicSummaryShortText(s),
                    life: 6000
                });
            },
            error: (e: unknown) => {
                this.loading.set(false);
                this.error.set(e instanceof Error ? e.message : 'Örnek klinik yüklenemedi.');
                this.blocked.set(e instanceof ExampleClinicError && e.isBlocking);
            }
        });
    }

    openClearConfirm(): void {
        this.clearConfirmVisible.set(true);
    }

    /** Ortak pencere sildi: kart silinen sayıları gösterir. */
    onCleared(counts: ExampleClinicDataCountsDto): void {
        this.summary.set(null);
        this.cleared.set(counts);
    }
}
