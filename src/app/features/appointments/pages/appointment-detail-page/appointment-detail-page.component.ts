import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, OnInit, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { AppointmentNoShowDialogComponent } from '@/app/entities/appointment/components/appointment-no-show-dialog.component';
import type { AppointmentDetailVm } from '@/app/entities/appointment/models/appointment-vm.model';
import { AppointmentsService } from '@/app/entities/appointment/services/appointments.service';
import type { ExaminationListItemVm } from '@/app/entities/examination/models/examination-vm.model';
import { DetailRelatedSummariesService } from '@/app/entities/patient/services/detail-related-summaries.service';
import { sliceDetailRelatedList } from '@/app/shared/panel/detail-related-list.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { appointmentStatusLabel, appointmentStatusSeverity, canCancelAppointment, canMarkAppointmentNoShow, canRevertAppointmentNoShow, isAppointmentNoShowStatus, isAppointmentCancelledStatus } from '@/app/entities/appointment/utils/appointment-status.utils';
import type { AppointmentCancelResult } from '@/app/entities/appointment/services/appointments.service';
import { AppointmentCancelDialogComponent, type AppointmentCancelTarget } from '@/app/features/appointments/components/appointment-cancel-dialog.component';
import { AppointmentCancelUndoComponent } from '@/app/features/appointments/components/appointment-cancel-undo.component';
import { WaitlistSlotNoticeComponent } from '@/app/entities/waitlist/components/waitlist-slot-notice.component';
import { appointmentTypeDisplayLabel } from '@/app/entities/appointment/utils/appointment-type.utils';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatUtcIsoAsLocalDateTimeDisplay, toIstanbulDateInputValue, toIstanbulTimeInputValue } from '@/app/shared/utils/date.utils';
import { istanbulTodayYmd } from '@/app/features/appointments/utils/appointment-schedule-validation.utils';
import { type ArrivalAppointment, VisitArrivalDialogComponent } from '@/app/entities/visit/components/visit-arrival-dialog.component';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { switchMap } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { APPOINTMENTS_CANCEL_CLAIM, APPOINTMENTS_NOSHOW_CLAIM, APPOINTMENTS_RESCHEDULE_CLAIM, EXAMINATIONS_CREATE_CLAIM, VISITS_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { RouteEntityLoader } from '@/app/shared/panel/route-entity-loader';
import { AppDetailSubjectLineComponent } from '@/app/shared/ui/detail-subject-line/app-detail-subject-line.component';
import { addTracedToastOnOpen } from '@/app/shared/utils/toast-trace.utils';

@Component({
    selector: 'app-appointment-detail-page',
    standalone: true,
    imports: [AppDetailSubjectLineComponent, CommonModule, RouterLink, ButtonModule, AppPageHeaderComponent, AppLoadingStateComponent, AppEmptyStateComponent, AppErrorStateComponent, AppStatusTagComponent, AppointmentNoShowDialogComponent, TrDateTimePipe, WaitlistSlotNoticeComponent, AppointmentCancelDialogComponent, AppointmentCancelUndoComponent, VisitArrivalDialogComponent, ToastModule],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />

        <!-- "Geri al" bandı yeniden yüklemede kaybolmasın diye yükleme durumunun dışında (geri sayım baştan başlamaz). -->
        @if (lastCancel(); as c) {
            <div class="mb-4"><app-appointment-cancel-undo [appointmentId]="c.id" [undoWindowSeconds]="c.undoWindowSeconds" [ownerNotice]="c.ownerNotice ?? null" (reverted)="onCancelReverted()" /></div>
        }
        @if (loading()) {
            <app-loading-state message="Randevu yükleniyor…" />
        } @else if (error()) {
            <div class="card">
                <app-error-state [detail]="error()!" (retry)="reload()" />
            </div>
        } @else if (appt(); as a) {
            @if (!embedded()) {
                <app-page-header [categoryLink]="backLink()" [categoryLinkLabel]="backLabel()" />
            }

            <!--
                Kimlik kartı (müşteri/hasta kartıyla aynı dil): tür + durum rozeti, tarih-saat, kayıt satırı, hasta/sahip bağlantıları,
                iptal/gelmedi uyarısı; sağda Düzenle. Zaman tek satırda: "23.11.2026 11:15–11:45 · 30 dk" (R-04).
            -->
            <section class="card mb-4 @container" aria-label="Randevu kimliği" data-testid="appointment-card-header">
                <div class="flex flex-wrap items-start gap-x-5 gap-y-3">
                    <div class="shrink-0 flex items-center justify-center w-11 h-11 text-lg @md:w-14 @md:h-14 @md:text-2xl rounded-full bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200" aria-hidden="true">
                        <i class="pi pi-calendar"></i>
                    </div>
                    <div class="min-w-0 flex-1 basis-56">
                        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <h1 class="m-0 text-2xl font-semibold leading-tight text-surface-900 dark:text-surface-0 break-words">{{ typeDisplay(a.appointmentType, a.appointmentTypeName) }}</h1>
                            <app-status-tag [label]="statusLabel(a.status)" [severity]="statusSeverity(a.status)" />
                            @if (a.ownerConfirmedAtUtc) {
                                <span [attr.title]="'Hatırlatma e-postasından onaylandı: ' + (a.ownerConfirmedAtUtc | trDateTime)" data-testid="appointment-owner-confirmed">
                                    <app-status-tag label="Müşteri onayladı" severity="success" />
                                </span>
                            }
                        </div>
                        <p class="m-0 mt-1 text-base font-medium text-surface-900 dark:text-surface-0 tabular-nums" data-testid="appointment-time-line">{{ timeLine(a) }}</p>
                        @if (a.veterinarianName) {
                            <p class="m-0 mt-1 text-sm text-surface-900 dark:text-surface-0" data-testid="appointment-veterinarian"><span class="text-muted-color">Hekim:</span> {{ a.veterinarianName }}</p>
                        }
                        @if (a.overrideSummary) {
                            <!-- Gerekçeyle kaydedildi (bulgu 5/52): aşılan kural ve gerekçe. -->
                            <p class="m-0 mt-1 text-sm text-amber-700 dark:text-amber-300" data-testid="appointment-override">
                                <i class="pi pi-flag mr-1" aria-hidden="true"></i>Gerekçeyle kaydedildi ({{ a.overrideSummary }}): {{ a.overrideReason }}
                            </p>
                        }
                        <!-- Kayıt zamanları yalnız varsa (randevu ayrıntı ucu bugün bu alanları taşımıyor; boş satır tire göstermesin). -->
                        @if (a.createdAtUtc || a.updatedAtUtc) {
                            <p class="m-0 mt-1 text-sm text-muted-color" data-testid="appointment-record-times">
                                @if (a.createdAtUtc) {
                                    Oluşturulma: {{ a.createdAtUtc | trDateTime }}
                                }
                                @if (a.createdAtUtc && a.updatedAtUtc) {
                                    ·
                                }
                                @if (a.updatedAtUtc) {
                                    Güncellenme: {{ a.updatedAtUtc | trDateTime }}
                                }
                            </p>
                        }

                        <app-detail-subject-line [petId]="a.petId" [petName]="a.petName" [speciesName]="a.speciesName" [clientId]="a.clientId" [clientName]="a.clientName" />

                        @if (isCancelledForExam(a.status) || isNoShow(a.status)) {
                            <p class="m-0 mt-3 inline-flex items-start gap-2 rounded-border border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-sm font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300" role="status">
                                <i class="pi pi-exclamation-triangle text-xs mt-1" aria-hidden="true"></i>{{ isNoShow(a.status) ? copy.noShowAppointmentExamCreateBlocked : copy.cancelledAppointmentExamCreateBlocked }}
                            </p>
                        }
                        <!-- Bekleme listesi (TIER-018): iptal boşalan saattir; gelmedi değildir. Uyan kimse yoksa çizilmez. -->
                        @if (isCancelledForExam(a.status)) {
                            <div class="mt-3"><app-waitlist-slot-notice [appointmentId]="a.id" /></div>
                        }
                    </div>
                    <div class="flex flex-wrap gap-2 items-center w-full @md:w-auto @md:ml-auto">
                        <!-- İptal edilmiş randevu düzenlenmez (süreç denetimi 68); yeniden planlamak için yeni randevu açılır. -->
                        @if (isCancelledForExam(a.status)) {
                            <!-- Düzenle yok -->
                        } @else if (canRescheduleAppointment && !ro.mutationBlocked() && embedded()) {
                            <button pButton type="button" class="p-button-outlined p-button-secondary" (click)="editRequested.emit(a.id)" data-testid="appointment-edit-inline"><i class="pi pi-pencil"></i>Düzenle</button>
                        } @else if (canRescheduleAppointment && !ro.mutationBlocked()) {
                            <a [routerLink]="['/panel/appointments', a.id, 'edit']" [queryParams]="returnContextQueryParams() ?? undefined" pButton type="button" class="p-button-outlined p-button-secondary"><i class="pi pi-pencil"></i>Düzenle</a>
                        } @else if (canRescheduleAppointment && ro.mutationBlocked()) {
                            <button pButton type="button" [disabled]="true" class="p-button-outlined p-button-secondary"><i class="pi pi-lock"></i>Düzenle (salt okunur)</button>
                        }
                    </div>
                </div>

            </section>

            @if (startExamError(); as startError) {
                <p class="text-danger text-sm mt-0 mb-4" role="alert">{{ startError }}</p>
            }
            @if (canNoShow) {
                <app-appointment-no-show-dialog [(visible)]="noShowOpen" [appointmentId]="a.id" [mode]="noShowMode()" [subject]="noShowSubject()" (done)="onNoShowDone()" />
            }

            <!--
                Eylem şeridi (müşteri/hasta kartıyla aynı): geldi, muayene aç, gelmedi ve iptal; kapalı durumda kilitli görünür.
                Bugünkü planlı randevuda birincil eylem "Geldi" (R-04); sekreter Bugün'e dönmeden kabul eder.
            -->
            @if (canArrive && arrivalOpen()) {
                <app-visit-arrival-dialog [(visible)]="arrivalOpen" [appointment]="arrivalSubject()" (arrived)="onArrived()" />
            }
            @if (canCreateExamination || canNoShow || canCancel || canArrive) {
                <div class="mb-4 py-2 flex flex-wrap gap-2 items-center" role="toolbar" aria-label="Randevu eylemleri" data-testid="appointment-action-bar">
                    @if (showArrive()) {
                        <button pButton type="button" class="p-button-primary" (click)="arrivalOpen.set(true)" data-testid="appointment-arrive"><i class="pi pi-sign-in"></i>Geldi</button>
                    }
                    @if (canCreateExamination && a.clientId?.trim() && a.petId?.trim()) {
                        @if (isCancelledForExam(a.status) || isNoShow(a.status)) {
                            <button pButton type="button" [disabled]="true" class="p-button-primary"><i class="pi pi-ban"></i>Muayeneye al</button>
                        } @else if (ro.mutationBlocked()) {
                            <button pButton type="button" [disabled]="true" class="p-button-primary"><i class="pi pi-lock"></i>Muayeneye al (salt okunur)</button>
                        } @else if (canOpenVisit) {
                            <button pButton type="button" [class]="showArrive() ? 'p-button-outlined p-button-secondary' : 'p-button-primary'" [disabled]="startingExam()" (click)="startExamination()"><i [class]="startingExam() ? 'pi pi-spin pi-spinner' : 'pi pi-plus'"></i>Muayeneye al</button>
                        } @else {
                            <a [routerLink]="['/panel/examinations/new']" [queryParams]="{ clientId: a.clientId, petId: a.petId, appointmentId: a.id }" pButton type="button" class="p-button-primary"><i class="pi pi-plus"></i>Muayene başlat</a>
                        }
                    }
                    @if (canNoShow && !ro.mutationBlocked()) {
                        @if (canMarkNoShow(a.status, a.scheduledAtUtc, now())) {
                            <button pButton type="button" class="p-button-outlined p-button-secondary" (click)="openNoShow('mark')"><i class="pi pi-user-minus"></i>Gelmedi işaretle</button>
                        } @else if (canRevertNoShow(a.status)) {
                            <button pButton type="button" class="p-button-outlined p-button-secondary" (click)="openNoShow('revert')"><i class="pi pi-undo"></i>Gelmedi işaretini geri al</button>
                        }
                    }
                    @if (canCancel && !ro.mutationBlocked() && isCancellable(a.status)) {
                        <button pButton type="button" class="p-button-outlined p-button-danger" (click)="cancelOpen.set(true)" data-testid="appointment-cancel"><i class="pi pi-ban"></i>Randevuyu iptal et</button>
                    }
                    @if (ro.mutationBlocked()) {
                        <span class="text-amber-700 dark:text-amber-300 text-sm" role="status">İşletme salt okunur moddadır; eylemler kapalı.</span>
                    }
                </div>
            }
            @if (canCancel) {
                <app-appointment-cancel-dialog [(visible)]="cancelOpen" [target]="cancelTarget()" (cancelled)="onCancelled(a.id, $event)" />
            }

            <!-- Satır ızgarası: bağlı muayene | notlar (8/4), eşit yükseklik; kırılım içerik alanına göre. -->
            <div class="@container">
                <div class="grid grid-cols-12 gap-4">
                    <div class="card mb-0 h-full min-w-0 col-span-12 @4xl:col-span-8">
                        <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 items-center mb-3">
                            <h5 class="mt-0 mb-0">Bağlı muayene</h5>
                            <a routerLink="/panel/examinations" class="text-primary font-medium no-underline text-sm touch:touch-hit">Muayene listesi →</a>
                        </div>
                        @if (linkedExamLoading()) {
                            <p class="text-muted-color text-sm m-0">{{ copy.loadingDefault }}</p>
                        } @else if (linkedExamError()) {
                            <p class="text-muted-color m-0">{{ linkedExamError() }}</p>
                        } @else if (linkedExamsView().total === 0) {
                            <app-empty-state message="Bu randevuya bağlı muayene kaydı yok." />
                        } @else {
                            <ul class="list-none m-0 p-0">
                                @for (row of linkedExamsView().displayed; track row.id) {
                                    <li class="py-2 border-b border-surface-200 dark:border-surface-700 last:border-b-0 last:pb-0 min-w-0">
                                        <div class="flex flex-wrap gap-2 justify-between items-baseline">
                                            <span class="text-muted-color text-sm min-w-0">{{ row.examinedAtUtc | trDateTime }}</span>
                                            <a [routerLink]="['/panel/examinations', row.id]" class="text-primary font-medium no-underline text-sm shrink-0 touch:touch-hit">Muayene detayı →</a>
                                        </div>
                                        <div class="font-medium min-w-0 break-words">{{ row.visitReason }}</div>
                                    </li>
                                }
                            </ul>
                        }
                    </div>
                    <div class="card mb-0 h-full min-w-0 col-span-12 @4xl:col-span-4">
                        <h5 class="mt-0 mb-3">Notlar</h5>
                        @if (a.notes === emptyMark) {
                            <app-empty-state message="Not yok." />
                        } @else {
                            <p class="m-0 whitespace-pre-wrap">{{ a.notes }}</p>
                        }
                    </div>
                </div>
            </div>
        }
    `
})
export class AppointmentDetailPageComponent implements OnInit {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly appointmentsService = inject(AppointmentsService);
    private readonly related = inject(DetailRelatedSummariesService);
    private readonly auth = inject(AuthService);
    private readonly visitsService = inject(VisitsService);
    private readonly messages = inject(MessageService);
    readonly ro = inject(TenantReadOnlyContextService);

    /** Pencere kipi (takvim): kimlik rotadan değil buradan gelir; geri bağlantısı yok, düzenleme `editRequested` ile pencerede. */
    readonly appointmentId = input<string | null>(null);
    readonly embedded = computed(() => !!this.appointmentId());
    readonly editRequested = output<string>();
    /** Randevu değişti (iptal, geri alma, gelmedi): çağıran takvimi yeniler. */
    readonly changed = output<void>();

    readonly copy = PANEL_COPY;
    readonly emptyMark = '—';

    private readonly loader = new RouteEntityLoader<AppointmentDetailVm>({
        fetch: (id) => this.appointmentsService.getAppointmentById(id),
        invalidIdMessage: 'Geçersiz randevu.',
        onLoaded: (x) => {
            this.now.set(new Date());
            this.loadLinkedExaminations(x);
        }
    });

    readonly loading = this.loader.loading;
    readonly error = this.loader.error;
    readonly appt = this.loader.value;

    readonly linkedExamLoading = signal(false);
    readonly linkedExamError = signal<string | null>(null);
    readonly linkedExams = signal<ExaminationListItemVm[]>([]);
    readonly linkedExamsView = computed(() => sliceDetailRelatedList(this.linkedExams()));
    readonly returnUrl = signal<string | null>(null);
    readonly backLabel = signal('Randevu listesine dön');
    readonly backLink = computed(() => this.router.parseUrl(this.returnUrl() ?? '/panel/appointments'));

    readonly statusLabel = appointmentStatusLabel;
    readonly statusSeverity = appointmentStatusSeverity;
    readonly typeDisplay = appointmentTypeDisplayLabel;
    readonly canRescheduleAppointment = this.auth.hasOperationClaim(APPOINTMENTS_RESCHEDULE_CLAIM);
    readonly canCreateExamination = this.auth.hasOperationClaim(EXAMINATIONS_CREATE_CLAIM);
    /** Geliş açma yetkisi varsa muayene önce geliş (Visit) üzerinden açılır (ADR-017 K7); yoksa randevu bağlamlı eski yol. */
    readonly canOpenVisit = this.auth.hasOperationClaim(VISITS_CREATE_CLAIM);
    readonly startingExam = signal(false);
    /** "Geldi": geliş açma yetkisi; düğme yalnız bugünkü planlı randevuda ve salt okunur değilken görünür. */
    readonly canArrive = this.auth.hasOperationClaim(VISITS_CREATE_CLAIM);
    readonly arrivalOpen = signal(false);
    readonly showArrive = computed(() => {
        const a = this.appt();

        return this.canArrive && !this.ro.mutationBlocked() && !!a?.petId && canCancelAppointment(a.status) && toIstanbulDateInputValue(a.scheduledAtUtc) === istanbulTodayYmd();
    });
    readonly arrivalSubject = computed<ArrivalAppointment | null>(() => {
        const a = this.appt();

        return a
            ? {
                  appointmentId: a.id,
                  petName: a.petName,
                  speciesName: a.speciesName ?? '',
                  clientId: a.clientId ?? '',
                  clientName: a.clientName,
                  appointmentReasonName: null,
                  // Detayda boş not "—" yer tutucusudur; geliş nedenine taşınmaz.
                  appointmentNotes: a.notes && a.notes !== '—' ? a.notes : null,
                  responsibleVeterinarianUserId: a.veterinarianUserId
              }
            : null;
    });
    readonly startExamError = signal<string | null>(null);
    readonly isCancelledForExam = isAppointmentCancelledStatus;
    readonly isNoShow = isAppointmentNoShowStatus;
    readonly canMarkNoShow = canMarkAppointmentNoShow;
    readonly canRevertNoShow = canRevertAppointmentNoShow;
    readonly canNoShow = this.auth.hasOperationClaim(APPOINTMENTS_NOSHOW_CLAIM);
    readonly noShowOpen = signal(false);
    /** İptal (`Appointments.Cancel`, yalnız Planlandı randevu; ADR-026 madde 7) ve "Geri al" bandı (B2). */
    readonly canCancel = this.auth.hasOperationClaim(APPOINTMENTS_CANCEL_CLAIM);
    readonly isCancellable = canCancelAppointment;
    readonly cancelOpen = signal(false);
    readonly lastCancel = signal<{ id: string; undoWindowSeconds: number; ownerNotice?: string | null } | null>(null);
    readonly cancelTarget = computed<AppointmentCancelTarget | null>(() => {
        const a = this.appt();

        return a ? { id: a.id, petName: a.petName, clientName: a.clientName, scheduledAtUtc: a.scheduledAtUtc } : null;
    });
    readonly noShowMode = signal<'mark' | 'revert'>('mark');
    /** Gelmedi koşulu (saati geçmiş mi) için saat; sayfa yüklenince/yenilenince güncellenir. */
    readonly now = signal(new Date());
    readonly noShowSubject = computed(() => {
        const a = this.appt();

        return a ? `${a.petName} · ${a.clientName} · ${formatUtcIsoAsLocalDateTimeDisplay(a.scheduledAtUtc)}` : '';
    });

    ngOnInit(): void {
        const embeddedId = this.appointmentId();

        if (embeddedId) {
            this.loader.initWithId(embeddedId);

            return;
        }

        this.readReturnContext();

        if (this.route.snapshot.queryParamMap.get('saved') === '1') {
            addTracedToastOnOpen(this.messages, 'AppointmentDetailPage', this.router.url, {
                severity: 'success',
                summary: 'Tamam',
                detail: 'Randevu kaydedildi.'
            });
            void this.router.navigate([], {
                relativeTo: this.route,
                queryParams: { saved: null },
                queryParamsHandling: 'merge',
                replaceUrl: true
            });
        }

        this.loader.init();
    }

    /** Randevunun gelişini açar (açık geliş varsa o döner) ve muayeneyi `visitId` ile açar; Bugün'ün "Muayene aç" akışıyla aynı yol. */
    /** Tek satır zaman: başlangıç tarih-saati, bitiş saati ve süre. */
    timeLine(a: AppointmentDetailVm): string {
        const end = toIstanbulTimeInputValue(a.scheduledEndUtc);

        return [`${formatUtcIsoAsLocalDateTimeDisplay(a.scheduledAtUtc)}${end ? `–${end}` : ''}`, a.durationLabel].filter(Boolean).join(' · ');
    }

    onArrived(): void {
        this.loader.reload();
    }

    startExamination(): void {
        const a = this.appt();

        if (!a || this.startingExam()) {
            return;
        }

        this.startExamError.set(null);
        this.startingExam.set(true);
        this.visitsService
            .getCurrentVeterinarianUserId()
            .pipe(switchMap((vetId) => this.visitsService.createVisit({ appointmentId: a.id, responsibleVeterinarianUserId: vetId })))
            .subscribe({
                next: ({ visit }) => {
                    this.startingExam.set(false);
                    void this.router.navigate(['/panel/examinations/new'], {
                        queryParams: { visitId: visit.id, clientId: a.clientId, petId: a.petId }
                    });
                },
                error: (e: unknown) => {
                    this.startingExam.set(false);
                    this.startExamError.set(panelHttpFailureMessage(e, 'Geliş kaydı açılamadı.'));
                }
            });
    }

    openNoShow(mode: 'mark' | 'revert'): void {
        this.noShowMode.set(mode);
        this.noShowOpen.set(true);
    }

    onNoShowDone(): void {
        this.now.set(new Date());
        this.reload();
        this.changed.emit();
    }

    onCancelled(appointmentId: string, result: AppointmentCancelResult): void {
        this.lastCancel.set({ id: appointmentId, undoWindowSeconds: result.undoWindowSeconds, ownerNotice: result.ownerNotice });
        this.reload();
        this.changed.emit();
    }

    onCancelReverted(): void {
        this.reload();
        this.changed.emit();
    }

    reload(): void {
        this.loader.reload();
    }

    returnContextQueryParams(): Record<string, string> | null {
        const url = this.returnUrl();

        if (!url) {
            return null;
        }

        return { returnUrl: url, returnLabel: this.backLabel() };
    }

    private loadLinkedExaminations(x: AppointmentDetailVm): void {
        this.linkedExamLoading.set(true);
        this.linkedExamError.set(null);
        this.related.loadExaminationsLinkedToAppointment(x.id).subscribe({
            next: (items) => {
                this.linkedExams.set(items);
                this.linkedExamLoading.set(false);
            },
            error: (e: Error) => {
                this.linkedExamError.set(panelHttpFailureMessage(e, 'Bağlı muayeneler yüklenemedi.'));
                this.linkedExamLoading.set(false);
            }
        });
    }

    private readReturnContext(): void {
        const query = this.route.snapshot.queryParamMap;
        const safeUrl = this.normalizeSafeReturnUrl(query.get('returnUrl'));

        this.returnUrl.set(safeUrl);

        if (safeUrl) {
            const label = query.get('returnLabel')?.trim();

            this.backLabel.set(label || 'Randevu takvimine dön');

            return;
        }

        this.backLabel.set('Randevu listesine dön');
    }

    private normalizeSafeReturnUrl(raw: string | null): string | null {
        const value = raw?.trim();

        if (!value) {
            return null;
        }

        if (!value.startsWith('/panel/')) {
            return null;
        }

        return value;
    }
}
