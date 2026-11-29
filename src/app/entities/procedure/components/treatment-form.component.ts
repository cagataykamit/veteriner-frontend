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
import { AuthService } from '@/app/core/auth/auth.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import { examinationListItemFromDetail, prescriptionExaminationSelectOption } from '@/app/entities/prescription/utils/prescription-relation-select.utils';
import { followUpBeforeTreatmentMessage, mapTreatmentUpsertFormToCreateRequest } from '@/app/entities/treatment/data/treatment.mapper';
import { TreatmentsService } from '@/app/entities/treatment/services/treatments.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { loadServiceProductOptions, type ServiceProductOption } from '@/app/entities/inventory/utils/service-product-options';
import { treatmentCopyDraft, type TreatmentCopyDraft } from '@/app/entities/treatment/utils/treatment-copy.utils';
import { type TreatmentUpsertFieldErrors, parseTreatmentUpsertHttpError } from '@/app/entities/treatment/utils/treatment-upsert-validation-parse.utils';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { trimClientIdControlValue, type SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { parseExaminationCreateRouteContext } from '@/app/shared/panel/examination-create-route-context.utils';
import { copyTargetExaminationId, recordCopySourceId } from '@/app/shared/panel/record-copy.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { PetAlertBannerComponent } from '@/app/entities/pet/components/pet-alert-banner.component';
import { dateOnlyInputToIstanbulStartUtcIso, fromIstanbulDateTimeLocalInputToUtcIso, toIstanbulDateTimeLocalInputValue } from '@/app/shared/utils/date.utils';
import { DATE_INPUT_MIN, dateTimeYearRangeValidator, dateYearRangeValidator, effectiveDateTimeLocalInputMin } from '@/app/shared/utils/date-input-validation.utils';
import { TREATMENT_DATE_TOO_FAR_PAST_MESSAGE, treatmentDateNotTooFarPastValidator, treatmentDateTimeLocalMinAllowed } from '@/app/entities/treatment/utils/treatment-date-validation.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { HAS_UNSAVED_CHANGES, type HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { REASON_MAX, REASON_MIN, reasonLength } from '@/app/shared/forms/reason-length.validator';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

@Component({
    selector: 'app-treatment-form',
    standalone: true,
    providers: [{ provide: HAS_UNSAVED_CHANGES, useExisting: forwardRef(() => TreatmentFormComponent) }],
    imports: [CommonModule, ReactiveFormsModule, ButtonModule, InputTextModule, SelectModule, PetAlertBannerComponent, ClientSearchComponent, PetSearchComponent, DateInputComponent, FormSubmitDirective, FormErrorSummaryComponent, ReadOnlyReasonDirective],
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
                <p class="text-sm text-muted-color mt-0 mb-4" role="status" data-testid="treatment-copy-notice">"{{ source }}" tedavisinden kopyalandı; kopya yalnız aynı hasta için yazılır. Tarih, not ve muayene bağı kopyalanmaz; kesinleşmiş muayeneye tedavi gerekçeyle "sonradan eklendi" olarak yazılır. Gözden geçirip kaydedin.</p>
            }
            @if (contextFromExamination()) {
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
                        <label for="treatmentDateLocal" class="block text-sm font-medium text-muted-color mb-2">Tedavi tarihi / saati *</label>
                        <app-date-input inputId="treatmentDateLocal" type="datetime-local" formControlName="treatmentDateLocal" [min]="treatmentDateMinAllowed()" limit="past" />
                        @if (form.controls.treatmentDateLocal.hasError('dateYearInvalid') && form.controls.treatmentDateLocal.touched) {
                            <small class="text-danger block">Yıl 4 haneli olmalıdır.</small>
                        } @else if (form.controls.treatmentDateLocal.hasError('treatmentDateTooFarPast') && form.controls.treatmentDateLocal.touched) {
                            <small class="text-danger block">{{ treatmentDateTooFarPastMessage }}</small>
                        } @else if (apiFieldErrors().treatmentDateLocal) {
                            <small class="text-danger block">{{ apiFieldErrors().treatmentDateLocal }}</small>
                        } @else if (form.controls.treatmentDateLocal.hasError('required') && form.controls.treatmentDateLocal.touched) {
                            <small class="text-danger block">Tedavi tarihi / saati zorunludur.</small>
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
                    <div class="col-span-12 sm:col-span-8">
                        <label for="serviceProductId" class="block text-sm font-medium text-muted-color mb-2">Hizmet</label>
                        <p-select
                            inputId="serviceProductId"
                            formControlName="serviceProductId"
                            [options]="serviceOptions()"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Hizmet seçin (isteğe bağlı)"
                            [filter]="true"
                            filterPlaceholder="Ara…"
                            filterBy="label"
                            [showClear]="true"
                            appendTo="body"
                            class="w-full"
                            data-testid="treatment-service"
                        />
                        <small class="text-muted-color">Fiyatlı hizmet seçilirse tedaviyle birlikte "ücret bekliyor" kalemi oluşur; resepsiyon ücrete çevirir.</small>
                    </div>
                    @if (form.controls.serviceProductId.value) {
                        <div class="col-span-12 sm:col-span-4">
                            <label for="serviceQuantity" class="block text-sm font-medium text-muted-color mb-2">Miktar</label>
                            <input id="serviceQuantity" type="number" step="any" min="0" class="w-full p-inputtext p-component" formControlName="serviceQuantity" />
                            @if (form.controls.serviceQuantity.invalid && form.controls.serviceQuantity.touched) {
                                <small class="text-danger">Miktar sıfırdan büyük olmalıdır.</small>
                            }
                        </div>
                    }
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
                        <label for="description" class="block text-sm font-medium text-muted-color mb-2">Açıklama</label>
                        <textarea id="description" rows="4" class="w-full p-inputtext p-component" formControlName="description"></textarea>
                        @if (apiFieldErrors().description) {
                            <small class="text-danger">{{ apiFieldErrors().description }}</small>
                        }
                    </div>
                    <div class="col-span-12">
                        <label for="notes" class="block text-sm font-medium text-muted-color mb-2">Notlar</label>
                        <textarea id="notes" rows="3" class="w-full p-inputtext p-component" formControlName="notes"></textarea>
                        @if (apiFieldErrors().notes) {
                            <small class="text-danger">{{ apiFieldErrors().notes }}</small>
                        }
                    </div>
                    @if (isLateEntry()) {
                        <div class="col-span-12" data-testid="treatment-late-entry">
                            <label for="lateEntryReason" class="block text-sm font-medium text-muted-color mb-2">Sonradan ekleme gerekçesi *</label>
                            <textarea id="lateEntryReason" rows="2" class="w-full p-inputtext p-component" formControlName="lateEntryReason"></textarea>
                            @if (lateEntryReasonInvalid()) {
                                <small class="text-danger">Gerekçe {{ reasonMin }}–{{ reasonMax }} karakter olmalıdır.</small>
                            } @else {
                                <small class="text-muted-color">Bağlı muayene kesinleşmiş; tedavi "kesinleştirmeden sonra eklendi" olarak kaydedilir, muayene metni değişmez.</small>
                            }
                        </div>
                    }
                    <div class="col-span-12 md:col-span-6">
                        <label for="followUpDate" class="block text-sm font-medium text-muted-color mb-2">Takip tarihi</label>
                        <app-date-input inputId="followUpDate" type="date" formControlName="followUpDate" [min]="dateInputMin" limit="planned" />
                        @if (form.controls.followUpDate.hasError('dateYearInvalid') && form.controls.followUpDate.touched) {
                            <small class="text-danger block">Yıl 4 haneli olmalıdır.</small>
                        } @else if (apiFieldErrors().followUpDate) {
                            <small class="text-danger">{{ apiFieldErrors().followUpDate }}</small>
                        }
                    </div>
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
export class TreatmentFormComponent implements OnInit, HasUnsavedChanges {
    /** Bağlam (müşteri, hayvan, muayene...) query biçiminde; sayfada adres çubuğundan, yan panelde muayeneden gelir. */
    readonly contextParams = input<ParamMap>(convertToParamMap({}));
    /** Yan panelde kart çerçevesi çizilmez. */
    readonly embedded = input(false);
    readonly saved = output<string>();
    readonly cancelled = output<void>();

    readonly copy = PANEL_COPY;
    protected readonly dateInputMin = DATE_INPUT_MIN;
    protected readonly treatmentDateTooFarPastMessage = TREATMENT_DATE_TOO_FAR_PAST_MESSAGE;

    private readonly fb = inject(FormBuilder);
    private readonly treatmentsService = inject(TreatmentsService);
    private readonly examinationsService = inject(ExaminationsService);
    private readonly clientsService = inject(ClientsService);
    private readonly petsService = inject(PetsService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly contextFromExamination = signal(false);
    /** Kopya (RECORD-004): müşteri ve hasta kaynaktan gelir ve kilitlidir; muayene serbestçe seçilir. */
    readonly contextFromCopy = signal(false);
    readonly copySourceTitle = signal<string | null>(null);
    readonly applyingRouteContext = signal(false);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly selectionError = signal<string | null>(null);

    readonly loadingExaminations = signal(false);
    readonly examinationOptions = signal<SelectOption[]>([]);
    private relationLoadSeq = 0;
    readonly apiFieldErrors = signal<TreatmentUpsertFieldErrors>({});

    readonly form = this.fb.nonNullable.group({
        clientId: ['', Validators.required],
        petId: [{ value: '', disabled: true }, Validators.required],
        treatmentDateLocal: [toIstanbulDateTimeLocalInputValue(new Date().toISOString()), [Validators.required, dateTimeYearRangeValidator(), treatmentDateNotTooFarPastValidator()]],
        examinationId: [''],
        followUpDate: ['', dateYearRangeValidator()],
        serviceProductId: [''],
        serviceQuantity: [1 as number | null, [Validators.required, Validators.min(0.001)]],
        title: ['', Validators.required],
        description: [''],
        notes: [''],
        lateEntryReason: ['']
    });

    /** Hizmet kataloğu (ADR-055 K3); yüklenemezse alan boş kalır, tedavi hizmetsiz yazılır. */
    readonly serviceOptions = signal<ServiceProductOption[]>([]);
    private readonly productService = inject(ProductService);

    readonly activeClinicLabel = signal<string>('Belirlenmedi');

    ngOnInit(): void {
        this.activeClinicLabel.set(this.auth.getClinicName() ?? this.auth.getClinicId() ?? 'Belirlenmedi');
        loadServiceProductOptions(this.productService)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({ next: (options) => this.serviceOptions.set(options), error: () => this.serviceOptions.set([]) });
        // Başlık boşsa seçilen hizmetin adı yazılır (sunucu da aynı kuralı uygular).
        this.form.controls.serviceProductId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((id) => {
            const service = this.serviceOptions().find((o) => o.value === id);

            if (service && !this.form.controls.title.value.trim()) {
                this.form.controls.title.setValue(service.name);
            }
        });
        this.form.controls.examinationId.disable({ emitEvent: false });
        this.form.controls.clientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((clientId) => {
            if (this.contextFromExamination()) {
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
                this.syncExaminationSelectState();

                return;
            }

            this.form.controls.petId.enable({ emitEvent: false });
        });

        this.form.controls.petId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            if (this.contextFromExamination()) {
                return;
            }

            const pid = trimClientIdControlValue(this.form.controls.petId.value);

            this.form.patchValue({ examinationId: '' }, { emitEvent: false });

            if (!pid) {
                this.relationLoadSeq += 1;
                this.examinationOptions.set([]);
                this.loadingExaminations.set(false);
                this.syncExaminationSelectState();

                return;
            }

            this.loadExaminationsForPet(pid);
        });
        this.tryApplyRouteContexts();
    }

    private syncExaminationSelectState(): void {
        if (this.contextFromExamination()) {
            return;
        }

        const hasPet = (!this.form.controls.petId.disabled || this.contextFromCopy()) && !!trimClientIdControlValue(this.form.controls.petId.value);

        if (!hasPet) {
            this.form.controls.examinationId.disable({ emitEvent: false });
        } else {
            this.form.controls.examinationId.enable({ emitEvent: false });
        }
    }

    /** Kullanıcının dokunduğu alan varsa kapanış onay ister (yan panel kuralı); bağlamdan gelen ön doldurma değişiklik sayılmaz. */
    hasUnsavedChanges(): boolean {
        return this.form.dirty;
    }

    cancel(): void {
        this.cancelled.emit();
    }

    /** Seçilebilir muayenelerden kesinleşmiş olanlar: seçilirse tedavi gerekçeli "sonradan ekleme" olur (ADR-043 AK-6). */
    private readonly finalizedExaminationIds = signal<ReadonlySet<string>>(new Set());
    protected readonly reasonMin = REASON_MIN;
    protected readonly reasonMax = REASON_MAX;

    /** Bağlı muayene kesinleşmiş mi (kilitli muayene alanı da değer taşır). */
    isLateEntry(): boolean {
        const examinationId = this.form.controls.examinationId.value.trim();

        return !!examinationId && this.finalizedExaminationIds().has(examinationId);
    }

    lateEntryReasonInvalid(): boolean {
        const c = this.form.controls.lateEntryReason;

        return c.touched && reasonLength(c) !== null;
    }

    treatmentDateMinAllowed(): string {
        return effectiveDateTimeLocalInputMin(treatmentDateTimeLocalMinAllowed());
    }

    onSubmit(): void {
        this.submitError.set(null);
        this.apiFieldErrors.set({});

        if (this.form.invalid || (this.isLateEntry() && reasonLength(this.form.controls.lateEntryReason) !== null)) {
            this.form.markAllAsTouched();

            return;
        }

        const v = this.form.getRawValue();
        const treatmentDateUtc = fromIstanbulDateTimeLocalInputToUtcIso(v.treatmentDateLocal);

        if (!treatmentDateUtc) {
            this.apiFieldErrors.set({ treatmentDateLocal: 'Geçerli bir tedavi tarihi ve saati seçin.' });
            this.form.controls.treatmentDateLocal.markAsTouched();

            return;
        }

        const followUpDateUtc = v.followUpDate?.trim() ? dateOnlyInputToIstanbulStartUtcIso(v.followUpDate.trim()) : null;

        if (v.followUpDate?.trim() && !followUpDateUtc) {
            this.submitError.set('Takip tarihi geçersiz.');

            return;
        }

        const orderMsg = followUpBeforeTreatmentMessage(treatmentDateUtc, followUpDateUtc);

        if (orderMsg) {
            this.submitError.set(orderMsg);

            return;
        }

        const clinicId = this.auth.getClinicId()?.trim() ?? '';

        if (!clinicId) {
            this.submitError.set('Aktif klinik bulunamadı. Lütfen yeniden giriş yapın.');

            return;
        }

        const payload = {
            ...mapTreatmentUpsertFormToCreateRequest({
                clinicId,
                petId: v.petId,
                treatmentDateUtc,
                title: v.title,
                description: v.description,
                notes: v.notes,
                followUpDateUtc,
                examinationId: v.examinationId
            }),
            lateEntryReason: this.isLateEntry() ? v.lateEntryReason : null,
            serviceProductId: v.serviceProductId || null,
            serviceQuantity: v.serviceProductId ? v.serviceQuantity : null
        };

        this.submitting.set(true);
        this.treatmentsService.createTreatment(payload).subscribe({
            next: ({ id }) => {
                this.submitting.set(false);
                this.form.markAsPristine();
                this.saved.emit(id);
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    const parsed = parseTreatmentUpsertHttpError(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.submitError.set(Object.keys(parsed.fieldErrors).length > 0 ? null : parsed.summaryMessage);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt oluşturulamadı.');
            }
        });
    }

    private tryApplyRouteContexts(): void {
        const copySourceId = recordCopySourceId(this.contextParams());

        if (copySourceId) {
            this.tryApplyCopyContext(copySourceId);

            return;
        }

        this.tryApplyExaminationRouteContext();
    }

    /** Kopya kaynağı oluşturma formunu doldurur (RECORD-004); kayıt hekim kaydedince normal oluşturma ucundan yapılır. */
    private tryApplyCopyContext(sourceId: string): void {
        this.applyingRouteContext.set(true);
        this.selectionError.set(null);
        this.treatmentsService.getTreatmentForEditById(sourceId).subscribe({
            next: (source) => {
                const draft = treatmentCopyDraft(source);

                if (draft) {
                    this.applyCopyDraft(draft);
                } else {
                    this.selectionError.set('Kopyalanacak tedavide hasta bilgisi yok; serbest oluşturma ile devam edebilirsiniz.');
                }

                this.applyingRouteContext.set(false);
            },
            error: () => {
                this.selectionError.set('Kopyalanacak tedavi yüklenemedi; serbest oluşturma ile devam edebilirsiniz.');
                this.applyingRouteContext.set(false);
            }
        });
    }

    private applyCopyDraft(draft: TreatmentCopyDraft): void {
        this.form.patchValue({ clientId: draft.clientId, petId: draft.petId, title: draft.title, description: draft.description }, { emitEvent: false });
        this.form.controls.clientId.disable({ emitEvent: false });
        this.form.controls.petId.disable({ emitEvent: false });
        this.contextFromCopy.set(true);
        this.copySourceTitle.set(draft.sourceTitle);
        this.loadExaminationsForPet(draft.petId);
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

                const listItem = examinationListItemFromDetail(ex);

                this.examinationOptions.set([prescriptionExaminationSelectOption(listItem)]);
                this.relationLoadSeq += 1;
                this.form.patchValue(
                    {
                        clientId: cId,
                        petId: pId,
                        examinationId: ex.id
                    },
                    { emitEvent: false }
                );
                this.form.controls.clientId.disable({ emitEvent: false });
                this.form.controls.petId.disable({ emitEvent: false });
                this.form.controls.examinationId.disable({ emitEvent: false });
                this.contextFromExamination.set(true);

                this.finalizedExaminationIds.set(ex.status === 'Finalized' ? new Set([ex.id]) : new Set());

                this.loadingExaminations.set(false);
                this.applyingRouteContext.set(false);
            },
            error: () => {
                this.selectionError.set('Muayene bağlamı yüklenemedi; serbest oluşturma ile devam edebilirsiniz.');
                this.applyingRouteContext.set(false);
            }
        });
    }

    private loadExaminationsForPet(petId: string): void {
        const seq = ++this.relationLoadSeq;
        const pid = petId.trim();

        this.loadingExaminations.set(true);
        this.selectionError.set(null);
        this.examinationsService.getExaminations({ page: 1, pageSize: 200, petId: pid }).subscribe({
            next: (ex) => {
                if (seq !== this.relationLoadSeq) {
                    return;
                }

                if (trimClientIdControlValue(this.form.controls.petId.value) !== pid) {
                    return;
                }

                this.examinationOptions.set(ex.items.map(prescriptionExaminationSelectOption));
                this.finalizedExaminationIds.set(new Set(ex.items.filter((e) => e.status === 'Finalized').map((e) => e.id)));
                this.loadingExaminations.set(false);
                this.syncExaminationSelectState();

                // Kopyada hedef hastanın açık muayenesidir; kaynağın bağı taşınmaz.
                const targetId = this.contextFromCopy() && !this.form.controls.examinationId.value.trim() ? copyTargetExaminationId(ex.items) : null;

                if (targetId) {
                    this.form.controls.examinationId.setValue(targetId);
                }
            },
            error: (e: unknown) => {
                if (seq !== this.relationLoadSeq) {
                    return;
                }

                this.selectionError.set(this.mapLoadError(e, 'Muayene listesi yüklenemedi.'));
                this.examinationOptions.set([]);
                this.loadingExaminations.set(false);
                this.syncExaminationSelectState();
            }
        });
    }

    private mapLoadError(e: unknown, fallback: string): string {
        if (e instanceof HttpErrorResponse) {
            const parsed = parseTreatmentUpsertHttpError(e);

            return parsed.summaryMessage ?? fallback;
        }

        return e instanceof Error ? e.message : fallback;
    }
}
