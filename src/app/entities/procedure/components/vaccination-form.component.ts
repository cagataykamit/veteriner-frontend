import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { trimClientIdControlValue } from '@/app/shared/forms/client-pet-selection.utils';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { PetSearchComponent } from '@/app/entities/pet/components/pet-search.component';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, forwardRef, computed, DestroyRef, inject, OnInit, signal, input, output, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { convertToParamMap, type ParamMap } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { AdministrationBatchFieldComponent } from '@/app/entities/administration/components/administration-batch-field.component';
import { AdministrationRouteSiteFieldsComponent } from '@/app/entities/administration/components/administration-route-site-fields.component';
import { ADMINISTRATION_SITE_MAX, type AdministrationRouteApi } from '@/app/entities/administration/utils/administration-route.utils';
import { administrationSavedNotice } from '@/app/entities/administration/utils/administration-labels';
import { createAdministrationBatchPicker } from '@/app/entities/administration/utils/administration-batch-picker';
import { CHARGE_QUANTITY_MAX, CHARGE_QUANTITY_MAX_DECIMALS, chargeNumberValidator } from '@/app/entities/charge/utils/charge-amount.utils';
import type { ProductListItemVm } from '@/app/entities/inventory/models/product-vm.model';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { ADMINISTRATIONS_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { STOCKED_PRODUCT_INLINE_CREATE } from '@/app/entities/inventory/components/quick-product-dialog.component';
import { InlineCreateDirective } from '@/app/shared/forms/inline-create/inline-create.directive';
import { InlineCreateOptionComponent } from '@/app/shared/forms/inline-create/inline-create-option.component';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import type { CreateVaccinationRequest } from '@/app/entities/vaccination/models/vaccination-create.model';
import { VaccinationsService } from '@/app/entities/vaccination/services/vaccinations.service';
import { VaccineDefinitionsService } from '@/app/entities/vaccine-definition/services/vaccine-definitions.service';
import type { VaccineDefinitionListItemVm } from '@/app/entities/vaccine-definition/models/vaccine-definition-vm.model';
import { groupVaccineDefinitionOptions } from '@/app/entities/vaccine-definition/utils/vaccine-category.utils';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { PetAlertBannerComponent } from '@/app/entities/pet/components/pet-alert-banner.component';
import { parseVaccinationCreateRouteContext, type VaccinationCreateRouteContext } from '@/app/shared/panel/examination-create-route-context.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { messageFromHttpError } from '@/app/shared/utils/api-error.utils';
import { AuthService } from '@/app/core/auth/auth.service';
import { parseVaccinationUpsertHttpError } from '@/app/entities/vaccination/utils/vaccination-upsert-validation-parse.utils';
import type { VaccinationUpsertFieldErrors } from '@/app/entities/vaccination/utils/vaccination-upsert-validation-parse.utils';
import { VACCINATION_WRITE_STATUS_OPTIONS } from '@/app/entities/vaccination/utils/vaccination-status.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import {
    buildVaccinationAppliedDueForSubmit,
    minDateTimeLocalMinuteAfter,
    minDateTimeLocalMinuteAfterNow,
    suggestedNextDueAfterApplied,
    vaccinationAppliedNotFutureValidator,
    vaccinationNextDueAfterAppliedGroupValidator,
    vaccinationPlannedNotPastValidator,
    vaccinationStatusDateFieldsAfterTransition
} from '@/app/entities/vaccination/utils/vaccination-upsert-date-submit.utils';
import { DATETIME_LOCAL_INPUT_MIN, dateTimeYearRangeValidator, effectiveDateTimeLocalInputMin } from '@/app/shared/utils/date-input-validation.utils';
import { HAS_UNSAVED_CHANGES, type HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { REASON_MAX, REASON_MIN, reasonLength } from '@/app/shared/forms/reason-length.validator';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { FormFieldComponent } from '@/app/shared/forms/form-field/form-field.component';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

const LAST_VACCINE_PRODUCT_KEY = 'vetinity.vaccine.lastProductId';

function readLastVaccineProductId(): string | null {
    try {
        return localStorage.getItem(LAST_VACCINE_PRODUCT_KEY);
    } catch {
        return null;
    }
}

function writeLastVaccineProductId(productId: string): void {
    try {
        localStorage.setItem(LAST_VACCINE_PRODUCT_KEY, productId);
    } catch {
        /* tarayıcı depolaması yoksa son kullanılan ürün hatırlanmaz */
    }
}

/** Kayıt sonrası: aşı kimliği, sonraki doz tarihi (hatırlatma uyarısı için) ve (ürünle girildiyse) stok düşümü bildirimi. */
export interface VaccinationSavedEvent {
    id: string;
    dueAtUtc?: string | null;
    stockNotice?: { text: string; warn: boolean };
}

@Component({
    selector: 'app-vaccination-form',
    standalone: true,
    providers: [{ provide: HAS_UNSAVED_CHANGES, useExisting: forwardRef(() => VaccinationFormComponent) }],
    imports: [CommonModule, ReactiveFormsModule, ButtonModule, SelectModule, PetAlertBannerComponent, ClientSearchComponent, PetSearchComponent, DateInputComponent, AdministrationBatchFieldComponent, AdministrationRouteSiteFieldsComponent, InlineCreateDirective, InlineCreateOptionComponent, FormFieldComponent, FormSubmitDirective, FormErrorSummaryComponent, ReadOnlyReasonDirective],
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
            @if (vaccineDefinitionsError()) {
                <p class="text-danger mt-0 mb-4" role="alert">{{ vaccineDefinitionsError() }}</p>
            }
            <p class="text-sm text-muted-color mt-0 mb-4">Aktif klinik: {{ activeClinicLabel() }}</p>
            @if (contextFromRoute()) {
                <p class="text-sm text-muted-color mt-0 mb-4">Muayene bağlamı taşındı; müşteri ve hasta seçimi kilitlidir. Aşı bilgilerini doldurun.</p>
            }
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <app-form-field class="col-span-12 md:col-span-6" label="Müşteri" fieldId="clientId" [error]="apiFieldErrors().clientId ? apiFieldErrors().clientId : form.controls.clientId.invalid && form.controls.clientId.touched ? 'Müşteri seçimi zorunludur.' : null" [required]="true">
                        <app-client-search inputId="clientId" formControlName="clientId" />
                    </app-form-field>
                    <app-form-field class="col-span-12 md:col-span-6" label="Hasta" fieldId="petId" [error]="apiFieldErrors().petId ? apiFieldErrors().petId : form.controls.petId.invalid && form.controls.petId.touched ? 'Hasta seçimi zorunludur.' : null" [required]="true">
                        <app-pet-search inputId="petId" formControlName="petId" [clientId]="form.controls.clientId.value" />
                    </app-form-field>
                    <div class="col-span-12 md:col-span-6">
                        <label for="vaccineDefinitionId" class="block text-sm font-medium text-muted-color mb-2">{{ copy.vaccinationFieldVaccine }} *</label>
                        <p-select
                            inputId="vaccineDefinitionId"
                            formControlName="vaccineDefinitionId"
                            [options]="vaccineDefinitionOptions()"
                            [group]="true"
                            optionGroupLabel="label"
                            optionGroupChildren="items"
                            optionLabel="label"
                            optionValue="value"
                            [placeholder]="copy.vaccinationVaccinePlaceholder"
                            [filter]="true"
                            filterPlaceholder="Ara…"
                            filterBy="label"
                            [showClear]="true"
                            class="w-full"
                            [loading]="vaccineDefinitionsLoading()"
                        />
                        @if (apiFieldErrors().vaccineDefinitionId) {
                            <small class="text-danger">{{ apiFieldErrors().vaccineDefinitionId }}</small>
                        } @else if (form.controls.vaccineDefinitionId.invalid && form.controls.vaccineDefinitionId.touched) {
                            <small class="text-danger">{{ copy.vaccinationVaccineDefinitionRequired }}</small>
                        }
                    </div>
                    <app-form-field class="col-span-12 md:col-span-6" label="Durum" fieldId="status" [error]="apiFieldErrors().status ? apiFieldErrors().status : form.controls.status.invalid && form.controls.status.touched ? 'Durum seçimi zorunludur.' : null" [required]="true">
                        <p-select inputId="status" formControlName="status" [options]="statusOptions" optionLabel="label" optionValue="value" placeholder="Durum seçin" class="w-full" />
                    </app-form-field>
                    @if (statusNum() === 1) {
                        <app-form-field class="col-span-12 md:col-span-6" label="Uygulama tarihi / saati" fieldId="appliedAtLocal" [error]="form.controls.appliedAtLocal.hasError('dateYearInvalid') && form.controls.appliedAtLocal.touched ? 'Yıl 4 haneli olmalıdır.' : apiFieldErrors().appliedAtLocal ? apiFieldErrors().appliedAtLocal : form.controls.appliedAtLocal.hasError('required') && form.controls.appliedAtLocal.touched ? 'Uygulama tarihi zorunludur.' : form.controls.appliedAtLocal.hasError('appliedNotFuture') && form.controls.appliedAtLocal.touched ? 'Uygulama tarihi gelecek bir tarih olamaz.' : null" [required]="true">
                            <app-date-input inputId="appliedAtLocal" type="datetime-local" formControlName="appliedAtLocal" [min]="datetimeLocalInputMin" limit="past" />
                        </app-form-field>
                    }
                    @if (statusNum() === 0) {
                        <app-form-field class="col-span-12 md:col-span-6" label="Planlanan uygulama tarihi ve saati" fieldId="nextDueDateScheduled" [error]="form.controls.nextDueDate.hasError('dateYearInvalid') && form.controls.nextDueDate.touched ? 'Yıl 4 haneli olmalıdır.' : apiFieldErrors().nextDueDate ? apiFieldErrors().nextDueDate : form.controls.nextDueDate.hasError('required') && form.controls.nextDueDate.touched ? 'Planlanan uygulama tarihi ve saati zorunludur.' : form.controls.nextDueDate.hasError('plannedNotPast') && form.controls.nextDueDate.touched ? 'Planlanan uygulama tarihi ve saati gelecekte olmalıdır.' : null" [required]="true">
                            <app-date-input inputId="nextDueDateScheduled" type="datetime-local" formControlName="nextDueDate" [min]="plannedDateTimeMin()" limit="planned" />
                            <p class="text-muted-color text-sm mt-2 mb-0">Aşı bu tarih ve saatte uygulanmak üzere planlanır.</p>
                        </app-form-field>
                    }
                    @if (statusNum() === 1) {
                        <app-form-field class="col-span-12 md:col-span-6" label="Sonraki uygulama tarihi" fieldId="nextDueDateApplied" [error]="form.controls.nextDueDate.hasError('dateYearInvalid') && form.controls.nextDueDate.touched ? 'Yıl 4 haneli olmalıdır.' : apiFieldErrors().nextDueDate ? apiFieldErrors().nextDueDate : form.hasError('nextDueAfterApplied') && (form.controls.nextDueDate.touched || form.touched) ? 'Sonraki uygulama tarihi ve saati, uygulama tarihinden sonra olmalıdır.' : null">
                            <app-date-input inputId="nextDueDateApplied" type="datetime-local" formControlName="nextDueDate" [min]="minNextDueAfterApplied()" limit="planned" />
                            @if (nextDueSuggestedDays(); as days) {
                                <p class="text-muted-color text-sm mt-2 mb-0" data-testid="next-due-suggested">Aşı tanımındaki aralığa göre önerildi ({{ days }} gün sonra); değiştirebilirsiniz.</p>
                            } @else {
                                <p class="text-muted-color text-sm mt-2 mb-0">Boş bırakılırsa bu aşı için hatırlatma oluşturulmaz.</p>
                            }
                        </app-form-field>
                    }

                    @if (canStock && statusNum() === 1) {
                        <div class="col-span-12 md:col-span-6" data-testid="vaccine-product">
                            <label for="productId" class="block text-sm font-medium text-muted-color mb-2">Aşı ürünü (stoktan düşer)</label>
                            <p-select
                                inputId="productId"
                                formControlName="productId"
                                [options]="productOptions()"
                                optionLabel="label"
                                optionValue="value"
                                placeholder="Ürün seçmeden yalnız aşı kaydı"
                                [filter]="true"
                                filterPlaceholder="Ara…"
                                filterBy="label"
                                [showClear]="true"
                                [loading]="productsLoading()"
                                [appInlineCreate]="stockedProductOnly"
                                class="w-full"
                            >
                                <ng-template #emptyfilter><app-inline-create-option /></ng-template>
                            </p-select>
                            @if (lastProduct(); as last) {
                                @if (!form.controls.productId.value) {
                                    <button type="button" class="p-button p-button-text p-button-sm p-0 mt-1" data-testid="last-product" (click)="useLastProduct(last.value)">Son kullanılan: {{ last.label }}</button>
                                }
                            }
                            @if (productsError()) {
                                <small class="text-danger block">{{ productsError() }}</small>
                            } @else if (!productsLoading() && productOptions().length === 0) {
                                <small class="text-muted-color block">Stokta aşı ürünü yok; aşıyı Mal kabul ekranında stoğa girin. Ürün seçmeden yalnız aşı kaydı yapılabilir.</small>
                            }
                        </div>
                        @if (form.controls.productId.value) {
                            <div class="col-span-12 md:col-span-6">
                                <label for="vaccineQuantity" class="block text-sm font-medium text-muted-color mb-2">
                                    Doz / miktar *
                                    @if (productUnit()) {
                                        <span> ({{ productUnit() }})</span>
                                    }
                                </label>
                                <input id="vaccineQuantity" type="number" step="any" min="0" class="w-full p-inputtext p-component" formControlName="quantity" />
                                @if (form.controls.quantity.invalid && form.controls.quantity.dirty) {
                                    <small class="text-danger">0'dan büyük, en fazla {{ quantityDecimals }} ondalıklı ve {{ quantityMax }} üstünde olmayan bir miktar girin.</small>
                                } @else if (productUnit()) {
                                    <small class="text-muted-color">Miktar ürünün stok birimindedir: {{ productUnit() }}.</small>
                                }
                            </div>
                            <div class="col-span-12">
                                <app-administration-batch-field [picker]="batchPicker" [batchControl]="form.controls.batchId" inputId="vaccineBatch" />
                            </div>
                            <p class="col-span-12 text-sm text-muted-color m-0" data-testid="stock-deduct-note">Kayıt, seçilen üründen stoktan düşen bir uygulama olarak da yazılır; tek işlemde ikisi birlikte kaydedilir veya hiçbiri kaydedilmez.</p>
                        } @else {
                            <p class="col-span-12 text-sm text-muted-color m-0" data-testid="no-stock-note">Ürün seçilmezse yalnız aşı kaydı yazılır; stoktan düşmez.</p>
                        }
                    }
                    <app-administration-route-site-fields idPrefix="vac" [routeControl]="form.controls.route" [siteControl]="form.controls.site" />
                    <app-form-field class="col-span-12" label="Notlar" fieldId="notes" [error]="apiFieldErrors().notes ? apiFieldErrors().notes : null">
                        <textarea id="notes" rows="3" class="w-full p-inputtext p-component" formControlName="notes"></textarea>
                    </app-form-field>
                    @if (examinationFinalized()) {
                        <div class="col-span-12" data-testid="vaccination-late-entry">
                            <label for="lateEntryReason" class="block text-sm font-medium text-muted-color mb-2">Sonradan ekleme gerekçesi *</label>
                            <textarea id="lateEntryReason" rows="2" class="w-full p-inputtext p-component" formControlName="lateEntryReason"></textarea>
                            @if (lateEntryReasonInvalid()) {
                                <small class="text-danger">Gerekçe {{ reasonMin }}–{{ reasonMax }} karakter olmalıdır.</small>
                            } @else {
                                <small class="text-muted-color">Bağlı muayene kesinleşmiş; aşı "kesinleştirmeden sonra eklendi" olarak kaydedilir, muayene metni değişmez.</small>
                            }
                        </div>
                    }
                </div>

                @if (submitError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                }

                <div class="flex flex-wrap gap-2 mt-4">
                    <button pButton type="submit" [disabled]="submitting() || applyingRouteContext() || vaccineDefinitionsLoading() || ro.mutationBlocked()" appReadOnlyReason><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ copy.buttonSave }}</button>
                    <button pButton type="button" severity="secondary" (click)="cancel()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>{{ copy.buttonCancel }}</button>
                </div>
            </form>
        </div>
    `
})
export class VaccinationFormComponent implements OnInit, HasUnsavedChanges {
    /** Bağlam (müşteri, hayvan, muayene...) query biçiminde; sayfada adres çubuğundan, yan panelde muayeneden gelir. */
    readonly contextParams = input<ParamMap>(convertToParamMap({}));
    /** Yan panelde kart çerçevesi çizilmez. */
    readonly embedded = input(false);
    readonly saved = output<VaccinationSavedEvent>();
    readonly cancelled = output<void>();

    readonly copy = PANEL_COPY;
    protected readonly datetimeLocalInputMin = DATETIME_LOCAL_INPUT_MIN;

    private readonly fb = inject(FormBuilder);
    private readonly vaccinationsService = inject(VaccinationsService);
    private readonly vaccineDefinitionsService = inject(VaccineDefinitionsService);
    private readonly clientsService = inject(ClientsService);
    private readonly petsService = inject(PetsService);
    private readonly examinationsService = inject(ExaminationsService);

    /** Bağlamdaki muayene kesinleşmişse aşı gerekçeli "sonradan ekleme" olur (ADR-043 AK-6). */
    readonly examinationFinalized = signal(false);
    protected readonly reasonMin = REASON_MIN;
    protected readonly reasonMax = REASON_MAX;

    lateEntryReasonInvalid(): boolean {
        const c = this.form.controls.lateEntryReason;

        return c.touched && reasonLength(c) !== null;
    }
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(AuthService);
    private readonly productService = inject(ProductService);
    readonly ro = inject(TenantReadOnlyContextService);

    /** Bağlam başarıyla uygulandıysa API’ye iletilir; serbest oluşturmada null kalır. */
    private routeExaminationId: string | null = null;

    /** Rotadan gelen aşı tanımı; tür listesi gelince seçilir (takvimden "Aşıyı yap"). */
    private pendingVaccineDefinitionId: string | null = null;

    /** Son bilinen durum — yalnızca kullanıcı `status` değiştirdiğinde tarih reseti için. */
    private lastStatusForDateTransition: number | null = null;
    /** Aşı tanımının aralığıyla önerilen sonraki uygulama; kullanıcı değiştirmediyse aşı ya da uygulama zamanı değişince yenilenir (süreç denetimi 18). */
    private suggestedNextDue: string | null = null;
    readonly nextDueSuggestedDays = signal<number | null>(null);

    readonly contextFromRoute = signal(false);
    readonly applyingRouteContext = signal(false);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly selectionError = signal<string | null>(null);
    readonly apiFieldErrors = signal<VaccinationUpsertFieldErrors>({});

    readonly activeClinicLabel = signal<string>('Belirlenmedi');

    readonly vaccineDefinitionsLoading = signal(false);
    readonly vaccineDefinitionsError = signal<string | null>(null);
    readonly vaccineDefinitionRows = signal<VaccineDefinitionListItemVm[]>([]);

    readonly vaccineDefinitionOptions = computed(() => groupVaccineDefinitionOptions(this.vaccineDefinitionRows()));

    readonly statusOptions = [...VACCINATION_WRITE_STATUS_OPTIONS];

    /** Stoktan düşen uygulama yazmak `Administrations.Create` ister; yoksa ürün alanı hiç görünmez. */
    protected readonly canStock = this.auth.hasOperationClaim(ADMINISTRATIONS_CREATE_CLAIM);
    protected readonly quantityMax = CHARGE_QUANTITY_MAX;
    protected readonly quantityDecimals = CHARGE_QUANTITY_MAX_DECIMALS;

    readonly productsLoading = signal(false);
    readonly productsError = signal<string | null>(null);
    private readonly products = signal<ProductListItemVm[]>([]);
    readonly stockedProductOnly = STOCKED_PRODUCT_INLINE_CREATE;
    readonly productOptions = computed(() => this.products().map((p) => ({ value: p.id, label: p.sku && p.sku !== '—' ? `${p.name} (${p.sku})` : p.name })));
    private readonly lastProductId = signal<string | null>(readLastVaccineProductId());
    /** Hekim için hızlı yol: son kullanılan aşı ürünü (yalnız bir tıkla seçilir, kendiliğinden stok düşmez). */
    readonly lastProduct = computed(() => this.productOptions().find((o) => o.value === this.lastProductId()) ?? null);
    readonly productUnit = computed(() => this.products().find((p) => p.id === this.form.controls.productId.value)?.unit ?? '');

    /** Form başına bir kez üretilir; hata sonrası yeniden denemede aynı kalır (ikinci düşüm oluşmaz). */
    private readonly requestId = crypto.randomUUID();

    readonly form = this.fb.nonNullable.group(
        {
            clientId: ['', Validators.required],
            petId: [{ value: '', disabled: true }, Validators.required],
            vaccineDefinitionId: ['', Validators.required],
            status: [0 as number | null, Validators.required],
            appliedAtLocal: [''],
            nextDueDate: [''],
            notes: [''],
            lateEntryReason: [''],
            /** Boş = ürünsüz (yalnız aşı kaydı). */
            productId: [''],
            /** Boş = otomatik (sunucu FEFO ile seçer). */
            batchId: [''],
            quantity: [null as number | null],
            route: this.fb.control<AdministrationRouteApi | null>(null),
            site: ['', Validators.maxLength(ADMINISTRATION_SITE_MAX)]
        },
        { validators: [vaccinationNextDueAfterAppliedGroupValidator()] }
    );

    // Aşı seri/lot takiplidir: eksik stokla kayıt yok (ADR-056 K6).
    readonly batchPicker = createAdministrationBatchPicker(this.form.controls, () => true);

    ngOnInit(): void {
        this.activeClinicLabel.set(this.auth.getClinicName() ?? this.auth.getClinicId() ?? 'Belirlenmedi');
        const initStatus = this.normalizeStatusNum(this.form.controls.status.value);

        this.lastStatusForDateTransition = initStatus;
        this.applyDateValidatorsForStatus(initStatus);
        this.form.controls.status.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((status) => {
            const next = this.normalizeStatusNum(status);
            const prev = this.lastStatusForDateTransition;

            if (prev !== null && prev !== next) {
                const raw = this.form.getRawValue();
                const patch = vaccinationStatusDateFieldsAfterTransition(prev as 0 | 1 | 2, next as 0 | 1 | 2, (raw.appliedAtLocal ?? '').trim(), (raw.nextDueDate ?? '').trim());

                this.form.patchValue({ appliedAtLocal: patch.appliedAtLocal, nextDueDate: patch.nextDueDate }, { emitEvent: false });
            }

            this.lastStatusForDateTransition = next;
            this.applyDateValidatorsForStatus(next);

            if (next !== 1 && this.form.controls.productId.value) {
                // Stok düşümü yalnız "Uygulandı"da geçerli; gizlenen ürün seçimi gönderilmez.
                this.form.controls.productId.setValue('');
            }

            this.suggestNextDue();
        });
        this.form.controls.vaccineDefinitionId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.suggestNextDue());
        this.form.controls.productId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((productId) => {
            this.applyQuantityRulesForProduct(!!productId);
        });
        this.form.controls.appliedAtLocal.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            this.form.updateValueAndValidity({ emitEvent: false });
            this.suggestNextDue();
        });
        this.form.controls.nextDueDate.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) => {
            this.form.updateValueAndValidity({ emitEvent: false });

            if (value !== this.suggestedNextDue) {
                this.suggestedNextDue = null;
                this.nextDueSuggestedDays.set(null);
            }
        });
        this.form.controls.clientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((clientId) => {
            if (this.contextFromRoute()) {
                return;
            }

            this.form.controls.petId.setValue('');
            this.form.controls.vaccineDefinitionId.setValue('');
            this.submitError.set(null);
            this.selectionError.set(null);
            this.apiFieldErrors.set({});
            const id = typeof clientId === 'string' ? clientId.trim() : '';

            if (!id) {
                this.form.controls.petId.disable({ emitEvent: false });
                this.loadVaccineDefinitionsForSpecies(null);

                return;
            }

            this.form.controls.petId.enable({ emitEvent: false });
        });
        this.form.controls.petId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((petId) => {
            if (this.contextFromRoute()) {
                return;
            }

            const pid = typeof petId === 'string' ? petId.trim() : '';

            if (pid) {
                this.applyPetSpecies(pid);
            } else {
                this.loadVaccineDefinitionsForSpecies(null);
            }
        });
        this.applyRoutePrefill();
        this.loadVaccineDefinitionsForSpecies(null);
        this.tryApplyVaccinationRouteContext();
        this.loadVaccineProducts();
    }

    /**
     * Takvimdeki sonraki aşıdan "Aşıyı yap": `status=1` Uygulandı seçer; `vaccineDefinitionId` tanım listesi gelince seçilir.
     * Muayeneden açılan aşı da hasta masadayken uygulanır: açık `status` yoksa Uygulandı (süreç denetimi 17).
     */
    private applyRoutePrefill(): void {
        const params = this.contextParams();
        const status = params.get('status');

        if (status === '1' || (status === null && !!params.get('examinationId')?.trim())) {
            this.form.controls.status.setValue(1);
        }

        this.pendingVaccineDefinitionId = params.get('vaccineDefinitionId')?.trim() || null;
    }

    /**
     * "Uygulandı"da sonraki uygulama boşsa ya da önceki öneri duruyorsa aşı tanımının varsayılan aralığından önerilir (kural ve aralık
     * sunucudaki aşı tanımında; boş kalırsa hatırlatma kurulmuyordu). Kullanıcının yazdığı tarihe dokunulmaz.
     */
    private suggestNextDue(): void {
        const control = this.form.controls.nextDueDate;
        const current = (control.value ?? '').trim();

        if (this.statusNum() !== 1) {
            this.suggestedNextDue = null;
            this.nextDueSuggestedDays.set(null);

            return;
        }

        if (current && current !== this.suggestedNextDue) {
            return;
        }

        const definition = this.vaccineDefinitionRows().find((d) => d.id === this.form.controls.vaccineDefinitionId.value);
        const days = definition?.defaultNextDueDays ?? null;
        const suggestion = suggestedNextDueAfterApplied(this.form.controls.appliedAtLocal.value ?? '', days);

        if (suggestion === null && !current) {
            return;
        }

        // Önce kaydedilir: `nextDueDate` aboneliği öneriyi kullanıcı girdisi sanıp silmesin.
        this.suggestedNextDue = suggestion;
        control.setValue(suggestion ?? '');
        this.nextDueSuggestedDays.set(suggestion ? days : null);
    }

    /** Aşı türündeki aktif ürünler; okuma yetkisi yoksa yalnız aşı kaydı yazılabilir. */
    private loadVaccineProducts(): void {
        if (!this.canStock) {
            return;
        }

        this.productsLoading.set(true);
        this.productService.getProducts({ page: 1, pageSize: 200, isActive: true }).subscribe({
            next: (r) => {
                this.products.set(r.items.filter((p) => p.kind === 'Vaccine'));
                this.productsLoading.set(false);
            },
            error: (e: unknown) => {
                this.productsError.set(this.mapLoadError(e, 'Ürün listesi yüklenemedi; yalnız aşı kaydı yazılabilir.'));
                this.productsLoading.set(false);
            }
        });
    }

    useLastProduct(productId: string): void {
        this.form.controls.productId.setValue(productId);
    }

    /** Ürün seçilince miktar zorunlu ve varsayılan 1 doz; kaldırılınca alan temizlenir. */
    private applyQuantityRulesForProduct(hasProduct: boolean): void {
        const q = this.form.controls.quantity;

        if (hasProduct) {
            q.setValidators([Validators.required, chargeNumberValidator(CHARGE_QUANTITY_MAX, CHARGE_QUANTITY_MAX_DECIMALS)]);

            if (q.value == null) {
                q.setValue(1, { emitEvent: false });
            }
        } else {
            q.clearValidators();
            q.setValue(null, { emitEvent: false });
        }

        q.updateValueAndValidity({ emitEvent: false });
        this.form.updateValueAndValidity({ emitEvent: false });
    }

    private loadVaccineDefinitionsForSpecies(speciesId: string | null): void {
        this.vaccineDefinitionsLoading.set(true);
        this.vaccineDefinitionsError.set(null);
        this.vaccineDefinitionsService
            .getVaccineDefinitions({
                includeInactive: false,
                page: 1,
                pageSize: 200,
                speciesId: speciesId?.trim() ? speciesId.trim() : undefined
            })
            .subscribe({
                next: (r) => {
                    this.vaccineDefinitionRows.set(r.items);
                    this.vaccineDefinitionsLoading.set(false);

                    if (this.pendingVaccineDefinitionId && r.items.some((i) => i.id === this.pendingVaccineDefinitionId)) {
                        this.form.controls.vaccineDefinitionId.setValue(this.pendingVaccineDefinitionId);
                        this.pendingVaccineDefinitionId = null;
                    }

                    this.sanitizeVaccineDefinitionSelection(r.items);
                },
                error: (e: unknown) => {
                    this.vaccineDefinitionRows.set([]);
                    this.vaccineDefinitionsLoading.set(false);
                    this.vaccineDefinitionsError.set(e instanceof Error ? e.message : this.copy.vaccinationVaccineDefinitionsLoadError);
                    this.form.controls.vaccineDefinitionId.setValue('');
                }
            });
    }

    private sanitizeVaccineDefinitionSelection(items: VaccineDefinitionListItemVm[]): void {
        const allowed = new Set(items.map((i) => i.id));
        const cur = this.form.controls.vaccineDefinitionId.value?.trim() ?? '';

        if (cur && !allowed.has(cur)) {
            this.form.controls.vaccineDefinitionId.setValue('');
        }
    }

    /** Seçili hayvanın türüne göre aşı tanımlarını yükler. */
    private applyPetSpecies(petId: string): void {
        this.petsService.getPetById(petId).subscribe({
            next: (pet) => {
                if (trimClientIdControlValue(this.form.controls.petId.value) === petId) {
                    this.loadVaccineDefinitionsForSpecies(pet.speciesId?.trim() ? pet.speciesId : null);
                }
            },
            error: (e: unknown) => this.selectionError.set(this.mapLoadError(e, 'Hasta bilgisi yüklenemedi.'))
        });
    }

    /** Kullanıcının dokunduğu alan varsa kapanış onay ister (yan panel kuralı); bağlamdan gelen ön doldurma değişiklik sayılmaz. */
    hasUnsavedChanges(): boolean {
        return this.form.dirty;
    }

    cancel(): void {
        this.cancelled.emit();
    }

    onSubmit(): void {
        this.submitError.set(null);
        this.apiFieldErrors.set({});

        if (this.form.invalid || (this.examinationFinalized() && reasonLength(this.form.controls.lateEntryReason) !== null)) {
            this.form.markAllAsTouched();

            return;
        }

        const v = this.form.getRawValue();
        const status = Number(v.status);

        if (!Number.isFinite(status) || ![0, 1].includes(status)) {
            this.submitError.set('Geçerli bir durum seçin.');

            return;
        }

        const clinicId = this.auth.getClinicId()?.trim() ?? '';

        if (!clinicId) {
            this.submitError.set('Aktif klinik bulunamadı. Lütfen yeniden giriş yapın.');

            return;
        }

        const dates = buildVaccinationAppliedDueForSubmit(status as 0 | 1 | 2, (v.appliedAtLocal ?? '').trim(), (v.nextDueDate ?? '').trim());

        if (dates.errorMessage) {
            this.submitError.set(dates.errorMessage);

            return;
        }

        const productId = v.productId.trim();
        const payload: CreateVaccinationRequest = {
            clinicId,
            petId: v.petId.trim(),
            examinationId: this.routeExaminationId,
            vaccineDefinitionId: v.vaccineDefinitionId.trim(),
            appliedAtUtc: dates.appliedAtUtc,
            dueAtUtc: dates.dueAtUtc,
            // Vade alanı tarih ve saat ister: girilen saat gerçektir, takvimde saatiyle durur.
            dueTimeSpecified: dates.dueAtUtc !== null,
            status,
            notes: v.notes.trim() || null,
            route: v.route,
            site: v.site,
            lateEntryReason: this.examinationFinalized() ? v.lateEntryReason : null,
            ...(productId && status === 1 ? { productId, quantity: v.quantity, batchId: v.batchId || null, requestId: this.requestId } : {})
        };

        this.submitting.set(true);
        this.vaccinationsService.createVaccination(payload).subscribe({
            next: ({ id, stockResult }) => {
                this.submitting.set(false);

                if (payload.productId) {
                    writeLastVaccineProductId(payload.productId);
                }

                this.form.markAsPristine();
                this.saved.emit({ id, dueAtUtc: payload.dueAtUtc, stockNotice: stockResult ? administrationSavedNotice(stockResult, 'Aşı') : undefined });
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    const parsed = parseVaccinationUpsertHttpError(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.submitError.set(parsed.summaryMessage);

                    return;
                }

                this.submitError.set(this.mapSubmitError(e));
            }
        });
    }

    /** Rota bağlamı (muayeneden aşı): müşteri ve hayvan doğrulanır, sonra kilitlenir. */
    private tryApplyVaccinationRouteContext(): void {
        const ctx = parseVaccinationCreateRouteContext(this.contextParams());

        if (!ctx) {
            return;
        }

        this.applyingRouteContext.set(true);
        this.selectionError.set(null);
        this.clientsService.getClientById(ctx.clientId).subscribe({
            next: () => this.verifyContextPet(ctx),
            error: () => {
                this.selectionError.set('Bağlam müşterisi yüklenemedi.');
                this.applyingRouteContext.set(false);
            }
        });
    }

    private verifyContextPet(ctx: VaccinationCreateRouteContext): void {
        this.petsService.getPetById(ctx.petId).subscribe({
            next: (pet) => {
                if ((pet.ownerId ?? '').trim() !== ctx.clientId.trim()) {
                    this.selectionError.set('Hasta bu müşteri için geçerli değil.');
                    this.applyingRouteContext.set(false);

                    return;
                }

                this.routeExaminationId = ctx.examinationId;
                this.loadExaminationFinalized(ctx.examinationId);
                this.form.patchValue({ clientId: ctx.clientId, petId: ctx.petId }, { emitEvent: false });
                this.form.controls.clientId.disable({ emitEvent: false });
                this.form.controls.petId.disable({ emitEvent: false });
                this.contextFromRoute.set(true);
                this.applyingRouteContext.set(false);
                this.loadVaccineDefinitionsForSpecies(pet.speciesId?.trim() ? pet.speciesId : null);
            },
            error: () => {
                this.selectionError.set('Bağlam hastası yüklenemedi.');
                this.applyingRouteContext.set(false);
            }
        });
    }

    private loadExaminationFinalized(examinationId: string | null): void {
        this.examinationFinalized.set(false);

        if (!examinationId) {
            return;
        }

        this.examinationsService.getExaminationById(examinationId).subscribe({
            next: (ex) => this.examinationFinalized.set(ex.status === 'Finalized'),
            // Bilinemezse sunucu gerekçe ister (`Vaccinations.LateEntryReasonRequired`) ve hata gösterilir.
            error: () => this.examinationFinalized.set(false)
        });
    }

    private mapLoadError(e: unknown, fallback: string): string {
        if (e instanceof HttpErrorResponse) {
            return messageFromHttpError(e, fallback);
        }

        return e instanceof Error ? e.message : fallback;
    }

    private mapSubmitError(e: unknown): string {
        if (e instanceof HttpErrorResponse) {
            return messageFromHttpError(e, 'Kayıt oluşturulamadı.');
        }

        return e instanceof Error ? e.message : 'Kayıt oluşturulamadı.';
    }

    /** Yalnızca validatorlar; alan değerlerine dokunmaz. */
    private applyDateValidatorsForStatus(s: number): void {
        const needsAppliedAt = s === 1;
        const needsPlannedDue = s === 0;

        this.form.controls.appliedAtLocal.setValidators(needsAppliedAt ? [Validators.required, vaccinationAppliedNotFutureValidator(), dateTimeYearRangeValidator()] : [dateTimeYearRangeValidator()]);
        this.form.controls.nextDueDate.setValidators(needsPlannedDue ? [Validators.required, vaccinationPlannedNotPastValidator(), dateTimeYearRangeValidator()] : [dateTimeYearRangeValidator()]);

        this.form.controls.appliedAtLocal.updateValueAndValidity({ emitEvent: false });
        this.form.controls.nextDueDate.updateValueAndValidity({ emitEvent: false });
        this.form.updateValueAndValidity({ emitEvent: false });
    }

    private normalizeStatusNum(status: unknown): number {
        const n = Number(status);

        return Number.isFinite(n) && [0, 1, 2].includes(n) ? n : 0;
    }

    /** Şablon: seçilen durum kodu. */
    protected statusNum(): number {
        const n = Number(this.form.controls.status.value);

        return Number.isFinite(n) ? n : -1;
    }

    protected plannedDateTimeMin(): string {
        return effectiveDateTimeLocalInputMin(minDateTimeLocalMinuteAfterNow());
    }

    protected minNextDueAfterApplied(): string {
        return effectiveDateTimeLocalInputMin(minDateTimeLocalMinuteAfter(this.form.controls.appliedAtLocal.value ?? ''));
    }
}
