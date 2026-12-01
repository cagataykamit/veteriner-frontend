import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { PetSearchComponent } from '@/app/entities/pet/components/pet-search.component';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, OnInit, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import { mapAppointmentUpsertFormToUpdateRequest } from '@/app/entities/appointment/data/appointment.mapper';
import { AppointmentsService } from '@/app/entities/appointment/services/appointments.service';
import { type AppointmentUpsertFieldErrors, type AppointmentUpsertFormFieldKey, parseAppointmentUpsertHttpError } from '@/app/features/appointments/utils/appointment-upsert-validation-parse.utils';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { messageFromClinicResolutionHttpError } from '@/app/features/appointments/utils/clinic-resolution-error.utils';
import { APPOINTMENT_TYPE_WRITE_OPTIONS } from '@/app/entities/appointment/utils/appointment-type.utils';
import { appointmentStatusLabel, appointmentStatusSeverity } from '@/app/entities/appointment/utils/appointment-status.utils';
import { APPOINTMENT_NOTES_MAX_LENGTH, appointmentLatestDateYmd } from '@/app/features/appointments/utils/appointment-schedule-validation.utils';
import type { ClinicWorkingHourVm } from '@/app/entities/clinic/models/clinic-working-hours-vm.model';
import { trimClientIdControlValue, type SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { messageFromHttpError, panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { fromIstanbulDateAndTimeToUtcIso, toIstanbulDateInputValue, toIstanbulTimeInputValue } from '@/app/shared/utils/date.utils';
import { DATE_INPUT_MAX, DATE_INPUT_MIN, dateYearRangeValidator } from '@/app/shared/utils/date-input-validation.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { AuthService } from '@/app/core/auth/auth.service';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppointmentReasonVetFieldsComponent } from '@/app/features/appointments/components/appointment-reason-vet-fields.component';
import { AppointmentResourceFieldsComponent } from '@/app/features/appointments/components/appointment-resource-fields.component';
import type { HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { FormFieldComponent } from '@/app/shared/forms/form-field/form-field.component';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';
import { AppointmentOverridePromptComponent } from '@/app/features/appointments/components/appointment-override-prompt.component';
import { isOverridableAppointmentError } from '@/app/features/appointments/utils/appointment-upsert-error.utils';
import { bookingDayForUser, markOutOfHoursOptions } from '@/app/features/appointments/utils/appointment-override-hours.utils';
import { APPOINTMENTS_OVERRIDE_CLAIM } from '@/app/core/auth/operation-claims.constants';

@Component({
    selector: 'app-appointment-edit-page',
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        ButtonModule,
        InputTextModule,
        SelectModule,
        AppPageHeaderComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        ClientSearchComponent,
        PetSearchComponent,
        DateInputComponent,
        AppStatusTagComponent,
        AppointmentReasonVetFieldsComponent,
        AppointmentResourceFieldsComponent,
        FormFieldComponent, FormSubmitDirective,
        FormErrorSummaryComponent,
        ReadOnlyReasonDirective,
        AppointmentOverridePromptComponent
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (loading()) {
            <app-loading-state message="Randevu düzenleme bilgileri yükleniyor…" />
        } @else if (loadError()) {
            <div class="card">
                <app-error-state [detail]="loadError()!" (retry)="reload()" />
            </div>
        } @else {
            @if (!embeddedId()) {
                <app-page-header [categoryLink]="backLink()" [categoryLinkLabel]="backLabel()" title="Randevuyu düzenle" description="Randevu kaydını güncelleyin." />
            }

            <div class="card">
                @if (ro.mutationBlocked()) {
                    <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-4" role="status">İşletme salt okunur moddadır; değişiklik kaydedilemez.</p>
                }
                @if (selectionError()) {
                    <p class="text-danger mt-0 mb-4" role="alert">{{ selectionError() }}</p>
                }
                <p class="text-sm text-muted-color mt-0 mb-4">Aktif klinik: {{ activeClinicLabel() }}</p>
                <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()">
                    <app-form-error-summary />
                    <div class="grid grid-cols-12 gap-4">
                        <app-form-field class="col-span-12 md:col-span-6" label="Müşteri" fieldId="clientId" [error]="apiFieldErrors().clientId ? apiFieldErrors().clientId : form.controls.clientId.invalid && form.controls.clientId.touched ? 'Müşteri seçimi zorunludur.' : null" [required]="true">
                            <app-client-search inputId="clientId" formControlName="clientId" />
                        </app-form-field>
                        <app-form-field class="col-span-12 md:col-span-6" label="Hasta" fieldId="petId" [error]="apiFieldErrors().petId ? apiFieldErrors().petId : form.controls.petId.invalid && form.controls.petId.touched ? 'Hasta seçimi zorunludur.' : null" [required]="true">
                            <app-pet-search inputId="petId" formControlName="petId" [clientId]="form.controls.clientId.value" />
                        </app-form-field>
                        <app-form-field class="col-span-12 md:col-span-6" label="Randevu tarihi" fieldId="scheduledDate" [error]="form.controls.scheduledDate.hasError('dateYearInvalid') && form.controls.scheduledDate.touched ? 'Yıl 4 haneli olmalıdır.' : apiFieldErrors().scheduledAtLocal ? apiFieldErrors().scheduledAtLocal : form.controls.scheduledDate.hasError('required') && form.controls.scheduledDate.touched ? 'Randevu tarihi zorunludur.' : null" [required]="true">
                            <app-date-input inputId="scheduledDate" type="date" formControlName="scheduledDate" [min]="dateInputMin" [max]="maxScheduledDate()" />
                        </app-form-field>
                        <div class="col-span-12 md:col-span-6">
                            <label for="scheduledTime" class="block text-sm font-medium text-muted-color mb-2">Randevu saati *</label>
                            <p-select
                                inputId="scheduledTime"
                                formControlName="scheduledTime"
                                [options]="timeOptions()"
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Randevu saati seçin"
                                [showClear]="true"
                                class="w-full vet-time-select"
                                panelStyleClass="vet-time-select-panel"
                                [disabled]="timeOptions().length === 0 || !!workingHoursLoadError()"
                            />
                            @if (form.controls.scheduledTime.invalid && form.controls.scheduledTime.touched) {
                                <small class="text-danger">Randevu saati zorunludur.</small>
                            } @else if (workingHoursLoadError(); as whErr) {
                                <small class="text-danger">{{ whErr }}</small>
                            } @else if (form.controls.scheduledDate.value && timeOptions().length === 0) {
                                <small class="text-warn">Seçilen gün için uygun randevu saati bulunmuyor.</small>
                            }
                            @if (clinicSlotIntervalMinutes(); as startIntervalMinutes) {
                                <small class="block text-muted-color mt-1">Bu klinikte randevular {{ startIntervalMinutes }} dakikalık aralıklarla başlatılır.</small>
                            }
                        </div>
                        <app-form-field class="col-span-12 md:col-span-6" label="Randevu süresi (dakika)" fieldId="durationMinutes" [error]="apiFieldErrors().durationMinutes ? apiFieldErrors().durationMinutes : form.controls.durationMinutes.invalid && form.controls.durationMinutes.touched ? 'Randevu süresi 5 ile 240 dakika arasında olmalıdır.' : null" [required]="true">
                            <input id="durationMinutes" type="number" class="w-full p-inputtext p-component" formControlName="durationMinutes" min="5" max="240" step="1" />
                        </app-form-field>
                        <app-form-field class="col-span-12 md:col-span-6" label="Randevu türü" fieldId="appointmentType" [error]="apiFieldErrors().appointmentType ? apiFieldErrors().appointmentType : form.controls.appointmentType.invalid && form.controls.appointmentType.touched ? 'Randevu türü seçimi zorunludur.' : null" [required]="true">
                            <p-select inputId="appointmentType" formControlName="appointmentType" [options]="typeOptions" optionLabel="label" optionValue="value" placeholder="Randevu türü seçin" [showClear]="true" class="w-full" />
                        </app-form-field>
                        <div class="col-span-12 md:col-span-6">
                            <span id="statusLabel" class="block text-sm font-medium text-muted-color mb-2">Durum</span>
                            <div class="flex min-h-10 items-center" role="group" aria-labelledby="statusLabel" data-testid="appointment-status">
                                <app-status-tag [label]="statusLabel(form.controls.status.value)" [severity]="statusSeverity(form.controls.status.value)" />
                            </div>
                            <small class="block text-muted-color mt-1">Durum bu formdan değiştirilmez; iptal randevu ayrıntısından ya da listeden, tamamlama muayeneyle yapılır.</small>
                            @if (apiFieldErrors().status) {
                                <small class="block text-danger">{{ apiFieldErrors().status }}</small>
                            }
                        </div>
                        <div class="col-span-12">
                            <app-appointment-reason-vet-fields [clinicId]="activeClinicId" [reasonControl]="form.controls.reasonId" [vetControl]="form.controls.veterinarianUserId" [keepReasonId]="loadedReasonId()" (durationSuggested)="form.controls.durationMinutes.setValue($event)" />
                        </div>
                        <div class="col-span-12">
                            <app-appointment-resource-fields [clinicId]="activeClinicId" [roomControl]="form.controls.roomResourceId" [equipmentControl]="form.controls.equipmentResourceId" [keepIds]="loadedResourceIds()" />
                        </div>
                        <div class="col-span-12">
                            <label for="notes" class="block text-sm font-medium text-muted-color mb-2">Notlar</label>
                            <textarea id="notes" rows="3" class="w-full p-inputtext p-component" formControlName="notes"></textarea>
                            @if (apiFieldErrors().notes) {
                                <small class="text-danger">{{ apiFieldErrors().notes }}</small>
                            } @else if (form.controls.notes.invalid && form.controls.notes.touched) {
                                <small class="text-danger">Notlar en fazla {{ notesMaxLength }} karakter olabilir.</small>
                            }
                        </div>
                    </div>

                    @if (overridePrompt(); as overrideMessage) {
                        <app-appointment-override-prompt [message]="overrideMessage" [busy]="submitting()" (confirmed)="onSubmit($event)" (dismissed)="overridePrompt.set(null)" />
                    } @else if (submitError()) {
                        <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                    }

                    <div class="flex flex-wrap gap-2 mt-4">
                        <button pButton type="submit" [disabled]="submitting() || ro.mutationBlocked()" appReadOnlyReason><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ copy.buttonSave }}</button>
                        <button pButton type="button" severity="secondary" (click)="goDetail()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>{{ copy.buttonCancel }}</button>
                    </div>
                </form>
            </div>
        }
    `
})
export class AppointmentEditPageComponent implements OnInit, HasUnsavedChanges {
    readonly copy = PANEL_COPY;
    protected readonly dateInputMin = DATE_INPUT_MIN;
    protected readonly dateInputMax = DATE_INPUT_MAX;

    maxScheduledDate(): string {
        return appointmentLatestDateYmd();
    }

    private readonly fb = inject(FormBuilder);
    private readonly appointmentsService = inject(AppointmentsService);
    private readonly clientsService = inject(ClientsService);
    private readonly petsService = inject(PetsService);
    private readonly clinicsApi = inject(ClinicsService);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);
    /** Pencere kipi (takvim): kimlik rotadan değil buradan; kayıt `saved`, vazgeçme `closed` ile çağırana döner. */
    readonly embeddedId = input<string | null>(null);
    readonly saved = output<void>();
    readonly closed = output<void>();
    /** Yüklenen randevunun nedeni (pasif olsa da seçenekte kalır). */
    readonly loadedReasonId = signal<string | null>(null);
    /** Mevcut randevunun oda ve cihazı: pasifleşmiş olsa da seçenekte kalır (PUT tam yazımdır, silinmesin). */
    readonly loadedResourceIds = signal<(string | null)[]>([]);

    readonly loading = signal(true);
    readonly loadError = signal<string | null>(null);
    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    /** Aşılabilir kural hatası ve `Appointments.Override` izni: "Yine de kaydet" (bulgu 5/52). */
    readonly overridePrompt = signal<string | null>(null);
    private readonly canOverride = this.auth.hasOperationClaim(APPOINTMENTS_OVERRIDE_CLAIM);
    readonly selectionError = signal<string | null>(null);
    readonly apiFieldErrors = signal<AppointmentUpsertFieldErrors>({});
    readonly activeClinicLabel = signal<string>('Belirlenmedi');
    readonly clinicSlotIntervalMinutes = signal<number | null>(null);
    readonly timeOptions = signal<SelectOption[]>([]);
    readonly workingHoursLoadError = signal<string | null>(null);
    readonly returnUrl = signal<string | null>(null);
    readonly backLabel = signal('Randevu listesine dön');
    readonly backLink = computed(() => this.router.parseUrl(this.returnUrl() ?? '/panel/appointments'));

    private appointmentId = '';
    private workingHours: ClinicWorkingHourVm[] = [];
    /** Klinik çalışma saati kısıtı (randevu ayarı); kapalıysa günün her saati seçilebilir. */
    private enforceWorkingHours = true;
    private legacyInitialTime: string | null = null;

    readonly typeOptions = [...APPOINTMENT_TYPE_WRITE_OPTIONS];
    readonly notesMaxLength = APPOINTMENT_NOTES_MAX_LENGTH;

    /** Durum salt okunur rozet: `PUT` her durum değişimini reddeder (`Appointments.InvalidStatusTransition`); iptal/gelmedi kendi uçlarıyla, tamamlama muayeneyle. */
    readonly statusLabel = appointmentStatusLabel;
    readonly statusSeverity = appointmentStatusSeverity;

    /** Neden ve hekim seçenekleri aktif klinikten. */
    readonly activeClinicId = this.auth.getClinicId()?.trim() ?? '';

    readonly form = this.fb.group({
        clientId: this.fb.nonNullable.control('', Validators.required),
        petId: this.fb.nonNullable.control({ value: '', disabled: true }, Validators.required),
        scheduledDate: this.fb.nonNullable.control('', [Validators.required, dateYearRangeValidator()]),
        scheduledTime: this.fb.nonNullable.control('', Validators.required),
        durationMinutes: this.fb.nonNullable.control<number | string>(30, [Validators.required, Validators.min(5), Validators.max(240), Validators.pattern(/^[0-9]+$/)]),
        appointmentType: this.fb.control<number | null>(null, Validators.required),
        /** Yüklenen mevcut durum; `PUT` gövdesinde aynen geri gönderilir. */
        status: this.fb.control<number | null>(null, Validators.required),
        notes: this.fb.nonNullable.control('', Validators.maxLength(APPOINTMENT_NOTES_MAX_LENGTH)),
        reasonId: this.fb.control<string | null>(null),
        veterinarianUserId: this.fb.control<string | null>(null),
        roomResourceId: this.fb.control<string | null>(null),
        equipmentResourceId: this.fb.control<string | null>(null)
    });

    constructor() {
        const clearApiError = (f: AppointmentUpsertFormFieldKey): void => {
            const cur = this.apiFieldErrors();

            if (cur[f]) {
                const next = { ...cur };

                delete next[f];
                this.apiFieldErrors.set(next);
            }
        };

        this.form.controls.clientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => clearApiError('clientId'));
        this.form.controls.petId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => clearApiError('petId'));
        this.form.controls.scheduledDate.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => clearApiError('scheduledAtLocal'));
        this.form.controls.scheduledTime.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => clearApiError('scheduledAtLocal'));
        this.form.controls.durationMinutes.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => clearApiError('durationMinutes'));
        this.form.controls.appointmentType.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => clearApiError('appointmentType'));
        this.form.controls.notes.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => clearApiError('notes'));
    }

    ngOnInit(): void {
        this.readReturnContext();
        this.activeClinicLabel.set(this.auth.getClinicName() ?? this.auth.getClinicId() ?? 'Belirlenmedi');
        this.loadSlotIntervalHint();
        this.loadWorkingHours();
        const id = this.embeddedId()?.trim() || (this.route.snapshot.paramMap.get('id')?.trim() ?? '');

        if (!id) {
            this.loadError.set('Geçersiz randevu.');
            this.loading.set(false);

            return;
        }

        this.appointmentId = id;

        this.form.controls.clientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((clientId) => {
            this.form.controls.petId.setValue('');
            this.submitError.set(null);
            this.selectionError.set(null);

            if (clientId === null || clientId === undefined) {
                this.form.controls.clientId.setValue('', { emitEvent: false });
            }

            const cid = trimClientIdControlValue(this.form.controls.clientId.value);

            if (!cid) {
                this.form.controls.petId.disable({ emitEvent: false });

                return;
            }

            this.form.controls.petId.enable({ emitEvent: false });
        });
        this.form.controls.scheduledDate.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.rebuildTimeOptions());
        this.form.controls.durationMinutes.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.rebuildTimeOptions());

        this.reload();
    }

    hasUnsavedChanges(): boolean {
        return this.form.dirty;
    }

    reload(): void {
        this.loading.set(true);
        this.loadError.set(null);
        this.appointmentsService.getAppointmentForEditById(this.appointmentId).subscribe({
            next: (x) => {
                this.form.patchValue(
                    {
                        clientId: x.clientId,
                        petId: '',
                        scheduledDate: toIstanbulDateInputValue(x.scheduledAtUtc),
                        scheduledTime: toIstanbulTimeInputValue(x.scheduledAtUtc),
                        durationMinutes: x.durationMinutes,
                        appointmentType: x.appointmentType,
                        status: x.status,
                        notes: x.notes,
                        reasonId: x.reasonId,
                        veterinarianUserId: x.veterinarianUserId,
                        roomResourceId: x.roomResourceId,
                        equipmentResourceId: x.equipmentResourceId
                    },
                    { emitEvent: false }
                );
                this.loadedReasonId.set(x.reasonId);
                this.loadedResourceIds.set([x.roomResourceId, x.equipmentResourceId]);

                if (x.clientId) {
                    this.form.controls.petId.enable({ emitEvent: false });
                    this.form.controls.petId.setValue(x.petId);
                } else {
                    this.form.controls.petId.disable({ emitEvent: false });
                }

                this.legacyInitialTime = this.form.controls.scheduledTime.value.trim() || null;
                this.rebuildTimeOptions();
                this.loading.set(false);
            },
            error: (e: unknown) => {
                this.loadError.set(panelHttpFailureMessage(e, 'Randevu bilgileri yüklenemedi.'));
                this.loading.set(false);
            }
        });
    }

    /** `overrideReason`: aşılabilir kural hatasından sonra "Yine de kaydet" gerekçesi (bulgu 5/52). */
    onSubmit(overrideReason?: string): void {
        this.overridePrompt.set(null);
        this.submitError.set(null);
        this.apiFieldErrors.set({});

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const v = this.form.getRawValue();
        const scheduledAtUtc = fromIstanbulDateAndTimeToUtcIso(v.scheduledDate, v.scheduledTime);

        if (!scheduledAtUtc) {
            this.submitError.set('Geçerli bir tarih ve saat seçin.');

            return;
        }

        const clinicId = this.auth.getClinicId()?.trim() ?? '';

        if (!clinicId) {
            this.submitError.set('Aktif klinik bulunamadı. Lütfen yeniden giriş yapın.');

            return;
        }

        const appointmentType = v.appointmentType;

        if (appointmentType === null || appointmentType === undefined) {
            this.form.markAllAsTouched();
            this.submitError.set('Randevu türü seçin.');

            return;
        }

        const statusNum = v.status;

        if (statusNum === null || statusNum === undefined || ![0, 1, 2, 3].includes(statusNum)) {
            this.submitError.set('Randevu durumu okunamadı; sayfayı yenileyin.');

            return;
        }

        const durationMinutes = Math.trunc(Number(v.durationMinutes));

        if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 240) {
            this.form.markAllAsTouched();
            this.submitError.set('Randevu süresi 5 ile 240 dakika arasında olmalıdır.');

            return;
        }

        const payload = mapAppointmentUpsertFormToUpdateRequest(this.appointmentId, {
            clinicId,
            petId: v.petId,
            scheduledAtUtc,
            durationMinutes,
            appointmentType,
            status: statusNum,
            notes: v.notes,
            reasonId: v.reasonId,
            veterinarianUserId: v.veterinarianUserId,
            roomResourceId: v.roomResourceId,
            equipmentResourceId: v.equipmentResourceId,
            overrideReason
        });

        this.submitting.set(true);
        this.appointmentsService.updateAppointment(this.appointmentId, payload).subscribe({
            next: () => {
                this.submitting.set(false);
                this.form.markAsPristine();

                if (this.embeddedId()) {
                    this.saved.emit();

                    return;
                }

                void this.router.navigate(['/panel/appointments', this.appointmentId], {
                    queryParams: {
                        saved: '1',
                        ...(this.returnContextQueryParams() ?? {})
                    }
                });
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    const clinicMsg = messageFromClinicResolutionHttpError(e);

                    if (clinicMsg) {
                        this.submitError.set(clinicMsg);

                        return;
                    }

                    const parsed = parseAppointmentUpsertHttpError(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);

                    if (this.canOverride && isOverridableAppointmentError(e)) {
                        this.overridePrompt.set(parsed.summaryMessage ?? 'Randevu planlama kuralına takıldı.');

                        return;
                    }

                    this.submitError.set(parsed.summaryMessage);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt sırasında hata oluştu.');
            }
        });
    }

    goDetail(): void {
        if (this.embeddedId()) {
            this.closed.emit();

            return;
        }

        const safeUrl = this.returnUrl();

        if (safeUrl) {
            void this.router.navigateByUrl(safeUrl);

            return;
        }

        void this.router.navigate(['/panel/appointments', this.appointmentId], {
            queryParams: this.returnContextQueryParams() ?? undefined
        });
    }

    private mapLoadError(e: unknown, fallback: string): string {
        if (e instanceof HttpErrorResponse) {
            return messageFromHttpError(e, fallback);
        }

        return e instanceof Error ? e.message : fallback;
    }

    private loadSlotIntervalHint(): void {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId) {
            this.clinicSlotIntervalMinutes.set(null);
            this.rebuildTimeOptions();

            return;
        }

        this.clinicsApi.getAppointmentSettings(clinicId).subscribe({
            next: (settings) => {
                this.clinicSlotIntervalMinutes.set(settings.slotIntervalMinutes);
                this.enforceWorkingHours = settings.enforceWorkingHours;
                this.rebuildTimeOptions();
            },
            error: () => {
                this.clinicSlotIntervalMinutes.set(null);
                this.rebuildTimeOptions();
            }
        });
    }

    private loadWorkingHours(): void {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId) {
            this.workingHours = [];
            this.workingHoursLoadError.set('Çalışma saatleri alınamadı.');
            this.rebuildTimeOptions();

            return;
        }

        this.workingHoursLoadError.set(null);
        this.clinicsApi.getWorkingHours(clinicId).subscribe({
            next: (items) => {
                this.workingHours = items;
                this.workingHoursLoadError.set(null);
                this.rebuildTimeOptions();
            },
            error: () => {
                this.workingHours = [];
                this.workingHoursLoadError.set('Çalışma saatleri alınamadı.');
                this.rebuildTimeOptions();
            }
        });
    }

    private rebuildTimeOptions(): void {
        const date = this.form.controls.scheduledDate.value.trim();
        const duration = Math.trunc(Number(this.form.controls.durationMinutes.value));
        const interval = this.clinicSlotIntervalMinutes() ?? 15;
        const legacy = this.legacyInitialTime?.trim() || null;

        if (!date || !Number.isFinite(duration) || duration < 5 || duration > 240 || interval <= 0) {
            this.timeOptions.set(legacy ? [{ value: legacy, label: `Mevcut saat: ${legacy}` }] : []);

            if (!legacy) {
                this.form.controls.scheduledTime.setValue('', { emitEvent: false });
            }

            return;
        }

        if (this.workingHours.length === 0) {
            this.timeOptions.set(legacy ? [{ value: legacy, label: `Mevcut saat: ${legacy}` }] : []);

            return;
        }

        const day = this.resolveWorkingDay(date);

        if (!day || day.isClosed) {
            this.timeOptions.set(legacy ? [{ value: legacy, label: `Mevcut saat: ${legacy}` }] : []);

            if (!legacy) {
                this.form.controls.scheduledTime.setValue('', { emitEvent: false });
            }

            return;
        }

        // Yetkili kullanıcıda liste tüm gündür; tanımlı günün dışındaki saatler etiketlenir (bulgu 5/52).
        const options = markOutOfHoursOptions(this.buildTimeOptions(day, duration, interval), this.resolveWorkingDay(date, false), duration, this.enforceWorkingHours);
        let selected = this.form.controls.scheduledTime.value.trim();

        if (!selected && legacy) {
            selected = legacy;
            this.form.controls.scheduledTime.setValue(legacy, { emitEvent: false });
        }

        if (selected && !options.some((o) => o.value === selected)) {
            options.unshift({ value: selected, label: `Mevcut saat: ${selected}` });
        }

        this.timeOptions.set(options);

        if (selected && !options.some((o) => o.value === selected)) {
            this.form.controls.scheduledTime.setValue('', { emitEvent: false });
            this.legacyInitialTime = null;
        }
    }

    /** `forUser`: yetkili kullanıcıda kısıtsız gün (seçim listesi); `false`: kliniğin tanımlı günü. */
    private resolveWorkingDay(dateYmd: string, forUser = true): ClinicWorkingHourVm | null {
        const date = new Date(`${dateYmd}T00:00:00`);

        if (Number.isNaN(date.getTime())) {
            return null;
        }

        const dow = date.getDay();

        return bookingDayForUser(this.workingHours, this.enforceWorkingHours, forUser && this.canOverride, dow);
    }

    private buildTimeOptions(day: ClinicWorkingHourVm, durationMinutes: number, intervalMinutes: number): SelectOption[] {
        const open = this.timeToMinutes(day.opensAt);
        const close = this.timeToMinutes(day.closesAt);

        if (open === null || close === null || open >= close) {
            return [];
        }

        const breakStart = this.timeToMinutes(day.breakStartsAt);
        const breakEnd = this.timeToMinutes(day.breakEndsAt);
        const opts: SelectOption[] = [];

        for (let start = open; start < close; start += intervalMinutes) {
            const end = start + durationMinutes;

            if (end > close) {
                continue;
            }

            if (breakStart !== null && breakEnd !== null && start < breakEnd && end > breakStart) {
                continue;
            }

            const hh = String(Math.floor(start / 60)).padStart(2, '0');
            const mm = String(start % 60).padStart(2, '0');
            const hm = `${hh}:${mm}`;

            opts.push({ value: hm, label: hm });
        }

        return opts;
    }

    private timeToMinutes(value: string | null): number | null {
        if (!value?.trim()) {
            return null;
        }

        const m = value.trim().match(/^(\d{1,2}):(\d{2})/);

        if (!m) {
            return null;
        }

        const h = Number(m[1]);
        const mm = Number(m[2]);

        if (!Number.isFinite(h) || !Number.isFinite(mm) || h < 0 || h > 23 || mm < 0 || mm > 59) {
            return null;
        }

        return h * 60 + mm;
    }

    private returnContextQueryParams(): Record<string, string> | null {
        const url = this.returnUrl();

        if (!url) {
            return null;
        }

        return { returnUrl: url, returnLabel: this.backLabel() };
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
