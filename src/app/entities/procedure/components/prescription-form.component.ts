import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { PetSearchComponent } from '@/app/entities/pet/components/pet-search.component';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, forwardRef, DestroyRef, inject, OnInit, signal, input, output, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { convertToParamMap, type ParamMap } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { PRODUCTS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import type { ProductDetailVm } from '@/app/entities/inventory/models/product-vm.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import { followUpBeforePrescribedMessage, mapPrescriptionUpsertFormToCreateRequest } from '@/app/entities/prescription/data/prescription.mapper';
import { PrescriptionItemsEditorComponent } from '@/app/entities/prescription/components/prescription-items-editor.component';
import { PrescriptionsService } from '@/app/entities/prescription/services/prescriptions.service';
import { createPrescriptionItemGroup, createPrescriptionItemsArray, prescriptionItemsFormToInputs } from '@/app/entities/prescription/utils/prescription-items-form.utils';
import { prescriptionCopyDraft, type PrescriptionCopyDraft } from '@/app/entities/prescription/utils/prescription-copy.utils';
import { copyTargetExaminationId, recordCopySourceId } from '@/app/shared/panel/record-copy.utils';
import { type PrescriptionUpsertFieldErrors, parsePrescriptionUpsertHttpError } from '@/app/entities/prescription/utils/prescription-upsert-validation-parse.utils';
import type { ExaminationDetailVm, ExaminationListItemVm } from '@/app/entities/examination/models/examination-vm.model';
import { examinationListItemFromDetail, filterTreatmentsByExamination, prescriptionExaminationSelectOption, prescriptionTreatmentSelectOption, treatmentListItemFromDetail } from '@/app/entities/prescription/utils/prescription-relation-select.utils';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import type { TreatmentDetailVm, TreatmentListItemVm } from '@/app/entities/treatment/models/treatment-vm.model';
import { TreatmentsService } from '@/app/entities/treatment/services/treatments.service';
import { trimClientIdControlValue, type SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import {
    parseExaminationCreateRouteContext,
    parseTreatmentPrescriptionRouteContext,
    prefillPetFromRoute,
    type TreatmentPrescriptionRouteContext
} from '@/app/shared/panel/examination-create-route-context.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { PetAlertBannerComponent } from '@/app/entities/pet/components/pet-alert-banner.component';
import { dateOnlyInputToIstanbulStartUtcIso, fromIstanbulDateTimeLocalInputToUtcIso, toIstanbulDateTimeLocalInputValue } from '@/app/shared/utils/date.utils';
import { DATE_INPUT_MIN, dateTimeYearRangeValidator, dateYearRangeValidator, effectiveDateTimeLocalInputMin } from '@/app/shared/utils/date-input-validation.utils';
import { PRESCRIPTION_DATE_TOO_FAR_PAST_MESSAGE, prescriptionDateNotTooFarPastValidator, prescriptionDateTimeLocalMinAllowed } from '@/app/entities/prescription/utils/prescription-date-validation.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { REASON_MAX, REASON_MIN, reasonLength } from '@/app/shared/forms/reason-length.validator';
import { HAS_UNSAVED_CHANGES, type HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

@Component({
    selector: 'app-prescription-form',
    standalone: true,
    providers: [{ provide: HAS_UNSAVED_CHANGES, useExisting: forwardRef(() => PrescriptionFormComponent) }],
    imports: [CommonModule, ReactiveFormsModule, ButtonModule, InputTextModule, SelectModule, PetAlertBannerComponent, ClientSearchComponent, PetSearchComponent, DateInputComponent, PrescriptionItemsEditorComponent, FormSubmitDirective, FormErrorSummaryComponent, ReadOnlyReasonDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-pet-alert-banner [petId]="form.controls.petId.value" />

        <div [class.card]="!embedded()">
            @if (ro.mutationBlocked()) {
                <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-4" role="status">İşletme salt okunur moddadır; kayıt oluşturulamaz.</p>
            }
            @if (selectionError()) {
                <p class="text-danger mt-0 mb-4" role="alert">{{ selectionError() }}</p>
            }
            <p class="text-sm text-muted-color mt-0 mb-4">Aktif klinik: {{ activeClinicLabel() }}</p>
            @if (copySourceTitle(); as source) {
                <p class="text-sm text-muted-color mt-0 mb-4" role="status" data-testid="prescription-copy-notice">"{{ source }}" reçetesinden kopyalandı; kopya yalnız aynı hasta için yazılır. Tarih, parti/seri no, HBS bilgisi ve muayene bağı kopyalanmaz. Gözden geçirip kaydedin.</p>
            }
            @if (copyControlledNames().length > 0) {
                <p class="rounded-border border border-amber-400 text-sm p-3 mt-0 mb-4" role="alert" data-testid="prescription-copy-controlled">
                    <strong>Kontrollü ilaç içeriyor:</strong> {{ copyControlledNames().join(', ') }}. Doz, miktar ve endikasyonu bu muayene için yeniden değerlendirin; kontrollü ilaç kaydı ve bildirim yükümlülükleri kopyada da geçerlidir.
                </p>
            }
            @if (contextFromTreatment()) {
                <p class="text-sm text-muted-color mt-0 mb-4">Bu tedavi kaydından bağlam taşındı; müşteri, hasta, bağlı muayene ve bağlı tedavi alanları kilitlidir.</p>
            } @else if (contextFromExamination()) {
                <p class="text-sm text-muted-color mt-0 mb-4">Bu muayene kaydından bağlam taşındı; müşteri, hasta ve bağlı muayene alanları kilitlidir.</p>
            }
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 md:col-span-6">
                        <label for="clientId" class="block text-sm font-medium text-muted-color mb-2">Müşteri *</label>
                        <app-client-search inputId="clientId" formControlName="clientId" />
                        @if (form.controls.clientId.invalid && form.controls.clientId.touched) {
                            <small class="text-danger">Müşteri seçimi zorunludur.</small>
                        } @else if (apiFieldErrors().clientId) {
                            <small class="text-danger">{{ apiFieldErrors().clientId }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="petId" class="block text-sm font-medium text-muted-color mb-2">Hasta *</label>
                        <app-pet-search inputId="petId" formControlName="petId" [clientId]="form.controls.clientId.value" />
                        @if (form.controls.petId.invalid && form.controls.petId.touched) {
                            <small class="text-danger">Hasta seçimi zorunludur.</small>
                        } @else if (apiFieldErrors().petId) {
                            <small class="text-danger">{{ apiFieldErrors().petId }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="prescribedAtLocal" class="block text-sm font-medium text-muted-color mb-2">Reçete tarihi / saati *</label>
                        <app-date-input inputId="prescribedAtLocal" type="datetime-local" formControlName="prescribedAtLocal" [min]="prescriptionDateMinAllowed()" limit="past" />
                        @if (form.controls.prescribedAtLocal.hasError('dateYearInvalid') && form.controls.prescribedAtLocal.touched) {
                            <small class="text-danger block">Yıl 4 haneli olmalıdır.</small>
                        } @else if (form.controls.prescribedAtLocal.hasError('prescriptionDateTooFarPast') && form.controls.prescribedAtLocal.touched) {
                            <small class="text-danger block">{{ prescriptionDateTooFarPastMessage }}</small>
                        } @else if (apiFieldErrors().prescribedAtLocal) {
                            <small class="text-danger block">{{ apiFieldErrors().prescribedAtLocal }}</small>
                        } @else if (form.controls.prescribedAtLocal.hasError('required') && form.controls.prescribedAtLocal.touched) {
                            <small class="text-danger block">Reçete tarihi / saati zorunludur.</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="followUpDate" class="block text-sm font-medium text-muted-color mb-2">Takip tarihi</label>
                        <app-date-input inputId="followUpDate" type="date" formControlName="followUpDate" [min]="dateInputMin" limit="planned" />
                        @if (form.controls.followUpDate.hasError('dateYearInvalid') && form.controls.followUpDate.touched) {
                            <small class="text-danger block">Yıl 4 haneli olmalıdır.</small>
                        } @else if (apiFieldErrors().followUpDate) {
                            <small class="text-danger">{{ apiFieldErrors().followUpDate }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="examinationId" class="block text-sm font-medium text-muted-color mb-2">Bağlı muayene</label>
                        <p-select
                            inputId="examinationId"
                            formControlName="examinationId"
                            [options]="examinationOptions()"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Muayene seçin"
                            [filter]="true"
                            filterPlaceholder="Ara…"
                            filterBy="label"
                            [showClear]="true"
                            class="w-full"
                            [loading]="loadingExaminations()"
                        />
                        @if (apiFieldErrors().examinationId) {
                            <small class="text-danger">{{ apiFieldErrors().examinationId }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="treatmentId" class="block text-sm font-medium text-muted-color mb-2">Bağlı tedavi</label>
                        <p-select
                            inputId="treatmentId"
                            formControlName="treatmentId"
                            [options]="treatmentOptions()"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Tedavi seçin"
                            [filter]="true"
                            filterPlaceholder="Ara…"
                            filterBy="label"
                            [showClear]="true"
                            class="w-full"
                            [loading]="loadingTreatments()"
                        />
                        @if (apiFieldErrors().treatmentId) {
                            <small class="text-danger">{{ apiFieldErrors().treatmentId }}</small>
                        }
                    </div>
                    <div class="col-span-12">
                        <label for="title" class="block text-sm font-medium text-muted-color mb-2">Başlık *</label>
                        <input id="title" type="text" class="w-full p-inputtext p-component" formControlName="title" />
                        @if (form.controls.title.invalid && form.controls.title.touched) {
                            <small class="text-danger">Başlık zorunludur.</small>
                        } @else if (apiFieldErrors().title) {
                            <small class="text-danger">{{ apiFieldErrors().title }}</small>
                        }
                    </div>
                    <div class="col-span-12">
                        <label for="content" class="block text-sm font-medium text-muted-color mb-2">İçerik *</label>
                        <textarea id="content" rows="4" class="w-full p-inputtext p-component" formControlName="content"></textarea>
                        @if (form.controls.content.invalid && form.controls.content.touched) {
                            <small class="text-danger">İçerik zorunludur.</small>
                        } @else if (apiFieldErrors().content) {
                            <small class="text-danger">{{ apiFieldErrors().content }}</small>
                        }
                    </div>
                    <div class="col-span-12">
                        <app-prescription-items-editor [items]="form.controls.items" [petId]="form.controls.petId.value" />
                    </div>
                    <div class="col-span-12">
                        <label for="notes" class="block text-sm font-medium text-muted-color mb-2">Notlar</label>
                        <textarea id="notes" rows="3" class="w-full p-inputtext p-component" formControlName="notes"></textarea>
                        <small class="text-muted-color block mt-1" data-testid="notes-print-hint">Bu not reçete çıktısında hasta sahibine görünür.</small>
                        @if (apiFieldErrors().notes) {
                            <small class="text-danger">{{ apiFieldErrors().notes }}</small>
                        }
                    </div>
                    @if (isLateEntry()) {
                        <div class="col-span-12" data-testid="prescription-late-entry">
                            <label for="lateEntryReason" class="block text-sm font-medium text-muted-color mb-2">Sonradan ekleme gerekçesi *</label>
                            <textarea id="lateEntryReason" rows="2" class="w-full p-inputtext p-component" formControlName="lateEntryReason"></textarea>
                            @if (lateEntryReasonInvalid()) {
                                <small class="text-danger">Gerekçe {{ reasonMin }}–{{ reasonMax }} karakter olmalıdır.</small>
                            } @else {
                                <small class="text-muted-color">Bağlı muayene kesinleşmiş; reçete "kesinleştirmeden sonra eklendi" olarak kaydedilir, muayene metni değişmez.</small>
                            }
                        </div>
                    }
                </div>

                @if (submitError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                }

                <div class="flex flex-wrap gap-2 mt-4">
                    <button pButton type="submit" [disabled]="submitting() || applyingRouteContext() || ro.mutationBlocked()" appReadOnlyReason><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ copy.buttonSave }}</button>
                    <button pButton type="button" severity="secondary" (click)="cancel()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>{{ copy.buttonCancel }}</button>
                </div>
            </form>
        </div>
    `
})
export class PrescriptionFormComponent implements OnInit, HasUnsavedChanges {
    /** Bağlam (müşteri, hayvan, muayene...) query biçiminde; sayfada adres çubuğundan, yan panelde muayeneden gelir. */
    readonly contextParams = input<ParamMap>(convertToParamMap({}));
    /** Yan panelde kart çerçevesi çizilmez. */
    readonly embedded = input(false);
    readonly saved = output<string>();
    readonly cancelled = output<void>();

    readonly copy = PANEL_COPY;
    protected readonly dateInputMin = DATE_INPUT_MIN;
    protected readonly prescriptionDateTooFarPastMessage = PRESCRIPTION_DATE_TOO_FAR_PAST_MESSAGE;

    private readonly fb = inject(FormBuilder);
    private readonly prescriptionsService = inject(PrescriptionsService);
    private readonly clientsService = inject(ClientsService);
    private readonly petsService = inject(PetsService);
    private readonly examinationsService = inject(ExaminationsService);
    private readonly treatmentsService = inject(TreatmentsService);
    private readonly productService = inject(ProductService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly contextFromExamination = signal(false);
    readonly contextFromTreatment = signal(false);
    /** Kopya (RECORD-004): müşteri ve hasta kaynaktan gelir ve kilitlidir; muayene ve tedavi serbestçe seçilir. */
    readonly contextFromCopy = signal(false);
    readonly copySourceTitle = signal<string | null>(null);
    readonly copyControlledNames = signal<string[]>([]);
    readonly applyingRouteContext = signal(false);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly selectionError = signal<string | null>(null);

    readonly loadingExaminations = signal(false);
    readonly loadingTreatments = signal(false);
    readonly examinationOptions = signal<SelectOption[]>([]);
    readonly treatmentOptions = signal<SelectOption[]>([]);
    readonly apiFieldErrors = signal<PrescriptionUpsertFieldErrors>({});

    /** Seçilebilir muayenelerden kesinleşmiş olanlar: seçilirse reçete gerekçeli "sonradan ekleme" olur (RECORD-008). */
    private readonly finalizedExaminationIds = signal<ReadonlySet<string>>(new Set());
    private allTreatmentsForPet: TreatmentListItemVm[] = [];
    private relationLoadSeq = 0;
    protected readonly reasonMin = REASON_MIN;
    protected readonly reasonMax = REASON_MAX;

    readonly form = this.fb.nonNullable.group({
        clientId: ['', Validators.required],
        petId: [{ value: '', disabled: true }, Validators.required],
        prescribedAtLocal: [toIstanbulDateTimeLocalInputValue(new Date().toISOString()), [Validators.required, dateTimeYearRangeValidator(), prescriptionDateNotTooFarPastValidator()]],
        followUpDate: ['', dateYearRangeValidator()],
        examinationId: [''],
        treatmentId: [''],
        title: ['', Validators.required],
        content: ['', Validators.required],
        notes: [''],
        lateEntryReason: [''],
        items: createPrescriptionItemsArray()
    });

    /** Bağlı muayene kesinleşmiş mi (kilitli muayene alanı da değer taşır). */
    isLateEntry(): boolean {
        const examinationId = this.form.controls.examinationId.value.trim();

        return !!examinationId && this.finalizedExaminationIds().has(examinationId);
    }

    readonly activeClinicLabel = signal<string>('Belirlenmedi');

    ngOnInit(): void {
        this.activeClinicLabel.set(this.auth.getClinicName() ?? this.auth.getClinicId() ?? 'Belirlenmedi');
        this.form.controls.examinationId.disable({ emitEvent: false });
        this.form.controls.treatmentId.disable({ emitEvent: false });

        this.form.controls.clientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((clientId) => {
            if (this.prescriptionContextLocked()) {
                return;
            }

            this.form.controls.petId.setValue('');
            this.submitError.set(null);
            this.selectionError.set(null);

            if (clientId === null || clientId === undefined) {
                this.form.controls.clientId.setValue('', { emitEvent: false });
            }

            const id = trimClientIdControlValue(this.form.controls.clientId.value);

            if (!id) {
                this.form.controls.petId.disable({ emitEvent: false });
                this.syncPrescriptionRelationSelects();

                return;
            }

            this.form.controls.petId.enable({ emitEvent: false });
        });

        this.form.controls.petId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            if (this.prescriptionContextLocked()) {
                return;
            }

            const pid = trimClientIdControlValue(this.form.controls.petId.value);

            this.form.patchValue({ examinationId: '', treatmentId: '' }, { emitEvent: false });

            if (!pid) {
                this.relationLoadSeq += 1;
                this.examinationOptions.set([]);
                this.treatmentOptions.set([]);
                this.allTreatmentsForPet = [];
                this.loadingExaminations.set(false);
                this.loadingTreatments.set(false);
                this.syncPrescriptionRelationSelects();

                return;
            }

            this.loadRelationsForPet(pid);
        });

        this.form.controls.examinationId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            this.applyTreatmentFilter();
        });

        this.form.controls.treatmentId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((tid) => {
            if (this.prescriptionContextLocked()) {
                return;
            }

            const id = String(tid ?? '').trim();

            if (!id) {
                return;
            }

            const t = this.allTreatmentsForPet.find((x) => x.id === id);
            const ex = t?.examinationId?.trim();

            if (ex && this.form.controls.examinationId.value?.trim() !== ex) {
                this.form.controls.examinationId.setValue(ex, { emitEvent: true });
            }
        });
        this.tryApplyRouteContexts();
    }

    private syncPrescriptionRelationSelects(): void {
        if (this.contextFromTreatment()) {
            this.form.controls.examinationId.disable({ emitEvent: false });
            this.form.controls.treatmentId.disable({ emitEvent: false });

            return;
        }

        if (this.contextFromExamination()) {
            this.form.controls.examinationId.disable({ emitEvent: false });
            this.form.controls.treatmentId.enable({ emitEvent: false });

            return;
        }

        const hasPet = (!this.form.controls.petId.disabled || this.contextFromCopy()) && !!trimClientIdControlValue(this.form.controls.petId.value);

        if (!hasPet) {
            this.form.controls.examinationId.disable({ emitEvent: false });
            this.form.controls.treatmentId.disable({ emitEvent: false });
        } else {
            this.form.controls.examinationId.enable({ emitEvent: false });
            this.form.controls.treatmentId.enable({ emitEvent: false });
        }
    }

    prescriptionDateMinAllowed(): string {
        return effectiveDateTimeLocalInputMin(prescriptionDateTimeLocalMinAllowed());
    }

    /** Kullanıcının dokunduğu alan varsa kapanış onay ister (yan panel kuralı); bağlamdan gelen ön doldurma değişiklik sayılmaz. */
    hasUnsavedChanges(): boolean {
        return this.form.dirty;
    }

    cancel(): void {
        this.cancelled.emit();
    }

    /** Muayene veya tedavi detayından gelen kilitli bağlam. */
    lateEntryReasonInvalid(): boolean {
        const c = this.form.controls.lateEntryReason;

        return c.touched && reasonLength(c) !== null;
    }

    prescriptionContextLocked(): boolean {
        return this.contextFromExamination() || this.contextFromTreatment();
    }

    onSubmit(): void {
        this.submitError.set(null);
        this.apiFieldErrors.set({});

        if (this.form.invalid || (this.isLateEntry() && reasonLength(this.form.controls.lateEntryReason) !== null)) {
            this.form.markAllAsTouched();

            return;
        }

        const v = this.form.getRawValue();
        const prescribedAtUtc = fromIstanbulDateTimeLocalInputToUtcIso(v.prescribedAtLocal);

        if (!prescribedAtUtc) {
            this.submitError.set('Geçerli bir reçete tarihi ve saati seçin.');

            return;
        }

        const followUpDateUtc = v.followUpDate?.trim() ? dateOnlyInputToIstanbulStartUtcIso(v.followUpDate.trim()) : null;

        if (v.followUpDate?.trim() && !followUpDateUtc) {
            this.submitError.set('Takip tarihi geçersiz.');

            return;
        }

        const orderMsg = followUpBeforePrescribedMessage(prescribedAtUtc, followUpDateUtc);

        if (orderMsg) {
            this.submitError.set(orderMsg);

            return;
        }

        const clinicId = this.auth.getClinicId()?.trim() ?? '';

        if (!clinicId) {
            this.submitError.set('Aktif klinik bulunamadı. Lütfen yeniden giriş yapın.');

            return;
        }

        const payload = mapPrescriptionUpsertFormToCreateRequest({
            clinicId,
            petId: v.petId,
            examinationId: v.examinationId,
            treatmentId: v.treatmentId,
            prescribedAtUtc,
            title: v.title,
            content: v.content,
            notes: v.notes,
            items: prescriptionItemsFormToInputs(this.form.controls.items),
            followUpDateUtc,
            lateEntryReason: this.isLateEntry() ? v.lateEntryReason : null
        });

        this.submitting.set(true);
        this.prescriptionsService.createPrescription(payload).subscribe({
            next: ({ id }) => {
                this.submitting.set(false);
                this.form.markAsPristine();
                this.saved.emit(id);
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    const parsed = parsePrescriptionUpsertHttpError(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.submitError.set(Object.keys(parsed.fieldErrors).length > 0 ? null : parsed.summaryMessage);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt oluşturulamadı.');
            }
        });
    }

    private loadRelationsForPet(petId: string, lockExamination?: ExaminationDetailVm): void {
        const seq = ++this.relationLoadSeq;
        const pid = petId.trim();

        this.loadingExaminations.set(true);
        this.loadingTreatments.set(true);
        this.selectionError.set(null);
        forkJoin({
            ex: this.examinationsService.getExaminations({ page: 1, pageSize: 200, petId: pid }),
            tr: this.treatmentsService.getTreatments({ page: 1, pageSize: 200, petId: pid })
        }).subscribe({
            next: ({ ex, tr }) => {
                if (seq !== this.relationLoadSeq) {
                    if (lockExamination) {
                        this.applyingRouteContext.set(false);
                    }

                    return;
                }

                if (trimClientIdControlValue(this.form.controls.petId.value) !== pid) {
                    if (lockExamination) {
                        this.applyingRouteContext.set(false);
                    }

                    return;
                }

                let examItems = [...ex.items];
                const finalized = new Set(examItems.filter((e) => e.status === 'Finalized').map((e) => e.id));

                if (lockExamination?.status === 'Finalized') {
                    finalized.add(lockExamination.id.trim());
                }

                this.finalizedExaminationIds.set(finalized);

                if (lockExamination) {
                    const lid = lockExamination.id.trim();

                    if (!examItems.some((item) => item.id === lid)) {
                        examItems = [examinationListItemFromDetail(lockExamination), ...examItems];
                    }

                    this.examinationOptions.set(examItems.map(prescriptionExaminationSelectOption));
                    this.allTreatmentsForPet = tr.items;
                    this.form.patchValue({ examinationId: lid }, { emitEvent: false });
                    this.applyTreatmentFilter();
                    this.form.controls.examinationId.disable({ emitEvent: false });
                    this.syncPrescriptionRelationSelects();
                    this.applyingRouteContext.set(false);
                } else {
                    this.examinationOptions.set(examItems.map(prescriptionExaminationSelectOption));
                    this.allTreatmentsForPet = tr.items;
                    this.applyTreatmentFilter();
                    this.syncPrescriptionRelationSelects();
                    this.preselectOpenExaminationForCopy(examItems);
                }

                this.loadingExaminations.set(false);
                this.loadingTreatments.set(false);
            },
            error: (e: unknown) => {
                if (seq !== this.relationLoadSeq) {
                    return;
                }

                this.selectionError.set(this.mapLoadError(e, 'Muayene veya tedavi listesi yüklenemedi.'));
                this.examinationOptions.set([]);
                this.treatmentOptions.set([]);
                this.allTreatmentsForPet = [];
                this.loadingExaminations.set(false);
                this.loadingTreatments.set(false);
                this.syncPrescriptionRelationSelects();

                if (lockExamination) {
                    this.applyingRouteContext.set(false);
                }
            }
        });
    }

    private tryApplyRouteContexts(): void {
        const copySourceId = recordCopySourceId(this.contextParams());

        if (copySourceId) {
            this.tryApplyCopyContext(copySourceId);

            return;
        }

        const tCtx = parseTreatmentPrescriptionRouteContext(this.contextParams());

        if (tCtx) {
            this.tryApplyTreatmentRouteContext(tCtx);

            return;
        }

        this.tryApplyExaminationRouteContext();
        // Hasta bağlamı (`clientId` + `petId`, başka bağlam yokken; ör. hasta kartından): lab ve görüntüleme formlarıyla aynı.
        prefillPetFromRoute(this.contextParams(), this.form.controls.clientId, this.form.controls.petId);
    }

    /** Kopya kaynağı oluşturma formunu doldurur (RECORD-004); kayıt hekim kaydedince normal oluşturma ucundan yapılır. */
    private tryApplyCopyContext(sourceId: string): void {
        this.applyingRouteContext.set(true);
        this.selectionError.set(null);
        this.prescriptionsService.getPrescriptionForEditById(sourceId).subscribe({
            next: (source) => {
                const draft = prescriptionCopyDraft(source);

                if (!draft) {
                    this.selectionError.set('Kopyalanacak reçetede hasta bilgisi yok; serbest oluşturma ile devam edebilirsiniz.');
                    this.applyingRouteContext.set(false);

                    return;
                }

                this.applyCopyDraft(draft);
                this.applyingRouteContext.set(false);
            },
            error: () => {
                this.selectionError.set('Kopyalanacak reçete yüklenemedi; serbest oluşturma ile devam edebilirsiniz.');
                this.applyingRouteContext.set(false);
            }
        });
    }

    private applyCopyDraft(draft: PrescriptionCopyDraft): void {
        this.form.patchValue({ clientId: draft.clientId, petId: draft.petId, title: draft.title, content: draft.content }, { emitEvent: false });
        this.form.controls.clientId.disable({ emitEvent: false });
        this.form.controls.petId.disable({ emitEvent: false });
        this.form.controls.items.clear({ emitEvent: false });
        draft.items.forEach((item) => this.form.controls.items.push(createPrescriptionItemGroup(item), { emitEvent: false }));
        this.contextFromCopy.set(true);
        this.copySourceTitle.set(draft.sourceTitle);
        this.loadRelationsForPet(draft.petId);
        this.loadCopyControlledNames(draft);
    }

    /** Hedef aynı hastanın açık muayenesidir (copyTargetExaminationId); bağ kaynaktan taşınmaz. */
    private preselectOpenExaminationForCopy(examItems: ExaminationListItemVm[]): void {
        if (!this.contextFromCopy() || this.form.controls.examinationId.value.trim()) {
            return;
        }

        const targetId = copyTargetExaminationId(examItems);

        if (targetId) {
            this.form.controls.examinationId.setValue(targetId);
        }
    }

    /** Kontrollü ürün uyarısı ürün kartından okunur; ürün okuma izni yoksa ya da kart okunamazsa uyarı çıkmaz. */
    private loadCopyControlledNames(draft: PrescriptionCopyDraft): void {
        const productIds = [...new Set(draft.items.map((i) => i.productId?.trim() ?? '').filter(Boolean))];

        if (productIds.length === 0 || !this.auth.hasOperationClaim(PRODUCTS_READ_CLAIM)) {
            return;
        }

        forkJoin(productIds.map((id) => this.productService.getById(id).pipe(catchError(() => of(null))))).subscribe((products) => {
            this.copyControlledNames.set(products.filter((p): p is ProductDetailVm => !!p && p.controlledClass !== 'None').map((p) => p.name));
        });
    }

    private tryApplyTreatmentRouteContext(ctx: TreatmentPrescriptionRouteContext): void {
        this.applyingRouteContext.set(true);
        this.selectionError.set(null);
        this.treatmentsService.getTreatmentById(ctx.treatmentId).subscribe({
            next: (t) => {
                const cId = t.clientId?.trim() ?? '';
                const pId = t.petId?.trim() ?? '';

                if (cId !== ctx.clientId || pId !== ctx.petId) {
                    this.selectionError.set('Tedavi bağlamı adres çubuğundaki bilgilerle uyuşmuyor.');
                    this.applyingRouteContext.set(false);

                    return;
                }

                const tEx = t.examinationId?.trim() ?? '';
                const qEx = ctx.examinationId?.trim() ?? '';

                if (qEx && tEx && qEx !== tEx) {
                    this.selectionError.set('Muayene bilgisi tedavi kaydı ile uyuşmuyor.');
                    this.applyingRouteContext.set(false);

                    return;
                }

                this.form.patchValue({ clientId: cId, petId: pId }, { emitEvent: false });
                this.form.controls.clientId.disable({ emitEvent: false });
                this.form.controls.petId.disable({ emitEvent: false });
                this.contextFromTreatment.set(true);
                this.loadRelationsForPetForTreatmentContext(t);
            },
            error: () => {
                this.selectionError.set('Tedavi bağlamı yüklenemedi; serbest oluşturma ile devam edebilirsiniz.');
                this.applyingRouteContext.set(false);
            }
        });
    }

    private loadRelationsForPetForTreatmentContext(t: TreatmentDetailVm): void {
        const seq = ++this.relationLoadSeq;
        const pid = (t.petId ?? '').trim();

        if (!pid) {
            this.selectionError.set('Tedavi kaydında hasta bilgisi yok.');
            this.applyingRouteContext.set(false);

            return;
        }

        this.loadingExaminations.set(true);
        this.loadingTreatments.set(true);
        this.selectionError.set(null);
        forkJoin({
            ex: this.examinationsService.getExaminations({ page: 1, pageSize: 200, petId: pid }),
            tr: this.treatmentsService.getTreatments({ page: 1, pageSize: 200, petId: pid })
        }).subscribe({
            next: ({ ex, tr }) => {
                if (seq !== this.relationLoadSeq) {
                    this.applyingRouteContext.set(false);

                    return;
                }

                if (trimClientIdControlValue(this.form.controls.petId.value) !== pid) {
                    this.applyingRouteContext.set(false);

                    return;
                }

                let examItems: ExaminationListItemVm[] = [...ex.items];
                let trItems: TreatmentListItemVm[] = [...tr.items];

                if (!trItems.some((x) => x.id === t.id)) {
                    trItems = [treatmentListItemFromDetail(t), ...trItems];
                }

                const exId = t.examinationId?.trim() ?? '';

                if (exId && !examItems.some((e) => e.id === exId)) {
                    this.examinationsService.getExaminationById(exId).subscribe({
                        next: (exD) => {
                            if (seq !== this.relationLoadSeq) {
                                this.applyingRouteContext.set(false);

                                return;
                            }

                            examItems = [examinationListItemFromDetail(exD), ...examItems];
                            this.finalizeTreatmentContextPrescription(seq, examItems, trItems, t, exId);
                        },
                        error: () => {
                            this.selectionError.set('Bağlı muayene yüklenemedi.');
                            this.examinationOptions.set([]);
                            this.treatmentOptions.set([]);
                            this.allTreatmentsForPet = [];
                            this.loadingExaminations.set(false);
                            this.loadingTreatments.set(false);
                            this.syncPrescriptionRelationSelects();
                            this.applyingRouteContext.set(false);
                        }
                    });

                    return;
                }

                this.finalizeTreatmentContextPrescription(seq, examItems, trItems, t, exId);
            },
            error: (e: unknown) => {
                if (seq !== this.relationLoadSeq) {
                    return;
                }

                this.selectionError.set(this.mapLoadError(e, 'Muayene veya tedavi listesi yüklenemedi.'));
                this.examinationOptions.set([]);
                this.treatmentOptions.set([]);
                this.allTreatmentsForPet = [];
                this.loadingExaminations.set(false);
                this.loadingTreatments.set(false);
                this.syncPrescriptionRelationSelects();
                this.applyingRouteContext.set(false);
            }
        });
    }

    private finalizeTreatmentContextPrescription(seq: number, examItems: ExaminationListItemVm[], trItems: TreatmentListItemVm[], t: TreatmentDetailVm, examinationIdValue: string): void {
        const pid = (t.petId ?? '').trim();

        if (seq !== this.relationLoadSeq || trimClientIdControlValue(this.form.controls.petId.value) !== pid) {
            this.applyingRouteContext.set(false);

            return;
        }

        this.examinationOptions.set(examItems.map(prescriptionExaminationSelectOption));
        this.allTreatmentsForPet = trItems;
        this.form.patchValue(
            {
                examinationId: examinationIdValue,
                treatmentId: t.id
            },
            { emitEvent: false }
        );
        this.applyTreatmentFilter();
        this.form.controls.examinationId.disable({ emitEvent: false });
        this.form.controls.treatmentId.disable({ emitEvent: false });
        this.syncPrescriptionRelationSelects();
        this.loadingExaminations.set(false);
        this.loadingTreatments.set(false);
        this.applyingRouteContext.set(false);
    }

    private tryApplyExaminationRouteContext(): void {
        const ctx = parseExaminationCreateRouteContext(this.contextParams());

        if (!ctx) {
            return;
        }

        this.applyingRouteContext.set(true);
        this.selectionError.set(null);
        this.examinationsService.getExaminationById(ctx.examinationId).subscribe({
            next: (ex) => {
                const cId = ex.clientId?.trim() ?? '';
                const pId = ex.petId?.trim() ?? '';

                if (cId !== ctx.clientId || pId !== ctx.petId) {
                    this.selectionError.set('Muayene bağlamı adres çubuğundaki bilgilerle uyuşmuyor.');
                    this.applyingRouteContext.set(false);

                    return;
                }

                this.form.patchValue({ clientId: cId, petId: pId }, { emitEvent: false });
                this.form.controls.clientId.disable({ emitEvent: false });
                this.form.controls.petId.disable({ emitEvent: false });
                this.contextFromExamination.set(true);
                this.loadRelationsForPet(pId, ex);
            },
            error: () => {
                this.selectionError.set('Muayene bağlamı yüklenemedi; serbest oluşturma ile devam edebilirsiniz.');
                this.applyingRouteContext.set(false);
            }
        });
    }

    private applyTreatmentFilter(): void {
        const examId = this.form.controls.examinationId.value?.trim() ?? '';
        const filtered = filterTreatmentsByExamination(this.allTreatmentsForPet, examId || null);

        this.treatmentOptions.set(filtered.map(prescriptionTreatmentSelectOption));
        const cur = this.form.controls.treatmentId.value?.trim() ?? '';

        if (cur && !filtered.some((t) => t.id === cur)) {
            this.form.controls.treatmentId.setValue('', { emitEvent: false });
        }
    }

    private mapLoadError(e: unknown, fallback: string): string {
        if (e instanceof HttpErrorResponse) {
            const parsed = parsePrescriptionUpsertHttpError(e);

            return parsed.summaryMessage ?? fallback;
        }

        return e instanceof Error ? e.message : fallback;
    }
}
