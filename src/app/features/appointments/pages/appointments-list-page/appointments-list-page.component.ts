import { debouncedAction } from '@/app/shared/ui/search-input/debounced-action';
import { SearchInputComponent } from '@/app/shared/ui/search-input/search-input.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { DateRangeInputComponent } from '@/app/shared/forms/date-range-input/date-range-input.component';
import type { DateRangePresetKey } from '@/app/shared/forms/date-range-input/date-range-presets';
import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AppContextFilterChipComponent } from '@/app/shared/ui/context-filter-chip/app-context-filter-chip.component';
import { CLEAR_CONTEXT_FILTER_QUERY, readContextFilterParam } from '@/app/shared/utils/context-filter.utils';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { Paginator } from 'primeng/paginator';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { ListPageState } from '@/app/shared/list/list-page-state';
import type { AppointmentListItemVm } from '@/app/entities/appointment/models/appointment-vm.model';
import { AppointmentsService } from '@/app/entities/appointment/services/appointments.service';
import { AppointmentCancelDialogComponent } from '@/app/features/appointments/components/appointment-cancel-dialog.component';
import { WaitlistSlotNoticeComponent } from '@/app/entities/waitlist/components/waitlist-slot-notice.component';
import { AppointmentCancelUndoComponent } from '@/app/features/appointments/components/appointment-cancel-undo.component';
import type { AppointmentCancelResult } from '@/app/entities/appointment/services/appointments.service';
import { appointmentStatusLabel, appointmentStatusSeverity, canCancelAppointment, isAppointmentCancelledStatus } from '@/app/entities/appointment/utils/appointment-status.utils';
import { appointmentTypeDisplayLabel } from '@/app/entities/appointment/utils/appointment-type.utils';
import { CLEAR_APPOINTMENTS_LIST_LINK_QUERY, readAppointmentsListLinkFilters } from '@/app/entities/appointment/utils/appointments-list-link.utils';
import { AppListEmptyStateComponent } from '@/app/shared/ui/empty-state/app-list-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppPhoneListComponent, type PhoneListAction, type PhoneListItem } from '@/app/shared/ui/phone-list/app-phone-list.component';
import { AppListFiltersComponent } from '@/app/shared/ui/list-filters/app-list-filters.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatUtcIsoAsLocalDateDisplay, formatUtcIsoAsLocalTimeDisplay } from '@/app/shared/utils/date.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AuthService } from '@/app/core/auth/auth.service';
import { APPOINTMENTS_CANCEL_CLAIM, APPOINTMENTS_CREATE_CLAIM, APPOINTMENTS_RESCHEDULE_CLAIM, CLIENTS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { remindViaWhatsApp, WhatsAppRemindActionComponent } from '@/app/entities/whatsapp-reminder/components/whatsapp-remind-action.component';
import { WhatsAppReminderService } from '@/app/entities/whatsapp-reminder/services/whatsapp-reminder.service';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { istanbulTodayYmd } from '@/app/features/appointments/utils/appointment-schedule-validation.utils';
import { type AppointmentListPeriod, appointmentListWindow, readAppointmentListPeriod, writeAppointmentListPeriod } from '@/app/features/appointments/pages/appointments-list-page/appointments-list-period';

type AppointmentListState = {
    search: string;
    status: string;
    fromDate: string;
    toDate: string;
    page: number;
    pageSize: number;
};

const APPOINTMENTS_LIST_STATE_KEY = 'panel:appointments:listState';

/** Randevular ileriye de bakar: önce yakın gelecek dönemleri, ardından geçmişe dönükler. */
const APPOINTMENT_DATE_PRESETS: readonly DateRangePresetKey[] = ['today', 'tomorrow', 'next7', 'next30', 'thisMonth', 'yesterday', 'last7', 'last30', 'lastMonth'];

@Component({
    selector: 'app-appointments-list-page',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        RouterLink,
        TableModule,
        Paginator,
        ButtonModule,
        InputTextModule,
        SelectModule,
        SelectButtonModule,
        AppListHeaderComponent,
        AppPhoneListComponent,
        AppListFiltersComponent,
        AppLoadingStateComponent,
        AppListEmptyStateComponent,
        AppContextFilterChipComponent,
        AppErrorStateComponent,
        AppStatusTagComponent,
        DateRangeInputComponent,
        FilterFieldComponent,
        SearchInputComponent,
        AppRowActionButtonComponent,
        AppointmentCancelDialogComponent,
        WaitlistSlotNoticeComponent,
        AppointmentCancelUndoComponent,
        ToastModule,
        WhatsAppRemindActionComponent
    ],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />
        @if (contextPetId() || contextClientId()) {
            <app-context-filter-chip [label]="contextFilterLabel()" (clear)="clearContextFilter()" />
        }

        <div class="card">
            <div class="flex flex-col gap-4">
                <div class="rounded-lg border border-surface-200 dark:border-surface-700 p-3">
                    <app-list-header title="Randevular" [count]="totalItems()">
                        <app-filter-field label="Arama" labelFor="apptSearch" [active]="isSearchActive()" width="grow">
                            <app-search-input inputId="apptSearch" hint="Not; müşteri, hasta, tür veya ırk" [(value)]="searchInput" (searchRequested)="applyFilters()" />
                        </app-filter-field>
                        @if (canCreateAppointment && !ro.mutationBlocked()) {
                            <a actions routerLink="/panel/appointments/new" pButton type="button" class="p-button-primary"><i class="pi pi-plus"></i>Yeni randevu</a>
                        } @else if (canCreateAppointment && ro.mutationBlocked()) {
                            <button actions pButton type="button" [disabled]="true" class="p-button-secondary"><i class="pi pi-lock"></i>Yeni randevu (salt okunur)</button>
                        }
                        <app-list-filters (clear)="resetFilters()">
                            <app-filter-field label="Dönem" labelId="lblApptPeriod" width="select">
                                <p-selectbutton
                                    [options]="periodOptions"
                                    [ngModel]="period()"
                                    (ngModelChange)="setPeriod($event)"
                                    optionLabel="label"
                                    optionValue="value"
                                    [allowEmpty]="false"
                                    [disabled]="isRangeActive()"
                                    ariaLabelledBy="lblApptPeriod"
                                    data-testid="appt-period"
                                />
                                @if (isRangeActive()) {
                                    <small class="block mt-1 text-xs text-muted-color">Tarih aralığı seçili: aralık eskiden yeniye sıralanır.</small>
                                }
                            </app-filter-field>
                            <app-filter-field label="Durum" labelId="lblApptStatus" [active]="isStatusActive()" width="select">
                                <p-select
                                    ariaLabelledBy="lblApptStatus"
                                    inputId="apptStatus"
                                    [options]="statusOptions"
                                    [(ngModel)]="statusFilter"
                                    optionLabel="label"
                                    optionValue="value"
                                    [placeholder]="copy.filterPlaceholderAll"
                                    class="w-full"
                                    [showClear]="true"
                                    (ngModelChange)="scheduleApply()"
                                />
                            </app-filter-field>
                            <app-filter-field label="Tarih aralığı" labelFor="apptDate" [active]="isRangeActive()" width="range">
                                <app-date-range-input inputId="apptDate" min="1900-01-01" [(from)]="fromDateInput" [(to)]="toDateInput" limit="planned" [presets]="datePresets" (rangeChange)="scheduleApply()" />
                            </app-filter-field>
                        </app-list-filters>
                    </app-list-header>
                </div>
                <!-- İptal bildirimi + "Geri al"; ardından bekleme listesi (TIER-018): "uygun X kişi var", uyan kimse yoksa çizilmez. -->
                @if (lastCancel(); as c) {
                    <div class="mb-3"><app-appointment-cancel-undo [appointmentId]="c.id" [undoWindowSeconds]="c.undoWindowSeconds" [ownerNotice]="c.ownerNotice ?? null" (reverted)="onCancelReverted()" /></div>
                }
                @if (lastCancelledId(); as cancelledId) {
                    <div class="mb-3"><app-waitlist-slot-notice [appointmentId]="cancelledId" /></div>
                }
                @if (loading()) {
                    <app-loading-state message="Randevu listesi yükleniyor…" />
                } @else if (error()) {
                    <app-error-state [detail]="error()!" (retry)="reload()" />
                } @else {
                    @if (displayedRows().length === 0) {
                        <app-list-empty-state [filtered]="hasActiveFilters()" [emptyMessage]="emptyMessage()" [createLabel]="canCreateAppointment && !ro.mutationBlocked() ? 'İlk randevuyu oluştur' : null" [createLink]="'/panel/appointments/new'" (clear)="resetFilters()" />
                    } @else {
                        <div class="hidden lg:block list-table">
                            <p-table
                                [value]="displayedRows()"
                                [paginator]="true"
                                [rows]="pageSize()"
                                [rowsPerPageOptions]="rowsPerPageOptions"
                                [paginatorDropdownAppendTo]="'body'"
                                [totalRecords]="totalItems()"
                                [lazy]="true"
                                [first]="first()"
                                (onLazyLoad)="list.onTableLazyLoad($event)"
                                [tableStyle]="{ 'min-width': '60rem' }"
                                [showCurrentPageReport]="true"
                                currentPageReportTemplate="{first} - {last} / {totalRecords}"
                            >
                                <ng-template #header>
                                    <tr>
                                        <th>Tarih · saat</th>
                                        <th>Süre</th>
                                        <th>Müşteri</th>
                                        <th>Hasta</th>
                                        <th>Randevu türü</th>
                                        <th>Hekim</th>
                                        <th>Durum</th>
                                        <th style="width: 8rem">İşlemler</th>
                                    </tr>
                                </ng-template>
                                <ng-template #body let-row>
                                    <tr>
                                        <td>{{ formatListAppointmentSchedule(row) }}</td>
                                        <td class="text-sm whitespace-nowrap">{{ row.durationLabel }}</td>
                                        <td>
                                            @if (row.clientId) {
                                                <a [routerLink]="['/panel/clients', row.clientId]" class="text-primary font-medium no-underline">{{ row.clientName }}</a>
                                            } @else {
                                                {{ row.clientName }}
                                            }
                                        </td>
                                        <td>
                                            @if (row.petId) {
                                                <a [routerLink]="['/panel/pets', row.petId]" class="text-primary font-medium no-underline">{{ row.petName }}</a>
                                            } @else {
                                                {{ row.petName }}
                                            }
                                        </td>
                                        <td>{{ typeDisplay(row.appointmentType, row.appointmentTypeName) }}</td>
                                        <td class="text-sm">{{ row.veterinarianName || '—' }}</td>
                                        <td>
                                            <app-status-tag [label]="statusLabel(row.status)" [severity]="statusSeverity(row.status)" />
                                        </td>
                                        <td>
                                            <div class="flex items-center gap-1">
                                                <app-row-action-button action="detail" [link]="['/panel/appointments', row.id]" />
                                                @if (canRemind(row)) {
                                                    <app-whatsapp-remind-action [clientId]="row.clientId" targetType="Appointment" [targetId]="row.id" [petName]="row.petName" />
                                                }
                                                @if (isCancelled(row.status)) {
                                                    <!-- İptal edilmiş randevu düzenlenmez. -->
                                                } @else if (canRescheduleAppointment && !ro.mutationBlocked()) {
                                                    <app-row-action-button action="edit" [link]="['/panel/appointments', row.id, 'edit']" />
                                                } @else if (canRescheduleAppointment && ro.mutationBlocked()) {
                                                    <app-row-action-button action="edit" label="Düzenle (salt okunur)" [disabled]="true" />
                                                }
                                                @if (canCancelAppointment && isCancellable(row.status) && !ro.mutationBlocked()) {
                                                    <app-row-action-button action="void" (pressed)="openCancel(row)" />
                                                }
                                            </div>
                                        </td>
                                    </tr>
                                </ng-template>
                            </p-table>
                        </div>

                        <!-- Telefonda ortak gün başlıklı satır listesi (G-04): dokununca dolu alanlar ve yazılı eylemler açılır. -->
                        <app-phone-list class="lg:hidden" [items]="phoneItems()" />

                        <div class="lg:hidden mt-4">
                            <p-paginator
                                [rows]="pageSize()"
                                [totalRecords]="totalItems()"
                                [first]="first()"
                                [showCurrentPageReport]="true"
                                currentPageReportTemplate="{first} - {last} / {totalRecords}"
                                [rowsPerPageOptions]="rowsPerPageOptions"
                                (onPageChange)="list.onMobilePageChange($event)"
                            />
                        </div>
                    }
                }
            </div>
        </div>

        @if (cancelTarget(); as target) {
            <app-appointment-cancel-dialog [(visible)]="cancelVisible" [target]="target" (cancelled)="onCancelled(target.id, $event)" />
        }
    `
})
export class AppointmentsListPageComponent implements OnInit {
    protected readonly scheduleApply = debouncedAction(() => this.applyFilters());
    readonly copy = PANEL_COPY;
    readonly ro = inject(TenantReadOnlyContextService);
    private readonly auth = inject(AuthService);

    private readonly appointmentsService = inject(AppointmentsService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    readonly contextPetId = signal(readContextFilterParam(this.route, 'petId'));
    readonly contextClientId = signal(readContextFilterParam(this.route, 'clientId'));
    readonly contextFilterLabel = computed(() => (this.contextPetId() ? 'Seçili hastanın kayıtları gösteriliyor' : 'Seçili müşterinin kayıtları gösteriliyor'));

    readonly list = new ListPageState<AppointmentListItemVm>({
        fetch: (page, pageSize) => {
            const span = appointmentListWindow(this.period(), { fromDate: this.activeFromDate().trim(), toDate: this.activeToDate().trim() }, istanbulTodayYmd());

            return this.appointmentsService.getAppointments({
                petId: this.contextPetId() || undefined,
                clientId: this.contextClientId() || undefined,
                page,
                pageSize,
                search: this.activeSearch() || undefined,
                fromDate: span.fromDate,
                toDate: span.toDate,
                status: this.statusFilter || undefined,
                sort: 'scheduledAtUtc',
                order: span.order
            });
        },
        loadKey: (page, pageSize) =>
            `${page}|${pageSize}|${this.period()}|${this.activeSearch().trim()}|${this.activeFromDate().trim()}|${this.activeToDate().trim()}|${this.statusFilter.trim()}|${this.contextPetId()}|${this.contextClientId()}`,
        persist: {
            key: APPOINTMENTS_LIST_STATE_KEY,
            save: (): Omit<AppointmentListState, 'page' | 'pageSize'> => ({
                search: this.searchInput.trim(),
                status: this.statusFilter.trim(),
                fromDate: this.fromDateInput.trim(),
                toDate: this.toDateInput.trim()
            }),
            restore: (state) => {
                const parsed = state as Partial<AppointmentListState>;

                this.searchInput = typeof parsed.search === 'string' ? parsed.search : '';
                this.statusFilter = typeof parsed.status === 'string' ? parsed.status : '';
                this.fromDateInput = typeof parsed.fromDate === 'string' ? parsed.fromDate : '';
                this.toDateInput = typeof parsed.toDate === 'string' ? parsed.toDate : '';
                this.activeSearch.set(this.searchInput.trim());
                this.activeFromDate.set(this.fromDateInput.trim());
                this.activeToDate.set(this.toDateInput.trim());
            }
        }
    });

    readonly loading = this.list.loading;
    readonly error = this.list.error;

    readonly rawItems = this.list.items;
    readonly totalItems = this.list.totalItems;
    readonly rowsPerPageOptions = this.list.rowsPerPageOptions;
    readonly pageSize = this.list.pageSize;
    readonly first = this.list.first;
    readonly currentPage = this.list.currentPage;

    readonly activeSearch = signal('');
    readonly activeFromDate = signal('');
    readonly activeToDate = signal('');

    readonly periodOptions: Array<{ label: string; value: AppointmentListPeriod }> = [
        { label: 'Yaklaşan', value: 'upcoming' },
        { label: 'Geçmiş', value: 'past' },
        { label: 'Tümü', value: 'all' }
    ];
    /** Varsayılan yaklaşan: geçmiş ve uzak gelecek, bugünün randevularını aşağı itmesin. */
    readonly period = signal<AppointmentListPeriod>(readAppointmentListPeriod());
    readonly datePresets = APPOINTMENT_DATE_PRESETS;
    readonly isRangeActive = computed(() => this.isFromDateActive() || this.isToDateActive());
    /** Filtresiz boş liste (filtre varken boş durum "filtreye uyan kayıt yok" der). */
    readonly emptyMessage = computed(() => (this.period() === 'upcoming' ? 'Yaklaşan randevu yok.' : this.period() === 'past' ? 'Geçmiş randevu yok.' : 'Henüz randevu yok.'));

    searchInput = '';
    fromDateInput = '';
    toDateInput = '';
    statusFilter = '';

    readonly statusOptions = [
        { label: 'Tümü', value: '' },
        { label: 'Planlandı', value: '0' },
        { label: 'Tamamlandı', value: '1' },
        { label: 'İptal', value: '2' },
        { label: 'Gelmedi', value: '3' }
    ];

    readonly displayedRows = computed(() => this.rawItems());

    /** Telefon satırları (G-04): gün başlığı altında saat aralığı, hasta · müşteri, tür; boş alan yazılmaz. */
    readonly phoneItems = computed<PhoneListItem[]>(() =>
        this.displayedRows().map((row) => {
            const writable = !this.ro.mutationBlocked();
            const actions: PhoneListAction[] = [];

            if (this.canRescheduleAppointment && writable && !this.isCancelled(row.status)) {
                actions.push({ label: 'Düzenle', icon: 'pi pi-pencil', link: ['/panel/appointments', row.id, 'edit'] });
            }

            if (this.canRemind(row)) {
                actions.push({ label: "WhatsApp'tan hatırlat", icon: 'pi pi-whatsapp', run: () => this.remind(row) });
            }

            if (this.canCancelAppointment && this.isCancellable(row.status) && writable) {
                actions.push({ label: 'İptal et', icon: 'pi pi-ban', danger: true, run: () => this.openCancel(row) });
            }

            return {
                id: row.id,
                at: row.scheduledAtUtc,
                lead: this.formatListAppointmentSchedule(row).split(' · ')[1] ?? null,
                title: row.petName,
                titleNote: row.clientName || null,
                sub: this.typeDisplay(row.appointmentType, row.appointmentTypeName),
                status: { label: this.statusLabel(row.status), severity: this.statusSeverity(row.status) },
                fields: [
                    { label: 'Süre', value: row.durationLabel },
                    { label: 'Müşteri', value: row.clientName },
                    { label: 'Tür', value: this.typeDisplay(row.appointmentType, row.appointmentTypeName) },
                    ...(row.veterinarianName ? [{ label: 'Hekim', value: row.veterinarianName }] : [])
                ],
                detailLink: ['/panel/appointments', row.id],
                actions
            };
        })
    );
    /** Liste satırı: `05.05.2026 · 14:00–14:45` (Europe/Istanbul). */
    readonly formatListAppointmentSchedule = (row: AppointmentListItemVm): string => {
        const date = formatUtcIsoAsLocalDateDisplay(row.scheduledAtUtc);
        const start = formatUtcIsoAsLocalTimeDisplay(row.scheduledAtUtc);
        const end = formatUtcIsoAsLocalTimeDisplay(row.scheduledEndUtc);

        if (!start || start === '—') {
            return date;
        }

        const range = end && end !== '—' && end !== start ? `${start}–${end}` : start;

        return `${date} · ${range}`;
    };
    readonly statusLabel = appointmentStatusLabel;
    readonly statusSeverity = appointmentStatusSeverity;
    readonly typeDisplay = appointmentTypeDisplayLabel;
    readonly canCreateAppointment = this.auth.hasOperationClaim(APPOINTMENTS_CREATE_CLAIM);
    readonly canRescheduleAppointment = this.auth.hasOperationClaim(APPOINTMENTS_RESCHEDULE_CLAIM);
    /** İptal simgesi: `Appointments.Cancel`, yalnız Planlandı randevu, salt okunur değil (ADR-026 madde 7). */
    readonly canCancelAppointment = this.auth.hasOperationClaim(APPOINTMENTS_CANCEL_CLAIM);
    readonly isCancellable = canCancelAppointment;
    readonly isCancelled = isAppointmentCancelledStatus;
    private readonly hasClientsRead = this.auth.hasOperationClaim(CLIENTS_READ_CLAIM);
    private readonly whatsAppReminders = inject(WhatsAppReminderService);
    private readonly messages = inject(MessageService);

    /** WhatsApp hatırlatması yalnız planlı randevuda (sunucu kuralıyla aynı); telefon ve tercih reddi bildirimle söylenir. */
    canRemind(row: AppointmentListItemVm): row is AppointmentListItemVm & { clientId: string } {
        return this.hasClientsRead && !this.ro.mutationBlocked() && !!row.clientId && canCancelAppointment(row.status);
    }

    /** Telefon satırının yazılı eylemi; masaüstündeki simge düğmesiyle aynı akış. */
    remind(row: AppointmentListItemVm): void {
        if (this.canRemind(row)) {
            remindViaWhatsApp(this.whatsAppReminders, this.messages, { clientId: row.clientId, targetType: 'Appointment', targetId: row.id }, row.petName).subscribe();
        }
    }
    /** İptal diyaloğunun açık olduğu satır. */
    readonly cancelTarget = signal<AppointmentListItemVm | null>(null);
    readonly cancelVisible = signal(false);
    /** Son iptal: "Geri al" bandı. */
    readonly lastCancel = signal<{ id: string; undoWindowSeconds: number; ownerNotice?: string | null } | null>(null);
    /** Son iptal edilen randevu: bekleme listesi bilgisi gösterilir (iptal geri alınınca kalkar). */
    readonly lastCancelledId = signal<string | null>(null);

    ngOnInit(): void {
        const restored = this.list.restore();
        const linked = this.applyLinkFiltersFromQuery();

        if (!restored || linked) {
            this.list.goToFirstPage();
        }

        this.list.startInitialLoad();
    }

    applyFilters(): void {
        let from = this.fromDateInput?.trim() ?? '';
        let to = this.toDateInput?.trim() ?? '';

        if (from && to && from > to) {
            const t = from;

            from = to;
            to = t;
            this.fromDateInput = from;
            this.toDateInput = to;
        }

        this.activeSearch.set(this.searchInput.trim());
        this.activeFromDate.set(from);
        this.activeToDate.set(to);
        this.list.loadFirstPage();
    }

    setPeriod(period: AppointmentListPeriod): void {
        if (period === this.period()) {
            return;
        }

        this.period.set(period);
        writeAppointmentListPeriod(period);
        this.list.loadFirstPage();
    }

    /** Boş listede "uyan kayıt yok" mu "henüz yok" mu gösterileceği. */
    hasActiveFilters(): boolean {
        return this.isSearchActive() || this.isStatusActive() || this.isFromDateActive() || this.isToDateActive();
    }

    resetFilters(): void {
        this.searchInput = '';
        this.fromDateInput = '';
        this.toDateInput = '';
        this.activeSearch.set('');
        this.activeFromDate.set('');
        this.activeToDate.set('');
        this.statusFilter = '';
        this.list.resetToFirstPage();
    }

    clearContextFilter(): void {
        this.contextPetId.set('');
        this.contextClientId.set('');
        void this.router.navigate([], { queryParams: CLEAR_CONTEXT_FILTER_QUERY, queryParamsHandling: 'merge', replaceUrl: true });
        this.list.goToFirstPage();
        this.reload();
    }

    reload(): void {
        this.list.reload();
    }

    onCancelled(appointmentId: string, result: AppointmentCancelResult): void {
        this.lastCancel.set({ id: appointmentId, undoWindowSeconds: result.undoWindowSeconds, ownerNotice: result.ownerNotice });
        this.lastCancelledId.set(appointmentId);
        this.reload();
    }

    onCancelReverted(): void {
        this.lastCancelledId.set(null);
        this.reload();
    }

    openCancel(row: AppointmentListItemVm): void {
        this.cancelTarget.set(row);
        this.cancelVisible.set(true);
    }

    isSearchActive(): boolean {
        return !!this.activeSearch().trim();
    }

    isStatusActive(): boolean {
        return !!this.statusFilter.trim();
    }

    isFromDateActive(): boolean {
        return !!this.activeFromDate().trim();
    }

    isToDateActive(): boolean {
        return !!this.activeToDate().trim();
    }

    /**
     * Karttan gelen derin bağlantı (`status`, `fromDate`, `toDate`) oturumdaki süzgeçlerin yerine geçer; böylece liste kartın gösterdiği kümeyle aynıdır.
     * Uygulanınca adres çubuğundan kaldırılır, sonraki süzgeç değişikliklerini ezmesin.
     */
    private applyLinkFiltersFromQuery(): boolean {
        const filters = readAppointmentsListLinkFilters(this.route.snapshot.queryParamMap);

        if (!filters) {
            return false;
        }

        this.searchInput = '';
        this.statusFilter = filters.status;
        this.fromDateInput = filters.fromDate;
        this.toDateInput = filters.toDate;
        this.activeSearch.set('');
        this.activeFromDate.set(filters.fromDate);
        this.activeToDate.set(filters.toDate);
        this.list.persist(1, this.pageSize());
        void this.router.navigate([], { queryParams: CLEAR_APPOINTMENTS_LIST_LINK_QUERY, queryParamsHandling: 'merge', replaceUrl: true });

        return true;
    }

}
