import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { CareInstructionsSectionComponent } from '@/app/entities/care-instruction/components/care-instructions-section.component';
import { MedicationChartSectionComponent } from '@/app/entities/hospitalization-medication/components/medication-chart-section.component';
import { VitalMeasurementsSectionComponent } from '@/app/entities/vital-measurement/components/vital-measurements-section.component';
import type { HospitalizationDetailVm } from '@/app/entities/hospitalization/models/hospitalization-vm.model';
import { HospitalizationsService } from '@/app/entities/hospitalization/services/hospitalizations.service';
import { type HospitalizationDischargeFieldErrors, parseHospitalizationDischargeHttpError } from '@/app/entities/hospitalization/utils/hospitalization-upsert-validation-parse.utils';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { RecordHistoryButtonComponent } from '@/app/entities/record-history/components/record-history-button.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppDetailActionBarComponent } from '@/app/shared/ui/detail-action-bar/app-detail-action-bar.component';
import { AppDetailIdentityCardComponent } from '@/app/shared/ui/detail-identity-card/app-detail-identity-card.component';
import { AppDetailSubjectLineComponent } from '@/app/shared/ui/detail-subject-line/app-detail-subject-line.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { PetAlertBannerComponent } from '@/app/entities/pet/components/pet-alert-banner.component';
import { fromIstanbulDateTimeLocalInputToUtcIso, toIstanbulDateTimeLocalInputValue } from '@/app/shared/utils/date.utils';
import { ClientOpenBalanceNoticeComponent } from '@/app/entities/client/components/client-open-balance-notice.component';
import { DATETIME_LOCAL_INPUT_MIN, dateTimeYearRangeValidator } from '@/app/shared/utils/date-input-validation.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AuthService } from '@/app/core/auth/auth.service';
import { HOSPITALIZATIONS_DISCHARGE_CLAIM, HOSPITALIZATIONS_UPDATE_CLAIM, PAYMENTS_CREATE_CLAIM, VISITS_READ_CLAIM, VISITS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { catchError, EMPTY } from 'rxjs';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { RouteEntityLoader } from '@/app/shared/panel/route-entity-loader';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';
import { addTracedToast, addTracedToastOnOpen } from '@/app/shared/utils/toast-trace.utils';

/** Düzenleme/oluşturma sonrası dönülen sayfada toast ile gösterilen kısa onay (query `saved`). */
const SAVED_MESSAGES: Record<string, string> = { '1': 'Kayıt güncellendi.', created: 'Kayıt oluşturuldu.' };

@Component({
    selector: 'app-hospitalization-detail-page',
    standalone: true,
    imports: [
        CommonModule,
        ClientOpenBalanceNoticeComponent,
        RouterLink,
        ReactiveFormsModule,
        ButtonModule,
        DialogModule, DialogUnsavedChangesDirective, DialogFocusReturnDirective,
        AppPageHeaderComponent,
        AppDetailIdentityCardComponent,
        AppDetailActionBarComponent,
        AppDetailSubjectLineComponent,
        AppStatusTagComponent,
        RecordHistoryButtonComponent,
        PetAlertBannerComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        DateInputComponent,
        CareInstructionsSectionComponent,
        MedicationChartSectionComponent,
        VitalMeasurementsSectionComponent,
        ReasonConfirmDialogComponent,
        TrDateTimePipe,
        FormSubmitDirective,
        FormErrorSummaryComponent,
        ReadOnlyReasonDirective,
        ToastModule
    ],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />
        @if (completeVisitError(); as message) {
            <p class="mb-4 m-0 text-sm font-medium">{{ message }}</p>
        }
        <!-- "Taburcu işlemi kaydedildi." toast ile gösterilir; bant yalnız bağlı gelişin tamamlanması için kalır. -->
        @if (dischargeVisitId() || visitCompleted()) {
            <div class="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm" role="status">
                <!-- Geliş yatış boyunca açık kalır; taburcuda kapatılması önerilir (kullanıcı kararı 2026-11-19). -->
                @if (dischargeVisitId(); as visitId) {
                    <span class="text-muted-color">Hastanın gelişi hâlâ açık.</span>
                    <button pButton type="button" size="small" [disabled]="completingVisit() || ro.mutationBlocked()" (click)="completeDischargedVisit(visitId)" data-testid="discharge-complete-visit">
                        <i class="p-button-icon" [class]="completingVisit() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Gelişi tamamla
                    </button>
                    <app-client-open-balance-notice class="basis-full" [clientId]="row()?.clientId" hint="Gelişi tamamlamadan önce ödemeyi alabilirsiniz." />
                } @else if (visitCompleted()) {
                    <span class="text-muted-color">Geliş tamamlandı.</span>
                }
            </div>
        }

        @if (loading()) {
            <app-loading-state message="Kayıt yükleniyor…" />
        } @else if (error()) {
            <div class="card">
                <app-error-state [detail]="error()!" (retry)="reload()" />
            </div>
        } @else if (row(); as r) {
            <app-page-header categoryLink="/panel/hospitalizations" categoryLinkLabel="Listeye dön" />

            <!-- Kimlik kartı: yatış nedeni + durum rozeti, yatış tarihi, kayıt satırı, hasta/sahip ve konum; sağda Düzenle ve geçmiş; gösterge şeridi. -->
            <app-detail-identity-card icon="pi pi-building" [title]="r.reason" [subtitle]="r.admittedAtUtc | trDateTime" [meta]="'Oluşturulma: ' + (r.createdAtUtc | trDateTime) + ' · Güncellenme: ' + (r.updatedAtUtc | trDateTime)" ariaLabel="Yatış kimliği" testId="hospitalization-identity-card">
                <app-status-tag badges [label]="r.isCancelled ? 'İptal' : r.isActive ? 'Aktif yatış' : 'Taburcu'" [severity]="r.isCancelled ? 'danger' : r.isActive ? 'warn' : 'secondary'" />
                <app-detail-subject-line [petId]="r.petId" [petName]="r.petName" [clientId]="r.clientId" [clientName]="r.clientName">
                    @if (r.locationLabel) {
                        <span class="min-w-0"><span class="text-muted-color">Konum:</span> <span class="font-medium" data-testid="hospitalization-location">{{ r.locationLabel }}</span></span>
                    }
                </app-detail-subject-line>
                @if (r.isCancelled) {
                    <p class="m-0 mt-3 inline-flex items-start gap-2 rounded-border border border-red-200 bg-red-50 px-2.5 py-1.5 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300" role="status" data-testid="hospitalization-cancelled">
                        <i class="pi pi-ban text-xs mt-1" aria-hidden="true"></i>
                        <span><span class="font-medium">İptal edildi</span> · {{ r.cancelledAtUtc | trDateTime }}<span class="block whitespace-pre-wrap">Gerekçe: {{ r.cancelReason ?? '—' }}</span></span>
                    </p>
                }
                <ng-container actions>
                    @if (r.isActive && canUpdateHospitalization) {
                        @if (!ro.mutationBlocked()) {
                            <a [routerLink]="['/panel/hospitalizations', r.id, 'edit']" pButton type="button" class="p-button-outlined p-button-secondary"><i class="pi pi-pencil"></i>Düzenle</a>
                        } @else {
                            <button pButton type="button" [disabled]="true" class="p-button-outlined p-button-secondary"><i class="pi pi-lock"></i>Düzenle (salt okunur)</button>
                        }
                    }
                    <app-record-history-button resource="hospitalizations" [recordId]="r.id" />
                    @if (!r.isCancelled && canUpdateHospitalization && !ro.mutationBlocked()) {
                        <button pButton type="button" class="p-button-danger p-button-outlined" (click)="cancelVisible.set(true)" data-testid="hospitalization-cancel"><i class="pi pi-ban"></i>İptal et</button>
                    }
                </ng-container>
                <div stat>
                    <dt>Yatış</dt>
                    <dd class="font-semibold text-surface-900 dark:text-surface-0 tabular-nums">{{ r.admittedAtUtc | trDateTime }}</dd>
                </div>
                <div stat>
                    <dt>Planlı taburcu</dt>
                    <dd>
                        @if (r.plannedDischargeAtUtc) {
                            <span class="font-semibold text-surface-900 dark:text-surface-0 tabular-nums">{{ r.plannedDischargeAtUtc | trDateTime }}</span>
                        } @else {
                            <span class="field-empty">Belirsiz</span>
                        }
                    </dd>
                </div>
                <div stat>
                    <dt>Taburcu</dt>
                    <dd>
                        @if (r.dischargedAtUtc) {
                            <span class="font-semibold text-surface-900 dark:text-surface-0 tabular-nums">{{ r.dischargedAtUtc | trDateTime }}</span>
                        } @else {
                            <span class="field-empty">Henüz taburcu değil</span>
                        }
                    </dd>
                </div>
                <div stat>
                    <dt>Muayene</dt>
                    <dd>
                        @if (r.examinationId) {
                            <a [routerLink]="['/panel/examinations', r.examinationId]" class="text-primary font-semibold no-underline">Muayene kaydına git →</a>
                        } @else {
                            <span class="field-empty">Bağlı muayene yok</span>
                        }
                    </dd>
                </div>
            </app-detail-identity-card>
            <app-pet-alert-banner [petId]="r.petId" />

            <!-- Eylem şeridi: taburcu ve ödeme; salt okunurda kilitli. -->
            @if ((r.isActive && canUpdateHospitalization && canDischargeHospitalization) || (canCreatePayment && r.examinationId?.trim() && r.clientId?.trim() && r.petId?.trim())) {
                <app-detail-action-bar ariaLabel="Yatış eylemleri">
                    @if (r.isActive && canUpdateHospitalization && canDischargeHospitalization) {
                        @if (!ro.mutationBlocked()) {
                            <button pButton type="button" (click)="openDischargeDialog()"><i class="p-button-icon pi pi-sign-out"></i>Taburcu et</button>
                        } @else {
                            <button pButton type="button" severity="secondary" [disabled]="true"><i class="p-button-icon pi pi-lock"></i>Taburcu et (salt okunur)</button>
                        }
                    }
                    @if (canCreatePayment && r.examinationId?.trim() && r.clientId?.trim() && r.petId?.trim()) {
                        @if (!ro.mutationBlocked()) {
                            <a [routerLink]="['/panel/payments/new']" [queryParams]="{ clientId: r.clientId, petId: r.petId, examinationId: r.examinationId }" pButton type="button" class="p-button-outlined p-button-secondary"><i class="pi pi-wallet"></i>Ödeme al</a>
                        } @else {
                            <button pButton type="button" [disabled]="true" class="p-button-outlined p-button-secondary"><i class="pi pi-lock"></i>Ödeme al (salt okunur)</button>
                        }
                    }
                </app-detail-action-bar>
            }

            <!-- Satır ızgarası: vital ölçümleri tam genişlik; yatış notları | taburcu notu (8/4, eşit yükseklik); bakım talimatları tam genişlik. -->
            <div class="@container flex flex-col gap-4">
                @if (r.petId) {
                    <app-vital-measurements-section [petId]="r.petId!" [hospitalizationId]="r.id" [admittedAtUtc]="r.admittedAtUtc" [entryClosed]="!r.isActive" />
                }
                <div class="grid grid-cols-12 gap-4">
                    <div class="card mb-0 h-full min-w-0 col-span-12" [class.@4xl:col-span-8]="!!r.dischargeNote">
                        <h5 class="mt-0 mb-3">Yatış notları</h5>
                        @if (r.notes === emptyMark) {
                            <p class="m-0 field-empty">Not yok</p>
                        } @else {
                            <p class="m-0 whitespace-pre-wrap">{{ r.notes }}</p>
                        }
                    </div>
                    @if (r.dischargeNote) {
                        <div class="card mb-0 h-full min-w-0 col-span-12 @4xl:col-span-4">
                            <h5 class="mt-0 mb-3">Taburcu notu</h5>
                            <p class="m-0 whitespace-pre-wrap" data-testid="discharge-note">{{ r.dischargeNote }}</p>
                        </div>
                    }
                </div>
                <app-medication-chart-section [hospitalizationId]="r.id" />
                @if (r.petId) {
                    <app-care-instructions-section [hospitalizationId]="r.id" [petId]="r.petId!" />
                }
            </div>
        }

        <app-reason-confirm-dialog
            [(visible)]="cancelVisible"
            header="Yatışı iptal et"
            [summary]="cancelSummary()"
            description="Yanlış açılan yatış içindir; taburcu yerine kullanılmaz. İptal edilen yatış silinmez, etkin yatış sayılmaz ve listelerde varsayılan olarak gizlenir. Geri alınamaz."
            confirmLabel="Yatışı iptal et"
            failureFallback="Yatış iptal edilemedi."
            [execute]="cancelHospitalization"
            (confirmed)="reload()"
        />

        <p-dialog [appUnsavedChanges]="dischargeForm.dirty" header="Taburcu işlemi" [modal]="true" [(visible)]="dischargeDialogVisible" [style]="{ width: 'min(32rem, 95vw)' }" [draggable]="false" [focusOnShow]="false" (onHide)="onDischargeDialogHide()">
            <p class="text-sm text-muted-color mt-0 mb-4">Taburcu tarihi ve saati zorunludur. İşlem sonrası kayıt kapatılır.</p>
            <app-client-open-balance-notice class="block mb-4" [clientId]="row()?.clientId" hint="Taburcudan önce ödemeyi alabilirsiniz." />
            <form appFormSubmit [formGroup]="dischargeForm" (ngSubmit)="onDischargeSubmit()">
                <app-form-error-summary />
                <div class="flex flex-col gap-4">
                    <div>
                        <label for="dischargedAtLocal" class="block text-sm font-medium text-muted-color mb-2">Taburcu tarihi / saati *</label>
                        <app-date-input inputId="dischargedAtLocal" type="datetime-local" formControlName="dischargedAtLocal" [min]="dischargeMin()" limit="past" />
                        @if (dischargeForm.controls.dischargedAtLocal.hasError('dateYearInvalid') && dischargeForm.controls.dischargedAtLocal.touched) {
                            <small class="text-danger block">Yıl 4 haneli olmalıdır.</small>
                        } @else if (dischargeForm.controls.dischargedAtLocal.hasError('required') && dischargeForm.controls.dischargedAtLocal.touched) {
                            <small class="text-danger">Zorunlu.</small>
                        } @else if (dischargeFieldErrors().dischargedAtLocal) {
                            <small class="text-danger">{{ dischargeFieldErrors().dischargedAtLocal }}</small>
                        }
                    </div>
                    <div>
                        <label for="dischargeNote" class="block text-sm font-medium text-muted-color mb-2">Taburcu notu</label>
                        <textarea id="dischargeNote" rows="3" class="w-full p-inputtext p-component" formControlName="dischargeNote"></textarea>
                        <small class="text-muted-color">Giriş notunu değiştirmez; hasta sahibine verilecek talimat için “Bakım talimatları” bölümünü kullanın.</small>
                        @if (dischargeFieldErrors().dischargeNote) {
                            <small class="text-danger block">{{ dischargeFieldErrors().dischargeNote }}</small>
                        }
                    </div>
                </div>
                @if (dischargeConflict()) {
                    <div class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 mt-4" role="alert">
                        <p class="text-amber-800 dark:text-amber-200 m-0 font-medium">{{ dischargeSubmitError() }}</p>
                        <div class="mt-3">
                            <button pButton type="button" severity="secondary" size="small" (click)="discardDischargeAndReload()"><i class="p-button-icon pi pi-refresh"></i>Yazdıklarımı atıp güncel kaydı yükle</button>
                        </div>
                    </div>
                } @else if (dischargeSubmitError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ dischargeSubmitError() }}</p>
                }
                <div class="flex flex-wrap justify-end gap-2 mt-4">
                    <button pButton type="button" severity="secondary" (click)="dischargeDialogVisible.set(false)" [disabled]="dischargeSubmitting()">Vazgeç</button>
                    <button pButton type="submit" [disabled]="ro.mutationBlocked() || dischargeSubmitting()" appReadOnlyReason><i class="p-button-icon" [class]="dischargeSubmitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Taburcu et</button>
                </div>
            </form>
        </p-dialog>
    `
})
export class HospitalizationDetailPageComponent implements OnInit {
    /** Taburcu yatıştan önce olamaz; yatış bilinmiyorsa yalnız genel alt sınır. */
    protected readonly dischargeMin = computed(() => {
        const admittedUtc = this.row()?.admittedAtUtc;

        return (admittedUtc ? toIstanbulDateTimeLocalInputValue(admittedUtc) : '') || DATETIME_LOCAL_INPUT_MIN;
    });
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly messages = inject(MessageService);
    private readonly hospitalizationsService = inject(HospitalizationsService);
    private readonly fb = inject(FormBuilder);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);

    private readonly loader = new RouteEntityLoader<HospitalizationDetailVm>({
        fetch: (id) => this.hospitalizationsService.getHospitalizationById(id),
        invalidIdMessage: 'Geçersiz kayıt.',
        errorMessage: (e) => (e instanceof Error ? e.message : 'Kayıt yüklenemedi.'),
        onRouteChange: (id) => this.resetForRoute(id)
    });

    readonly loading = this.loader.loading;
    readonly error = this.loader.error;
    readonly row = this.loader.value;
    /** Taburcu sonrası "Gelişi tamamla" başarısız olursa üstte gösterilen hata. */
    readonly completeVisitError = signal<string | null>(null);
    /** Taburcudan sonra hâlâ açık (muayenede) olan bağlı geliş; "Gelişi tamamla" önerilir. */
    readonly dischargeVisitId = signal<string | null>(null);
    readonly completingVisit = signal(false);
    readonly visitCompleted = signal(false);
    private readonly visitsService = inject(VisitsService);
    private readonly canReadVisit = this.auth.hasOperationClaim(VISITS_READ_CLAIM);
    private readonly canUpdateVisit = this.auth.hasOperationClaim(VISITS_UPDATE_CLAIM);

    readonly cancelVisible = signal(false);
    protected readonly cancelSummary = computed(() => {
        const r = this.row();

        return r ? `${r.reason} · ${r.petName}` : null;
    });

    /** Gerekçeli iptal; ekranın açıldığı sürümle (çakışmada backend 409 mesajı diyalogda kalır). */
    protected readonly cancelHospitalization = (reason: string) => this.hospitalizationsService.cancelHospitalization(this.row()!.id, reason, this.row()!.rowVersion);

    readonly dischargeDialogVisible = signal(false);
    readonly dischargeSubmitting = signal(false);
    readonly dischargeSubmitError = signal<string | null>(null);
    readonly dischargeFieldErrors = signal<HospitalizationDischargeFieldErrors>({});
    readonly dischargeConflict = signal(false);

    readonly dischargeForm = this.fb.nonNullable.group({
        dischargedAtLocal: ['', [Validators.required, dateTimeYearRangeValidator()]],
        dischargeNote: ['']
    });

    readonly canUpdateHospitalization = this.auth.hasOperationClaim(HOSPITALIZATIONS_UPDATE_CLAIM);
    readonly canDischargeHospitalization = this.auth.hasOperationClaim(HOSPITALIZATIONS_DISCHARGE_CLAIM);
    readonly canCreatePayment = this.auth.hasOperationClaim(PAYMENTS_CREATE_CLAIM);
    /** Mapper boş metin için kullandığı EM ile aynı. */
    readonly emptyMark = '—';

    ngOnInit(): void {
        this.loader.init();
    }

    openDischargeDialog(): void {
        if (this.ro.mutationBlocked() || !this.canDischargeHospitalization) {
            return;
        }

        // Taburcu çoğunlukla şimdi yapılır: alan şimdiyle dolu gelir, değiştirilebilir (süreç denetimi 39).
        this.dischargeForm.reset({ dischargedAtLocal: toIstanbulDateTimeLocalInputValue(new Date().toISOString()), dischargeNote: '' });
        this.dischargeSubmitError.set(null);
        this.dischargeFieldErrors.set({});
        this.dischargeConflict.set(false);
        this.dischargeDialogVisible.set(true);
    }

    onDischargeDialogHide(): void {
        this.dischargeSubmitError.set(null);
        this.dischargeFieldErrors.set({});
        this.dischargeConflict.set(false);
    }

    /** Çakışmada yazılanlar atılır; kayıt (yeni `rowVersion` ile) yeniden yüklenir. */
    discardDischargeAndReload(): void {
        this.dischargeDialogVisible.set(false);
        this.reload();
    }

    onDischargeSubmit(): void {
        const id = this.loader.id;

        if (!id || this.ro.mutationBlocked() || !this.canDischargeHospitalization) {
            return;
        }

        this.dischargeSubmitError.set(null);
        this.dischargeFieldErrors.set({});
        this.dischargeConflict.set(false);

        if (this.dischargeForm.invalid) {
            this.dischargeForm.markAllAsTouched();

            return;
        }

        const v = this.dischargeForm.getRawValue();
        const dischargedAtUtc = fromIstanbulDateTimeLocalInputToUtcIso(v.dischargedAtLocal);

        if (!dischargedAtUtc) {
            this.dischargeSubmitError.set('Geçerli bir taburcu tarihi ve saati seçin.');

            return;
        }

        this.dischargeSubmitting.set(true);
        this.hospitalizationsService
            .dischargeHospitalization(id, {
                dischargedAtUtc,
                dischargeNote: v.dischargeNote,
                rowVersion: this.row()?.rowVersion
            })
            .subscribe({
                next: () => {
                    this.dischargeSubmitting.set(false);

                    // Bu arada başka yatışa geçildiyse önceki kaydın sonucu yeni kayıtta gösterilmez.
                    if (id !== this.loader.id) {
                        return;
                    }

                    this.dischargeDialogVisible.set(false);
                    addTracedToast(this.messages, 'HospitalizationDetailPage', this.router.url, {
                        severity: 'success',
                        summary: 'Tamam',
                        detail: 'Taburcu işlemi kaydedildi.'
                    });
                    this.offerVisitCompletion(this.row()?.visitId ?? null);
                    this.reload();
                },
                error: (e: unknown) => {
                    this.dischargeSubmitting.set(false);

                    if (e instanceof HttpErrorResponse) {
                        const parsed = parseHospitalizationDischargeHttpError(e);

                        this.dischargeFieldErrors.set(parsed.fieldErrors);
                        this.dischargeConflict.set(parsed.isConcurrencyConflict);
                        this.dischargeSubmitError.set(parsed.summaryMessage);

                        return;
                    }

                    this.dischargeSubmitError.set(e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
                }
            });
    }

    reload(): void {
        this.loader.reload();
    }

    /** Bağlı geliş hâlâ muayenedeyse tamamlama önerilir; okunamazsa sessizce atlanır. */
    private offerVisitCompletion(visitId: string | null): void {
        this.dischargeVisitId.set(null);
        this.visitCompleted.set(false);

        if (!visitId || !this.canReadVisit || !this.canUpdateVisit) {
            return;
        }

        this.visitsService
            .getVisitById(visitId)
            .pipe(catchError(() => EMPTY))
            .subscribe((v) => {
                if (!v.isVoided && v.careStatus === 'InProgress') {
                    this.dischargeVisitId.set(visitId);
                }
            });
    }

    /** Yatış işlem olduğu için "muayene ve ücret yok" sorusu gerekmez. */
    completeDischargedVisit(visitId: string): void {
        if (this.completingVisit() || this.ro.mutationBlocked()) {
            return;
        }

        this.completingVisit.set(true);
        this.visitsService.completeVisit(visitId).subscribe({
            next: () => {
                this.completingVisit.set(false);
                this.dischargeVisitId.set(null);
                this.visitCompleted.set(true);
            },
            error: (e: unknown) => {
                this.completingVisit.set(false);
                this.dischargeSubmitError.set(null);
                this.completeVisitError.set(e instanceof Error ? e.message : 'Geliş tamamlanamadı.');
            }
        });
    }

    /** Aynı bileşende başka yatışa geçişte önceki kaydın mesajları ve taburcu diyaloğu kalmaz. */
    private resetForRoute(id: string | null): void {
        const savedMessage = id ? SAVED_MESSAGES[this.route.snapshot.queryParamMap.get('saved') ?? ''] : undefined;

        if (savedMessage) {
            addTracedToastOnOpen(this.messages, 'HospitalizationDetailPage', this.router.url, { severity: 'success', summary: 'Tamam', detail: savedMessage });
        }

        this.completeVisitError.set(null);
        this.dischargeVisitId.set(null);
        this.visitCompleted.set(false);
        this.cancelVisible.set(false);
        this.dischargeDialogVisible.set(false);
        this.onDischargeDialogHide();
    }
}
