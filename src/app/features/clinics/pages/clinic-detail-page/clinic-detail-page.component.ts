import { CommonModule, ViewportScroller } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import type { ClinicUpsertFormValue } from '@/app/entities/clinic/models/clinic-upsert.model';
import type { ClinicDetailVm } from '@/app/entities/clinic/models/clinic-vm.model';
import { CLINIC_ADDRESS_MAX, CLINIC_DESCRIPTION_MAX, CLINIC_DISTRICT_MAX, CLINIC_EMAIL_MAX, CLINIC_PHONE_MAX, clinicOptionalEmailValidator } from '@/app/entities/clinic/utils/clinic-profile-form.validators';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { ClinicAppointmentSettingsSectionComponent } from '@/app/features/clinics/components/clinic-appointment-settings-section.component';
import { EDocumentReturnBannerComponent } from '@/app/entities/e-document/components/e-document-return-banner.component';
import { ClinicTaxpayerSettingsSectionComponent } from '@/app/features/clinics/components/clinic-taxpayer-settings-section.component';
import { ClinicWorkingHoursSectionComponent } from '@/app/features/clinics/components/clinic-working-hours-section.component';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import { clinicSettingsMutationMessage, isClinicActivateAlreadyActive, isClinicDeactivateAlreadyInactive } from '@/app/features/clinics/utils/clinic-settings-mutation.utils';
import { parseClinicUpsertHttpError, type ClinicUpsertFieldErrors } from '@/app/features/clinics/utils/clinic-upsert-validation-parse.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppDetailActionBarComponent } from '@/app/shared/ui/detail-action-bar/app-detail-action-bar.component';
import { AppDetailIdentityCardComponent } from '@/app/shared/ui/detail-identity-card/app-detail-identity-card.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatClinicPhoneForDisplay, formatClinicPhoneForInput } from '@/app/entities/clinic/utils/clinic-phone-format.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

