import { computed, inject, Injectable, signal } from '@angular/core';
import { AuthService } from '@/app/core/auth/auth.service';
import { resolveTenantIdFromJwt } from '@/app/core/auth/jwt-tenant.utils';
import { SUBSCRIPTIONS_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import type { ExampleClinicDataCountsDto, ExampleClinicStatusDto } from '@/app/entities/example-clinic/models/example-clinic-api.model';
import { ExampleClinicService } from '@/app/entities/example-clinic/services/example-clinic.service';

/**
 * Kiracıda örnek klinik verisi var mı (`EXAMPLE_CLINIC_API_CONTRACT.md` §10.2): üst çubuk rozeti, içe aktarma uyarısı ve Abonelik
 * kartı aynı durumu okur. Durum kiracı başına bir kez yüklenir; temizlik ya da yükleme sonrası güncellenir (her sayfada istek yok).
 * Durum ucu `Subscriptions.Manage` ister: yetkisiz kullanıcıda istek atılmaz, durum bilinmez (rozet ve uyarı görünmez).
 */
@Injectable({ providedIn: 'root' })
export class ExampleClinicStatusStore {
    private readonly exampleClinic = inject(ExampleClinicService);
    private readonly auth = inject(AuthService);

    private readonly statusSignal = signal<ExampleClinicStatusDto | null>(null);
    /** Durumu yüklenmiş (ya da yüklenmekte olan) kiracı. */
    private loadedTenantId: string | null = null;

    /** Son okunan durum; okunmadıysa ya da okunamadıysa `null`. */
    readonly status = this.statusSignal.asReadonly();

    /** Temizleyebilir mi: sözleşme §10, `Subscriptions.Manage` (sahip ve yönetici). */
    readonly canManage = computed(() => !!this.auth.getAccessToken() && this.auth.hasOperationClaim(SUBSCRIPTIONS_MANAGE_CLAIM));

    /** Temizlenecek örnek veri varsa sayıları; yoksa ya da bilinmiyorsa `null`. */
    readonly exampleData = computed<ExampleClinicDataCountsDto | null>(() => {
        const status = this.statusSignal();

        return status?.hasExampleData ? status.counts : null;
    });

    /** Oturumdaki kiracının durumunu bir kez yükler; kiracı değişirse (klinik/hesap değişimi) yeniden. */
    ensureLoaded(): void {
        // Kliniksiz platform yöneticisi oturumunda kurum verisi yok.
        const tenantId = this.canManage() && !this.auth.isPlatformOnlySession() ? resolveTenantIdFromJwt(this.auth.getAccessToken()) : null;

        if (tenantId === this.loadedTenantId) {
            return;
        }

        this.loadedTenantId = tenantId;
        this.statusSignal.set(null);

        if (tenantId) {
            this.refresh();
        }
    }

    /** Durumu yeniden okur (yükleme sonrası ya da başka sekmede silinmişse). Okunamazsa durum bilinmez sayılır. */
    refresh(): void {
        const tenantId = this.loadedTenantId;

        this.exampleClinic.getStatus().subscribe({
            next: (status) => {
                if (tenantId === this.loadedTenantId) {
                    this.statusSignal.set(status);
                }
            },
            error: () => {
                if (tenantId === this.loadedTenantId) {
                    this.statusSignal.set(null);
                }
            }
        });
    }

    /** Temizlik başarılı: rozet ve uyarı hemen kaybolur. */
    markCleared(): void {
        this.statusSignal.set(null);
    }
}
