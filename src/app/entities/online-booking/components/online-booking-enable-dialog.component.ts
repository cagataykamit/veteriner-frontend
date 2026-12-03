import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { catchError, forkJoin, map, of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { ONLINE_BOOKING_SETTINGS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import type { OnlineBookingSettingsVm } from '@/app/entities/online-booking/models/online-booking.model';
import { AppointmentReasonsService, OnlineBookingService } from '@/app/entities/online-booking/services/online-booking.service';
import { onlineBookingGaps, onlineBookingReadiness, onlineBookingReadinessIcon, type OnlineBookingReadinessItem } from '@/app/entities/online-booking/utils/online-booking-readiness.utils';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';

/** Pencere açıldı: kayıtlı ayar ve sitede Randevu sayfası seçimi (yalnız site bağlamında anlamlı). */
export interface OnlineBookingEnabledEvent {
    readonly settings: OnlineBookingSettingsVm;
    readonly sitePage: boolean;
}

/**
 * "Online randevuyu aç" penceresi: özelliğin sonucunun göründüğü her yer (site sihirbazı, talepler, Ayarlar kartı) aynısını açar.
 * Ne işe yaradığını ve kurulum kontrolünü (`online-booking-readiness`, ayar sayfasıyla aynı kural) gösterir; eksik açmaya engel
 * değildir. Açınca yalnız `isEnabled` değişir, diğer ayarlar kayıttaki gibi gider. Site bağlamında (`siteOptions`) sitede Randevu
 * sayfası ve en yakın müsait saatler de buradan seçilir; Randevu sayfası taslağa yazılır, bunu çağıran yapar. Yazma `Clinics.Update`
 * ve salt okunur kiracı durumuna bağlıdır.
 */
@Component({
    selector: 'app-online-booking-enable-dialog',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, RouterLink, ButtonModule, CheckboxModule, DialogModule, DialogFocusReturnDirective, AppLoadingStateComponent],
    template: `
        <p-dialog header="Online randevuyu aç" [modal]="true" [dismissableMask]="!saving()" [closable]="!saving()" [style]="{ width: 'min(520px, 95vw)' }" [(visible)]="visible" (onShow)="load()">
            <p class="mt-0 mb-4 text-muted-color">Hasta sahipleri sitenizden ya da size özel bağlantıdan randevu talebi gönderir. Talep, siz onaylayınca randevuya dönüşür; onayınız olmadan takviminize hiçbir şey girmez.</p>
            @if (blockedReason(); as reason) {
                <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-4" role="status" data-testid="enable-blocked">{{ reason }}</p>
            }
            @if (loading()) {
                <app-loading-state message="Kurulum kontrol ediliyor…" />
            } @else if (loadError()) {
                <p class="text-danger m-0" role="alert">{{ loadError() }}</p>
            } @else {
                <ul class="list-none m-0 p-0 flex flex-col gap-3" data-testid="enable-readiness">
                    @for (item of readiness(); track item.key) {
                        <li class="flex items-start gap-3" [attr.data-level]="item.level">
                            <i class="pi mt-1" [class]="icon(item)" aria-hidden="true"></i>
                            <div class="flex flex-col gap-1">
                                <span class="font-medium">{{ item.title }}</span>
                                <span class="text-sm text-muted-color">{{ item.detail }}</span>
                            </div>
                        </li>
                    }
                </ul>
                @if (hasGaps()) {
                    <p class="text-sm text-muted-color mt-3 mb-0">Eksikler açmaya engel değil; sonra Ayrıntılı ayarlar'dan tamamlarsınız.</p>
                }
                @if (siteOptions()) {
                    <div class="flex flex-col gap-3 mt-4 pt-4 border-t border-surface-200 dark:border-surface-700" data-testid="enable-site-options">
                        <div class="flex items-center gap-2">
                            <p-checkbox inputId="enableSitePage" [binary]="true" [ngModel]="sitePage()" (ngModelChange)="sitePage.set($event)" [disabled]="!canWrite()" />
                            <label for="enableSitePage">Sitemde ayrı bir Randevu sayfası da olsun</label>
                        </div>
                        <div class="flex items-center gap-2">
                            <p-checkbox inputId="enableNextSlots" [binary]="true" [ngModel]="nextSlots()" (ngModelChange)="nextSlots.set($event)" [disabled]="!canWrite()" />
                            <label for="enableNextSlots">En yakın müsait saatleri sitede göster</label>
                        </div>
                    </div>
                }
                @if (saveError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ saveError() }}</p>
                }
            }
            <ng-template #footer>
                <button pButton type="button" [text]="true" (click)="visible.set(false)" [disabled]="saving()">Vazgeç</button>
                <a pButton severity="secondary" [outlined]="true" [routerLink]="settingsRoute" (click)="visible.set(false)">Ayrıntılı ayarlar</a>
                <button pButton type="button" data-testid="enable-confirm" [disabled]="!canWrite() || loading() || !!loadError() || saving()" (click)="enable()">
                    <i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Aç
                </button>
            </ng-template>
        </p-dialog>
    `
})
export class OnlineBookingEnableDialogComponent {
    readonly visible = model(false);
    readonly clinicId = input.required<string>();
    /** Site sihirbazından açıldı: sitede Randevu sayfası ve en yakın saatler seçimi görünür. */
    readonly siteOptions = input(false);
    /** Sunucuda açıldı; çağıran kendi durumunu (ör. sitedeki düğme) bununla yeniler. */
    readonly enabled = output<OnlineBookingEnabledEvent>();

    protected readonly settingsRoute = ONLINE_BOOKING_SETTINGS_ROUTE;

    private readonly service = inject(OnlineBookingService);
    private readonly reasons = inject(AppointmentReasonsService);
    private readonly clinics = inject(ClinicsService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);

    private readonly canManage = this.auth.hasOperationClaim(CLINICS_UPDATE_CLAIM);
    protected readonly canWrite = computed(() => this.canManage && !this.ro.mutationBlocked());
    protected readonly blockedReason = computed(() =>
        this.ro.mutationBlocked() ? 'Abonelik durumu nedeniyle ayarlar salt okunur.' : this.canManage ? null : 'Online randevuyu yalnız klinik yönetim yetkisi olan kullanıcı açar.'
    );

    protected readonly loading = signal(false);
    protected readonly loadError = signal<string | null>(null);
    protected readonly saving = signal(false);
    protected readonly saveError = signal<string | null>(null);
    protected readonly readiness = signal<readonly OnlineBookingReadinessItem[]>([]);
    protected readonly hasGaps = computed(() => onlineBookingGaps(this.readiness()).length > 0);
    protected readonly sitePage = signal(true);
    protected readonly nextSlots = signal(true);

    private settings: OnlineBookingSettingsVm | null = null;
    private loadSeq = 0;

    protected icon(item: OnlineBookingReadinessItem): string {
        return onlineBookingReadinessIcon(item.level);
    }

    /** Her açılışta güncel ayar ve kurulum durumu okunur; saat ve telefon okunamazsa o madde gösterilmez (ayar sayfasıyla aynı). */
    protected load(): void {
        const clinicId = this.clinicId();
        const seq = ++this.loadSeq;

        this.loading.set(true);
        this.loadError.set(null);
        this.saveError.set(null);
        this.sitePage.set(true);
        forkJoin({
            settings: this.service.getSettings(clinicId),
            reasons: this.reasons.list(clinicId).pipe(catchError(() => of([]))),
            hours: this.clinics.getWorkingHours(clinicId).pipe(catchError(() => of(null))),
            phone: this.clinics.getClinicById(clinicId).pipe(
                map((clinic) => clinic.phone ?? null),
                catchError(() => of(undefined))
            )
        }).subscribe({
            next: ({ settings, reasons, hours, phone }) => {
                if (seq !== this.loadSeq) return;

                this.settings = settings;
                this.nextSlots.set(settings.showNextAvailableSlots);
                this.readiness.set(onlineBookingReadiness({ reasons, workingHours: hours, clinicPhone: phone }));
                this.loading.set(false);
            },
            error: (e: unknown) => {
                if (seq !== this.loadSeq) return;

                this.loadError.set(e instanceof Error ? e.message : 'Online randevu ayarları yüklenemedi.');
                this.loading.set(false);
            }
        });
    }

    protected enable(): void {
        const current = this.settings;

        if (!current || !this.canWrite() || this.saving()) return;

        this.saving.set(true);
        this.saveError.set(null);
        this.service
            .saveSettings(this.clinicId(), {
                isEnabled: true,
                minLeadMinutes: current.minLeadMinutes,
                maxAdvanceDays: current.maxAdvanceDays,
                showNextAvailableSlots: this.siteOptions() ? this.nextSlots() : current.showNextAvailableSlots
            })
            .subscribe({
                next: (settings) => {
                    this.saving.set(false);
                    this.visible.set(false);
                    this.enabled.emit({ settings, sitePage: this.siteOptions() && this.sitePage() });
                },
                error: (e: unknown) => {
                    this.saving.set(false);
                    this.saveError.set(e instanceof Error ? e.message : 'Online randevu açılamadı.');
                }
            });
    }
}