@Component({
    selector: 'app-clinic-detail-page',
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        ButtonModule,
        ConfirmDialogModule,
        InputTextModule,
        TextareaModule,
        ToastModule,
        AppPageHeaderComponent,
        AppDetailIdentityCardComponent,
        AppDetailActionBarComponent,
        AppStatusTagComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        ClinicWorkingHoursSectionComponent,
        ClinicAppointmentSettingsSectionComponent,
        ClinicTaxpayerSettingsSectionComponent,
        EDocumentReturnBannerComponent,
        FormSubmitDirective,
        FormErrorSummaryComponent,
        ReadOnlyReasonDirective
    ],
    providers: [MessageService, ConfirmationService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />
        <app-e-document-return-banner #returnBanner />
        @if (loading()) {
            <app-loading-state message="Klinik bilgileri yükleniyor…" />
        } @else if (loadError()) {
            <div class="card">
                <app-error-state [detail]="loadError()!" (retry)="reload()" />
            </div>
        } @else if (detail(); as d) {
            <app-page-header categoryLink="/panel/settings/clinics" categoryLinkLabel="Klinik listesine dön" />

            <!-- Kimlik kartı (yalnız güncelleme yetkisiyle, eski "Özet" gibi): klinik adı + durum rozeti, şehir, iletişim satırı, adres/açıklama; gösterge şeridi. -->
            @if (canUpdateClinic) {
                <app-detail-identity-card icon="pi pi-building" [title]="d.name" [subtitle]="d.city" ariaLabel="Klinik kimliği" testId="clinic-identity-card">
                    @if (d.isActive !== null) {
                        <app-status-tag badges [label]="d.isActive ? 'Aktif' : 'Pasif'" [severity]="d.isActive ? 'success' : 'secondary'" />
                    }
                    <p class="m-0 mt-3 flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="İletişim">
                        @if (d.phone) {
                            <span class="whitespace-nowrap font-medium"><i class="pi pi-phone text-sm mr-1.5 text-muted-color" aria-hidden="true"></i>{{ formatClinicPhoneForDisplay(d.phone) }}</span>
                        } @else {
                            <span class="text-muted-color"><i class="pi pi-phone text-sm mr-1.5" aria-hidden="true"></i>Telefon yok</span>
                        }
                        @if (d.email) {
                            <span class="break-all"><i class="pi pi-envelope text-sm mr-1.5 text-muted-color" aria-hidden="true"></i>{{ d.email }}</span>
                        } @else {
                            <span class="text-muted-color"><i class="pi pi-envelope text-sm mr-1.5" aria-hidden="true"></i>E-posta yok</span>
                        }
                        @if (d.address) {
                            <span class="break-words"><i class="pi pi-map-marker text-sm mr-1.5 text-muted-color" aria-hidden="true"></i>{{ d.address }}</span>
                        } @else {
                            <span class="text-muted-color"><i class="pi pi-map-marker text-sm mr-1.5" aria-hidden="true"></i>Adres yok</span>
                        }
                    </p>
                    @if (d.description) {
                        <p class="m-0 mt-2 text-sm text-muted-color whitespace-pre-wrap break-words">{{ d.description }}</p>
                    }
                    <div stat>
                        <dt>Durum</dt>
                        <dd>
                            @if (d.isActive === true) {
                                <span class="font-semibold text-green-700 dark:text-green-400">Aktif</span>
                            } @else if (d.isActive === false) {
                                <span class="font-semibold text-surface-900 dark:text-surface-0">Pasif</span>
                            } @else {
                                <span class="field-empty">—</span>
                            }
                        </dd>
                    </div>
                    <div stat>
                        <dt>Şehir</dt>
                        <dd class="font-semibold text-surface-900 dark:text-surface-0">{{ d.city }}</dd>
                    </div>
                    <div stat>
                        <dt>Telefon</dt>
                        <dd>
                            @if (d.phone) {
                                <span class="font-semibold text-surface-900 dark:text-surface-0 tabular-nums">{{ formatClinicPhoneForDisplay(d.phone) }}</span>
                            } @else {
                                <span class="field-empty">Yok</span>
                            }
                        </dd>
                    </div>
                    <div stat>
                        <dt>E-posta</dt>
                        <dd>
                            @if (d.email) {
                                <span class="font-semibold text-surface-900 dark:text-surface-0 break-all">{{ d.email }}</span>
                            } @else {
                                <span class="field-empty">Yok</span>
                            }
                        </dd>
                    </div>
                </app-detail-identity-card>

                <!-- Eylem şeridi: pasife al / aktifleştir; salt okunurda yalnız not (mevcut davranış). -->
                <app-detail-action-bar ariaLabel="Klinik eylemleri">
                    @if (!ro.mutationBlocked()) {
                        @if (d.isActive === true) {
                            <button pButton type="button" severity="danger" [outlined]="true" [disabled]="busyActivate() || saving() || busyDeactivate()" (click)="confirmDeactivate()"><i class="p-button-icon" [class]="busyDeactivate() ? 'pi pi-spin pi-spinner' : 'pi pi-ban'"></i>Pasife al</button>
                        } @else {
                            <button pButton type="button" [disabled]="busyDeactivate() || saving() || busyActivate()" (click)="onActivate()"><i class="p-button-icon" [class]="busyActivate() ? 'pi pi-spin pi-spinner' : 'pi pi-check-circle'"></i>Aktifleştir</button>
                        }
                    }
                </app-detail-action-bar>
            }

            <div class="card mb-4">
                <h5 class="mt-0 mb-1">Klinik ayarları</h5>
                <p class="text-sm text-muted-color mt-0 mb-4">Klinik bilgileri, iletişim ve profil alanlarını güncelleyebilirsiniz.</p>
                @if (ro.mutationBlocked()) {
                    <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-4" role="status">Bu işletme salt okunur moddadır; klinik bilgileri güncellenemez.</p>
                }
                @if (formError()) {
                    <p class="text-danger text-sm mb-3 m-0" role="alert">{{ formError() }}</p>
                }
                <form appFormSubmit [formGroup]="form" (ngSubmit)="onSave()">
                    <app-form-error-summary />
                    <div class="grid grid-cols-12 gap-4">
                        <div class="col-span-12 md:col-span-6">
                            <label for="clinicName" class="block text-sm font-medium text-muted-color mb-2">Klinik adı *</label>
                            <input id="clinicName" pInputText class="w-full" formControlName="name" autocomplete="organization" />
                            @if (apiFieldErrors().name) {
                                <small class="text-danger">{{ apiFieldErrors().name }}</small>
                            } @else if (form.controls.name.invalid && form.controls.name.touched) {
                                <small class="text-danger">Klinik adı zorunludur.</small>
                            }
                        </div>
                        <div class="col-span-12 md:col-span-3">
                            <label for="clinicCity" class="block text-sm font-medium text-muted-color mb-2">Şehir *</label>
                            <input id="clinicCity" pInputText class="w-full" formControlName="city" autocomplete="address-level1" />
                            @if (apiFieldErrors().city) {
                                <small class="text-danger">{{ apiFieldErrors().city }}</small>
                            } @else if (form.controls.city.invalid && form.controls.city.touched) {
                                <small class="text-danger">Şehir zorunludur.</small>
                            }
                        </div>
                        <div class="col-span-12 md:col-span-3">
                            <label for="clinicDistrict" class="block text-sm font-medium text-muted-color mb-2">İlçe</label>
                            <input id="clinicDistrict" pInputText class="w-full" formControlName="district" autocomplete="address-level2" />
                            @if (apiFieldErrors().district) {
                                <small class="text-danger">{{ apiFieldErrors().district }}</small>
                            } @else if (form.controls.district.invalid && form.controls.district.touched) {
                                <small class="text-danger">En fazla {{ districtMax }} karakter.</small>
                            }
                        </div>
                        <div class="col-span-12 md:col-span-6">
                            <label for="clinicPhone" class="block text-sm font-medium text-muted-color mb-2">Telefon</label>
                            <input id="clinicPhone" pInputText class="w-full" formControlName="phone" autocomplete="tel" (blur)="onClinicPhoneBlur()" />
                            @if (apiFieldErrors().phone) {
                                <small class="text-danger">{{ apiFieldErrors().phone }}</small>
                            } @else if (form.controls.phone.invalid && form.controls.phone.touched) {
                                <small class="text-danger">En fazla {{ phoneMax }} karakter.</small>
                            }
                        </div>
                        <div class="col-span-12 md:col-span-6">
                            <label for="clinicEmail" class="block text-sm font-medium text-muted-color mb-2">E-posta</label>
                            <input id="clinicEmail" pInputText class="w-full" formControlName="email" type="email" autocomplete="email" />
                            @if (apiFieldErrors().email) {
                                <small class="text-danger">{{ apiFieldErrors().email }}</small>
                            } @else if (form.controls.email.hasError('email') && form.controls.email.touched) {
                                <small class="text-danger">Geçerli bir e-posta girin.</small>
                            } @else if (form.controls.email.invalid && form.controls.email.touched) {
                                <small class="text-danger">En fazla {{ emailMax }} karakter.</small>
                            }
                        </div>
                        <div class="col-span-12">
                            <label for="clinicAddress" class="block text-sm font-medium text-muted-color mb-2">Adres</label>
                            <textarea id="clinicAddress" pTextarea class="w-full" formControlName="address" rows="3"></textarea>
                            @if (apiFieldErrors().address) {
                                <small class="text-danger">{{ apiFieldErrors().address }}</small>
                            } @else if (form.controls.address.invalid && form.controls.address.touched) {
                                <small class="text-danger">En fazla {{ addressMax }} karakter.</small>
                            }
                        </div>
                        <div class="col-span-12">
                            <label for="clinicDescription" class="block text-sm font-medium text-muted-color mb-2">Açıklama</label>
                            <textarea id="clinicDescription" pTextarea class="w-full" formControlName="description" rows="4"></textarea>
                            @if (apiFieldErrors().description) {
                                <small class="text-danger">{{ apiFieldErrors().description }}</small>
                            } @else if (form.controls.description.invalid && form.controls.description.touched) {
                                <small class="text-danger">En fazla {{ descriptionMax }} karakter.</small>
                            }
                        </div>
                    </div>
                    <div class="mt-4 mb-0">
                        <button pButton type="submit" [disabled]="form.pristine || saving() || ro.mutationBlocked() || busyDeactivate() || busyActivate()" appReadOnlyReason><i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-save'"></i>Kaydet</button>
                    </div>
                </form>
            </div>

            @if (canUpdateClinic) {
                <app-clinic-working-hours-section [clinicId]="d.id" [reloadKey]="sectionsReloadKey()" />
            }

            @if (canUpdateClinic) {
                <app-clinic-appointment-settings-section [clinicId]="d.id" [reloadKey]="sectionsReloadKey()" />
            }

            @if (canUpdateClinic) {
                <app-clinic-taxpayer-settings-section [clinicId]="d.id" (saved)="returnBanner.recheck()" />
            }
        }
        <p-confirmdialog [style]="{ width: 'min(32.1429rem, 95vw)' }" />
    `
})
export class ClinicDetailPageComponent implements OnInit {
    /** Özet telefon satırı — yalnızca gösterim; form/API değişmez. */
    readonly formatClinicPhoneForDisplay = formatClinicPhoneForDisplay;

    onClinicPhoneBlur(): void {
        const c = this.form.controls.phone;

        c.setValue(formatClinicPhoneForInput(c.value), { emitEvent: false });
    }

    private readonly route = inject(ActivatedRoute);
    private readonly viewportScroller = inject(ViewportScroller);
    /** Adresteki parçaya (ör. "Belge kes"ten gelinen #mukellef-bilgileri) yalnız ilk yüklemede kaydırılır. */
    private fragmentPending = true;
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);
    private readonly clinicsApi = inject(ClinicsService);
    private readonly messages = inject(MessageService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly fb = inject(FormBuilder);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly districtMax = CLINIC_DISTRICT_MAX;
    readonly phoneMax = CLINIC_PHONE_MAX;
    readonly emailMax = CLINIC_EMAIL_MAX;
    readonly addressMax = CLINIC_ADDRESS_MAX;
    readonly descriptionMax = CLINIC_DESCRIPTION_MAX;

    readonly loading = signal(true);
    readonly loadError = signal<string | null>(null);
    readonly detail = signal<ClinicDetailVm | null>(null);

    readonly saving = signal(false);
    readonly busyDeactivate = signal(false);
    readonly busyActivate = signal(false);
    readonly formError = signal<string | null>(null);
    readonly apiFieldErrors = signal<ClinicUpsertFieldErrors>({});

    readonly form = this.fb.nonNullable.group({
        name: ['', [Validators.required, Validators.maxLength(256)]],
        city: ['', [Validators.required, Validators.maxLength(128)]],
        district: ['', [Validators.maxLength(CLINIC_DISTRICT_MAX)]],
        phone: ['', [Validators.maxLength(CLINIC_PHONE_MAX)]],
        email: ['', [Validators.maxLength(CLINIC_EMAIL_MAX), clinicOptionalEmailValidator()]],
        address: ['', [Validators.maxLength(CLINIC_ADDRESS_MAX)]],
        description: ['', [Validators.maxLength(CLINIC_DESCRIPTION_MAX)]]
    });

    /** Reactive form uyarısı: disabled yalnızca `FormGroup` üzerinden. */
    private readonly formEditLockEffect = effect(() => {
        const lock = !this.canUpdateClinic || this.ro.mutationBlocked() || this.saving() || this.busyDeactivate() || this.busyActivate();

        if (lock) {
            if (this.form.enabled) {
                this.form.disable({ emitEvent: false });
            }
        } else if (this.form.disabled) {
            this.form.enable({ emitEvent: false });
        }
    });

    private readonly auth = inject(AuthService);
    readonly canUpdateClinic = this.auth.hasOperationClaim(CLINICS_UPDATE_CLAIM);

    /** Pasife alma/aktifleştirme sonrası çalışma saatleri ve randevu varsayılanları kartları yeniden yüklensin. */
    readonly sectionsReloadKey = signal(0);

    ngOnInit(): void {
        this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((pm) => {
            const id = pm.get('clinicId')?.trim() ?? '';

            if (!id) {
                this.loading.set(false);
                this.loadError.set('Geçersiz klinik.');

                return;
            }

            this.load(id);
        });
    }

    reload(): void {
        const id = this.detail()?.id ?? this.route.snapshot.paramMap.get('clinicId')?.trim();

        if (id) {
            this.load(id);
        }
    }

    /** Kartlar veri gelince çizilir; yönlendiricinin parça kaydırması o an hedefi bulamaz, çizimden sonra yeniden denenir. */
    private scrollToFragmentOnce(): void {
        const fragment = this.route.snapshot.fragment;

        if (!this.fragmentPending || !fragment) {
            return;
        }

        this.fragmentPending = false;
        setTimeout(() => this.viewportScroller.scrollToAnchor(fragment));
    }

    private load(id: string): void {
        this.loading.set(true);
        this.loadError.set(null);
        this.detail.set(null);
        this.formError.set(null);
        this.apiFieldErrors.set({});
        this.clinicsApi.getClinicById(id).subscribe({
            next: (vm) => {
                this.detail.set(vm);
                this.patchFormFromVm(vm);
                this.loading.set(false);
                this.scrollToFragmentOnce();
            },
            error: (e: Error) => {
                this.loadError.set(panelHttpFailureMessage(e, 'Yükleme hatası'));
                this.loading.set(false);
            }
        });
    }

    onSave(): void {
        if (this.ro.mutationBlocked() || !this.canUpdateClinic) {
            return;
        }

        this.formError.set(null);
        this.apiFieldErrors.set({});

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const id = this.detail()?.id ?? this.route.snapshot.paramMap.get('clinicId')?.trim() ?? '';

        if (!id) {
            return;
        }

        this.form.controls.phone.setValue(formatClinicPhoneForInput(this.form.controls.phone.value), {
            emitEvent: false
        });
        const v = this.form.getRawValue() as ClinicUpsertFormValue;

        this.saving.set(true);
        this.clinicsApi.updateClinicFromForm(id, v).subscribe({
            next: (vm) => {
                this.saving.set(false);
                this.detail.set(vm);
                this.patchFormFromVm(vm);
                addTracedToast(this.messages, 'ClinicDetailPage', this.router.url, {
                    severity: 'success',
                    summary: 'Tamam',
                    detail: 'Klinik bilgileri güncellendi.'
                });
            },
            error: (e: unknown) => {
                this.saving.set(false);
                this.handlePutError(e);
            }
        });
    }

    private handlePutError(e: unknown): void {
        if (!(e instanceof HttpErrorResponse)) {
            this.formError.set('Klinik güncellenemedi.');

            return;
        }

        const parsed = parseClinicUpsertHttpError(e);

        if (Object.keys(parsed.fieldErrors).length > 0) {
            this.apiFieldErrors.set(parsed.fieldErrors);

            if (parsed.summaryMessage) {
                this.formError.set(parsed.summaryMessage);
            }

            return;
        }

        this.formError.set(clinicSettingsMutationMessage(e, 'Klinik güncellenemedi.'));
    }

    /** Pasife alma onaysız yapılmaz (H12). */
    confirmDeactivate(): void {
        this.confirmation.confirm({
            header: 'Kliniği pasife al',
            message: 'Klinik pasife alınınca bu klinikte yeni kayıt açılamaz. Kayıtlar silinmez; kliniği sonra yeniden etkinleştirebilirsiniz.',
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Pasife al',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-danger',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () => this.onDeactivate()
        });
    }

    onDeactivate(): void {
        if (this.ro.mutationBlocked() || !this.canUpdateClinic) {
            return;
        }

        const id = this.detail()?.id ?? '';

        if (!id) {
            return;
        }

        this.formError.set(null);
        this.busyDeactivate.set(true);
        this.clinicsApi.deactivateClinic(id).subscribe({
            next: () => {
                this.busyDeactivate.set(false);
                addTracedToast(this.messages, 'ClinicDetailPage', this.router.url, {
                    severity: 'success',
                    summary: 'Tamam',
                    detail: 'Klinik pasife alındı.'
                });
                this.refreshAfterMutation(id);
            },
            error: (e: unknown) => {
                this.busyDeactivate.set(false);
                this.handleDeactivateError(e, id);
            }
        });
    }

    private handleDeactivateError(e: unknown, clinicId: string): void {
        if (e instanceof HttpErrorResponse && isClinicDeactivateAlreadyInactive(e)) {
            this.refreshAfterMutation(clinicId);
            addTracedToast(this.messages, 'ClinicDetailPage', this.router.url, {
                severity: 'info',
                summary: 'Bilgi',
                detail: 'Bu klinik zaten pasif; bilgiler güncellendi.'
            });

            return;
        }

        this.formError.set(e instanceof HttpErrorResponse ? clinicSettingsMutationMessage(e, 'Klinik pasife alınamadı.') : 'Klinik pasife alınamadı.');
    }

    onActivate(): void {
        if (this.ro.mutationBlocked() || !this.canUpdateClinic) {
            return;
        }

        const id = this.detail()?.id ?? '';

        if (!id) {
            return;
        }

        this.formError.set(null);
        this.busyActivate.set(true);
        this.clinicsApi.activateClinic(id).subscribe({
            next: () => {
                this.busyActivate.set(false);
                addTracedToast(this.messages, 'ClinicDetailPage', this.router.url, {
                    severity: 'success',
                    summary: 'Tamam',
                    detail: 'Klinik aktifleştirildi.'
                });
                this.refreshAfterMutation(id);
            },
            error: (e: unknown) => {
                this.busyActivate.set(false);
                this.handleActivateError(e, id);
            }
        });
    }

    private handleActivateError(e: unknown, clinicId: string): void {
        if (e instanceof HttpErrorResponse && isClinicActivateAlreadyActive(e)) {
            this.refreshAfterMutation(clinicId);
            addTracedToast(this.messages, 'ClinicDetailPage', this.router.url, {
                severity: 'info',
                summary: 'Bilgi',
                detail: 'Bu klinik zaten aktif; bilgiler güncellendi.'
            });

            return;
        }

        this.formError.set(e instanceof HttpErrorResponse ? clinicSettingsMutationMessage(e, 'Klinik aktifleştirilemedi.') : 'Klinik aktifleştirilemedi.');
    }

    private patchFormFromVm(vm: ClinicDetailVm): void {
        this.form.patchValue({
            name: vm.name,
            city: vm.city,
            district: vm.district,
            phone: formatClinicPhoneForInput(vm.phone),
            email: vm.email,
            address: vm.address,
            description: vm.description
        });
        // Kayıtlı hâl: Kaydet bir sonraki değişikliğe kadar kapalı kalır, tekrar tekrar basılamaz.
        this.form.markAsPristine();
    }

    private refreshAfterMutation(clinicId: string): void {
        this.clinicsApi.getClinicById(clinicId).subscribe({
            next: (vm) => {
                this.detail.set(vm);
                this.patchFormFromVm(vm);
                this.sectionsReloadKey.update((k) => k + 1);
            },
            error: (err: Error) => {
                this.formError.set(panelHttpFailureMessage(err, 'Liste yenilenemedi.'));
            }
        });
    }
}