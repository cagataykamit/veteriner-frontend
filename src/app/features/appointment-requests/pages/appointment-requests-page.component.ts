import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { APPOINTMENT_REASONS_ROUTE, CLINIC_DETAIL_ROUTE, ONLINE_BOOKING_SETTINGS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { MenuBadgeFeed } from '@/app/core/routing/menu-badge-feed';
import { AppointmentRequestStatus, type AppointmentRequestListItemVm, type OnlineBookingSettingsVm } from '@/app/entities/online-booking/models/online-booking.model';
import { AppointmentRequestsService, OnlineBookingService } from '@/app/entities/online-booking/services/online-booking.service';
import { OnlineBookingSwitchService } from '@/app/entities/online-booking/services/online-booking-switch.service';
import { onlineBookingReadinessIcon, type OnlineBookingGapLine } from '@/app/entities/online-booking/utils/online-booking-readiness.utils';
import {
    APPOINTMENT_REQUEST_STATUS_FILTER_OPTIONS,
    appointmentRequestChannelLabel,
    appointmentRequestChannelSeverity,
    appointmentRequestStatusLabel,
    appointmentRequestStatusSeverity
} from '@/app/entities/online-booking/utils/appointment-request-labels.utils';
import { AppointmentRequestDetailDialogComponent } from '@/app/entities/online-booking/components/appointment-request-detail-dialog.component';
import { AppointmentRequestChannelSummaryComponent } from '@/app/features/appointment-requests/components/appointment-request-channel-summary.component';
import { formatDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { ReportSavedFiltersComponent, type SavedFilterSource } from '@/app/entities/report-preference/components/report-saved-filters.component';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';

const PAGE_SIZE = 20;

/** Kayıtlı filtrede durum enum adıyla saklanır (`Pending`, `Rejected`…); "Tümü" `All`. */
const ALL_STATUSES = 'All';

function savedStatusValue(status: AppointmentRequestStatus | null): string {
    return status === null ? ALL_STATUSES : AppointmentRequestStatus[status];
}

/** Tanınmayan değer `undefined` (uygulanmaz). */
function statusFromSavedValue(value: string | undefined): AppointmentRequestStatus | null | undefined {
    if (value === ALL_STATUSES) {
        return null;
    }

    const status = AppointmentRequestStatus[value as keyof typeof AppointmentRequestStatus];

    return typeof status === 'number' ? status : undefined;
}

/**
 * Online randevu talep kuyruğu (APPT-010; ADR-042 K4), Randevular > Talepler: bekleyenler en yakın saat önce. Satır açılınca
 * detay penceresinde onay/red yapılır. Adres `?requestId=` ile talebi doğrudan açar (takvim katmanı ve bildirimler).
 */
@Component({
    selector: 'app-appointment-requests-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        FormsModule,
        RouterLink,
        ButtonModule,
        InputTextModule,
        SelectModule,
        TableModule,
        AppPageHeaderComponent,
        AppLoadingStateComponent,
        AppEmptyStateComponent,
        AppErrorStateComponent,
        AppStatusTagComponent,
        AppointmentRequestDetailDialogComponent,
        AppointmentRequestChannelSummaryComponent,
        ReportSavedFiltersComponent
    ],
    template: `
        <app-page-header title="Randevu talepleri" description="Portaldan, kliniğin sitesinden ve kliniğe özel bağlantıdan gelen talepler. Talep onaylanınca randevu oluşur; sahibe e-posta gider.">
            @if (canSeeSettings) {
                <a actions pButton severity="secondary" [outlined]="true" [routerLink]="settingsRoute"><i class="pi pi-cog"></i>Online randevu ayarları</a>
            }
        </app-page-header>

        <div class="card">
            <div class="flex flex-col md:flex-row md:items-end gap-3 mb-4">
                <div class="flex flex-col gap-1 w-full md:max-w-xs">
                    <label for="requestStatus" class="text-sm font-medium text-muted-color">Durum</label>
                    <p-select inputId="requestStatus" [options]="statusOptions" optionLabel="label" optionValue="value" [ngModel]="status()" (ngModelChange)="onStatusChange($event)" class="w-full" data-testid="request-status-filter" />
                </div>
                <app-report-saved-filters
                    [state]="savedFilterSource"
                    filterKey="screens.appointment-requests"
                    [namePlaceholder]="copy.appointmentRequestsSavedFilterNamePlaceholder"
                    [dialogHint]="copy.appointmentRequestsSavedFilterDialogHint"
                />
            </div>

            @if (loading()) {
                <app-loading-state message="Talepler yükleniyor…" />
            } @else if (error()) {
                <app-error-state [detail]="error()!" (retry)="load()" />
            } @else if (items().length === 0) {
                @if (status() !== pending || !booking()) {
                    <app-empty-state [message]="status() === pending ? 'Bekleyen talep yok.' : 'Bu filtreye uyan talep yok.'" [hint]="status() === pending ? 'Online randevu açıksa yeni talepler burada ve bildirimlerde görünür.' : ''" />
                } @else if (booking()!.isEnabled) {
                    <app-empty-state message="Bekleyen talep yok." hint="Online randevu açık. Yeni talepler burada ve bildirimlerde görünür. Bağlantınızı müşterilerinizle paylaşın:" iconClass="pi pi-check-circle" data-testid="requests-empty-open">
                        @if (booking()!.bookingUrl; as url) {
                            <div class="flex flex-wrap items-center justify-center gap-2">
                                <input pInputText readonly class="w-full sm:w-96 max-w-full text-sm" [value]="url" aria-label="Randevu bağlantısı" />
                                <button pButton type="button" severity="secondary" (click)="copyLink(url)"><i class="pi pi-copy"></i>{{ copied() ? 'Kopyalandı' : 'Kopyala' }}</button>
                            </div>
                        }
                        @if (gap(); as g) {
                            <p class="flex items-start justify-center gap-2 text-sm mt-3 mb-0" [class.font-medium]="g.level === 'missing'" data-testid="requests-gap">
                                <i class="pi mt-1" [class]="gapIcon(g)" aria-hidden="true"></i>
                                <span>{{ g.text }} <a class="font-medium text-primary underline" [routerLink]="gapLink(g)">{{ g.actionLabel }}</a></span>
                            </p>
                        }
                    </app-empty-state>
                } @else {
                    <app-empty-state
                        message="Online randevu kapalı, bu yüzden talep düşmüyor."
                        hint="Açarsanız hasta sahipleri sitenizden ya da size özel bağlantıdan, mesai dışında bile randevu talebi gönderir; siz onaylayınca randevuya dönüşür."
                        iconClass="pi pi-globe"
                        data-testid="requests-empty-closed"
                    >
                        <button pButton type="button" data-testid="requests-enable" [disabled]="!!blockedReason() || enabling()" (click)="enableBooking()">
                            <i [class]="enabling() ? 'pi pi-spin pi-spinner' : 'pi pi-power-off'"></i>Online randevuyu aç
                        </button>
                        @if (blockedReason(); as reason) {
                            <p class="text-sm text-muted-color mt-3 mb-0">{{ reason }}</p>
                        }
                        @if (enableError(); as message) {
                            <p class="text-sm text-danger mt-3 mb-0" role="alert">{{ message }}</p>
                        }
                    </app-empty-state>
                }
            } @else {
                <div class="overflow-x-auto">
                    <p-table [value]="items()" [tableStyle]="{ 'min-width': '52rem' }" [rowHover]="true">
                        <ng-template #header>
                            <tr>
                                <th>İstenen saat</th>
                                <th>Neden</th>
                                <th>Müşteri</th>
                                <th>Hasta</th>
                                <th>Kaynak</th>
                                <th>Durum</th>
                                <th style="width: 6rem"></th>
                            </tr>
                        </ng-template>
                        <ng-template #body let-r>
                            <tr data-testid="request-row" class="cursor-pointer" (click)="openRequest(r.id)">
                                <td class="font-medium whitespace-nowrap">{{ fmt(r.requestedStartUtc) }}</td>
                                <td>{{ r.reasonName }}</td>
                                <td>
                                    <div>{{ r.clientName ?? r.contactName }}</div>
                                    <small class="text-muted-color">{{ r.contactPhone ? phone(r.contactPhone) : r.contactEmail }}</small>
                                </td>
                                <td>{{ r.petName ?? '—' }}</td>
                                <td><app-status-tag [label]="channelLabel(r.channel)" [severity]="channelSeverity(r.channel)" data-testid="request-channel" /></td>
                                <td><app-status-tag [label]="statusLabel(r.status)" [severity]="statusSeverity(r.status)" /></td>
                                <td><button pButton type="button" size="small" class="p-button-text" (click)="$event.stopPropagation(); openRequest(r.id)">Aç</button></td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>
                @if (totalPages() > 1) {
                    <div class="flex items-center justify-end gap-2 mt-3">
                        <button pButton type="button" severity="secondary" size="small" [disabled]="page() <= 1" (click)="goTo(page() - 1)" aria-label="Önceki sayfa"><i class="pi pi-chevron-left"></i></button>
                        <span class="text-sm text-muted-color">{{ page() }} / {{ totalPages() }}</span>
                        <button pButton type="button" severity="secondary" size="small" [disabled]="page() >= totalPages()" (click)="goTo(page() + 1)" aria-label="Sonraki sayfa"><i class="pi pi-chevron-right"></i></button>
                    </div>
                }
            }
        </div>

        <app-appointment-request-channel-summary />

        <app-appointment-request-detail-dialog [requestId]="openId()" [canDecide]="canDecide()" (decided)="onDecided()" (closed)="onDialogClosed($event)" />
    `
})
export class AppointmentRequestsPageComponent implements OnInit {
    readonly pending = AppointmentRequestStatus.Pending;
    readonly statusOptions = APPOINTMENT_REQUEST_STATUS_FILTER_OPTIONS;
    readonly settingsRoute = ONLINE_BOOKING_SETTINGS_ROUTE;
    readonly copy = PANEL_COPY;

    private readonly service = inject(AppointmentRequestsService);
    private readonly bookingSettings = inject(OnlineBookingService);
    private readonly bookingSwitch = inject(OnlineBookingSwitchService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);
    private readonly badgeFeed = inject(MenuBadgeFeed);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);

    readonly canSeeSettings = [CLINICS_READ_CLAIM, CLINICS_UPDATE_CLAIM].some((c) => this.auth.hasOperationClaim(c));
    readonly canDecide = computed(() => !this.ro.mutationBlocked());

    /**
     * Boş durumun köprüsü: etkin kliniğin online randevu durumu. Okunamazsa (yetki, ağ) boş kalır ve genel metin görünür; durum
     * bilinmeden "kapalı" denmez. Düğme pencere açmadan doğrudan açar; sonuç ve varsa tek eksik aynı yerde görünür.
     */
    readonly clinicId = this.auth.getClinicId()?.trim() ?? '';
    readonly booking = signal<OnlineBookingSettingsVm | null>(null);
    readonly blockedReason = computed(() => this.bookingSwitch.blockedReason());
    readonly enabling = signal(false);
    readonly enableError = signal<string | null>(null);
    readonly gap = signal<OnlineBookingGapLine | null>(null);
    readonly copied = signal(false);

    readonly status = signal<AppointmentRequestStatus | null>(AppointmentRequestStatus.Pending);
    readonly page = signal(1);
    readonly items = signal<AppointmentRequestListItemVm[]>([]);
    readonly total = signal(0);
    readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly openId = signal<string | null>(null);
    private readonly channelSummary = viewChild(AppointmentRequestChannelSummaryComponent);

    statusLabel = appointmentRequestStatusLabel;
    statusSeverity = appointmentRequestStatusSeverity;
    channelLabel = appointmentRequestChannelLabel;
    channelSeverity = appointmentRequestChannelSeverity;
    fmt = (utc: string) => formatDateTimeDisplay(utc);
    phone = formatClientPhoneForDisplay;

    private loadSeq = 0;

    ngOnInit(): void {
        // Menü sayacı: bekleyen filtresindeki toplam sayfa açıkken buradan beslenir; sayfa kapanınca kendi sorgusuna döner.
        this.destroyRef.onDestroy(() => this.badgeFeed.release('pendingAppointmentRequests'));
        this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => this.openId.set(params.get('requestId')));
        this.load();

        if (this.clinicId && this.canSeeSettings) {
            this.bookingSettings.getSettings(this.clinicId).subscribe({ next: (s) => this.booking.set(s), error: () => undefined });
        }
    }

    enableBooking(): void {
        const current = this.booking();

        if (!current || current.isEnabled || this.blockedReason() || this.enabling()) return;

        this.enabling.set(true);
        this.enableError.set(null);
        this.bookingSwitch.setEnabled(this.clinicId, current, true).subscribe({
            next: (saved) => {
                this.enabling.set(false);
                this.booking.set(saved);
                this.bookingSwitch.gapLine(this.clinicId).subscribe((gap) => this.gap.set(gap));
            },
            error: (e: unknown) => {
                this.enabling.set(false);
                this.enableError.set(e instanceof Error && e.message ? e.message : 'Online randevu açılamadı.');
            }
        });
    }

    gapIcon(gap: OnlineBookingGapLine): string {
        return onlineBookingReadinessIcon(gap.level);
    }

    /** Nedenler Tanımlar'da, saat ve telefon klinik kartında (ayar sayfasıyla aynı hedefler). */
    gapLink(gap: OnlineBookingGapLine): string {
        return gap.key === 'reasons' ? APPOINTMENT_REASONS_ROUTE : `${CLINIC_DETAIL_ROUTE}/${this.clinicId}`;
    }

    copyLink(url: string): void {
        void navigator.clipboard?.writeText(url).then(() => {
            this.copied.set(true);
            setTimeout(() => this.copied.set(false), 2000);
        });
    }

    /** Kayıtlı filtreler (APPT-026): durum filtresi kaydedilir; uygulanınca liste ilk sayfadan yüklenir. */
    readonly savedFilterSource: SavedFilterSource = {
        savedFilterValues: () => ({ status: savedStatusValue(this.status()) }),
        applySavedFilterValues: (values) => {
            const status = statusFromSavedValue(values['status']);

            if (status !== undefined) {
                this.onStatusChange(status);
            }
        }
    };

    onStatusChange(status: AppointmentRequestStatus | null): void {
        this.status.set(status);
        this.page.set(1);
        this.load();
    }

    goTo(page: number): void {
        this.page.set(page);
        this.load();
    }

    openRequest(id: string): void {
        void this.router.navigate([], { relativeTo: this.route, queryParams: { requestId: id }, queryParamsHandling: 'merge' });
    }

    /** Pencere açıkken karar verildi: arkadaki liste ve kanal özeti hemen yenilenir (süreç denetimi 58). */
    onDecided(): void {
        this.load();
        this.channelSummary()?.load();
    }

    onDialogClosed(changed: boolean): void {
        void this.router.navigate([], { relativeTo: this.route, queryParams: { requestId: null }, queryParamsHandling: 'merge' });

        if (changed) {
            this.load();
            this.channelSummary()?.load();
        }
    }

    load(): void {
        const seq = ++this.loadSeq;

        this.loading.set(true);
        this.error.set(null);
        this.service.list({ status: this.status(), page: this.page(), pageSize: PAGE_SIZE }).subscribe({
            next: (result) => {
                if (seq === this.loadSeq) {
                    this.items.set(result.items);
                    this.total.set(result.totalCount);
                    this.loading.set(false);

                    if (this.status() === AppointmentRequestStatus.Pending) {
                        this.badgeFeed.report('pendingAppointmentRequests', result.totalCount);
                    }
                }
            },
            error: (e: unknown) => {
                if (seq === this.loadSeq) {
                    this.error.set(e instanceof Error ? e.message : 'Randevu talepleri yüklenemedi.');
                    this.loading.set(false);
                }
            }
        });
    }
}
