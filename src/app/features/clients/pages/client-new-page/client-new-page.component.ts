import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { injectReturnTarget } from '@/app/shared/utils/return-target.utils';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { AuthService } from '@/app/core/auth/auth.service';
import { OWNER_PORTAL_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { ClinicPortalInvitesService } from '@/app/entities/owner-portal/services/owner-portal.service';
import { ClientContactPreferenceFieldsComponent } from '@/app/features/clients/components/client-contact-preference-fields.component';
import { ClientInvoicingFieldsComponent } from '@/app/features/clients/components/client-invoicing-fields.component';
import { mapClientUpsertFormValueToCreateRequest } from '@/app/entities/client/data/client.mapper';
import { type ClientInvoicingFieldKey, createClientInvoicingFormGroup, isClientInvoicingDtoEmpty, mapClientInvoicingFormToDto } from '@/app/entities/client/forms/client-invoicing-form.factory';
import { parseClientInvoicingFieldErrors } from '@/app/entities/client/utils/client-invoicing.utils';
import { createClientUpsertFormGroup, getClientUpsertFormValue } from '@/app/entities/client/forms/client-upsert-form.factory';
import { CLIENT_UPSERT_FORM_FIELDS } from '@/app/entities/client/forms/client-upsert-form.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { type ClientCreateFieldErrors, type ClientCreateFormFieldKey, parseClientCreateHttpError } from '@/app/entities/client/utils/client-create-validation-parse.utils';
import { clientUpsertFieldErrorMessage } from '@/app/entities/client/utils/client-upsert.validation.utils';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { AppTrialLimitNoticeComponent } from '@/app/shared/ui/trial-limit-notice/app-trial-limit-notice.component';
import { trialLimitMessage } from '@/app/shared/utils/api-error.utils';
import { FocusFirstFieldDirective } from '@/app/shared/ui/focus-first-field/focus-first-field.directive';
import { PhoneFormatDirective } from '@/app/shared/forms/phone-format/phone-format.directive';
import type { HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { FormFieldComponent } from '@/app/shared/forms/form-field/form-field.component';

@Component({
    selector: 'app-client-new-page',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, ButtonModule, CheckboxModule, InputTextModule, ClientContactPreferenceFieldsComponent, ClientInvoicingFieldsComponent, AppPageHeaderComponent, AppTrialLimitNoticeComponent, FocusFirstFieldDirective, PhoneFormatDirective, FormFieldComponent, FormSubmitDirective, FormErrorSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header categoryLink="/panel/clients" categoryLinkLabel="Müşteri listesine dön" title="Yeni müşteri" description="Müşteri kaydı oluşturun." />

        <div class="card">
            <form appFormSubmit appFocusFirstField [formGroup]="form" (ngSubmit)="onSubmit()">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <app-form-field class="col-span-12 md:col-span-6" label="Ad soyad" fieldId="fullName" [error]="fieldMessage('fullName')" [required]="true">
                        <input id="fullName" pInputText class="w-full" formControlName="fullName" />
                    </app-form-field>
                    <app-form-field class="col-span-12 md:col-span-6" label="Telefon" fieldId="phone" [error]="fieldMessage('phone')" [required]="true">
                        <input appPhoneFormat id="phone" pInputText class="w-full" formControlName="phone" inputmode="tel" autocomplete="tel" />
                    </app-form-field>
                    <app-form-field class="col-span-12 md:col-span-6" label="E-posta" fieldId="email" [error]="fieldMessage('email')">
                        <input id="email" type="email" pInputText class="w-full" formControlName="email" />
                    </app-form-field>
                    @if (showPortalInvite()) {
                        <!-- E-postanın yanında, form alanıyla aynı iskelet (etiket, denetim satırı, açıklama); kural sunucuda (§4.2, §4.5). -->
                        <div class="col-span-12 md:col-span-6" data-testid="client-new-portal-invite">
                            <span class="block text-sm font-medium text-muted-color mb-2">Hasta sahibi portalı</span>
                            <label for="portalInvite" class="flex items-center gap-2 min-h-[2.3rem] cursor-pointer mb-0">
                                <p-checkbox inputId="portalInvite" [binary]="true" [formControl]="portalInvite" />
                                <span class="text-color">Portal daveti gönder</span>
                            </label>
                            <small class="text-muted-color">Kayıtla birlikte bu adrese davet e-postası gider; müşteri portalda hayvanlarını, randevularını ve aşılarını görür.</small>
                        </div>
                    }
                    <app-form-field class="col-span-12" label="Adres" fieldId="address" [error]="fieldMessage('address')">
                        <textarea id="address" rows="2" class="w-full p-inputtext p-component" formControlName="address"></textarea>
                    </app-form-field>
                    <div class="col-span-12">
                        <app-client-contact-preference-fields [form]="form" />
                    </div>
                    <app-form-field class="col-span-12" label="Not" fieldId="notes" [error]="fieldMessage('notes')" hint="Kliniğin iç notudur; sahip portalında görünmez.">
                        <textarea id="notes" rows="3" class="w-full p-inputtext p-component" formControlName="notes"></textarea>
                    </app-form-field>
                    <div class="col-span-12">
                        <app-client-invoicing-fields [form]="invoicingForm" [open]="invoicingOpen()" [apiErrors]="invoicingApiErrors()" />
                    </div>
                </div>

                @if (submitError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                }
                @if (trialLimitError(); as message) {
                    <div class="mt-4"><app-trial-limit-notice [message]="message" /></div>
                }

                <div class="flex flex-wrap gap-2 mt-4">
                    <button pButton type="submit" [disabled]="submitting()"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ copy.buttonSave }}</button>
                    <button pButton type="button" severity="secondary" (click)="goBack()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>{{ copy.buttonCancel }}</button>
                </div>
            </form>
        </div>
    `
})
export class ClientNewPageComponent implements HasUnsavedChanges {
    readonly copy = PANEL_COPY;

    private readonly fb = inject(FormBuilder);
    private readonly clientsService = inject(ClientsService);
    private readonly router = inject(Router);
    /** İptal: geldiği yer (`returnUrl`, önceki sayfa, bağlamdaki kart), yoksa liste. */
    private readonly returnTarget = injectReturnTarget('/panel/clients');
    private readonly destroyRef = inject(DestroyRef);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    /** Deneme müşteri kotası (`Trial.ClientQuotaExceeded`, 422): sunucu metni + "Aboneliğe geç". */
    readonly trialLimitError = signal<string | null>(null);
    /** Sunucu / ValidationProblemDetails alan mesajları — input altında gösterilir. */
    readonly apiFieldErrors = signal<ClientCreateFieldErrors>({});

    readonly form = createClientUpsertFormGroup(this.fb);
    readonly invoicingForm = createClientInvoicingFormGroup(this.fb);
    readonly invoicingOpen = signal(false);
    readonly invoicingApiErrors = signal<Partial<Record<ClientInvoicingFieldKey, string>>>({});

    /**
     * "Portal daveti gönder" kutusu (2026-12-03 kullanıcı kararı): varsayılan işaretli; yalnız davet yetkisi (`OwnerPortal.Manage`) olan
     * kullanıcıya, kliniğin paketi ve portal ayarı izin veriyorsa (sunucu, §4.5) ve e-posta yazılmışsa görünür. Müşteriye özgü kural
     * (KVKK Ret, bağlı, bekleyen davet) kayıttan sonra davet ucunda uygulanır; yeni kayıtta bekleyen davet yenilenmez (`replacePending: false`).
     */
    readonly portalInvite = new FormControl(true, { nonNullable: true });
    private readonly portalInviteAvailable = signal(false);
    private readonly emailValue = toSignal(this.form.controls.email.valueChanges, { initialValue: this.form.controls.email.value });
    readonly showPortalInvite = computed(() => this.portalInviteAvailable() && !!this.emailValue()?.trim());

    private readonly auth = inject(AuthService);
    private readonly portalInvites = inject(ClinicPortalInvitesService);

    constructor() {
        for (const f of CLIENT_UPSERT_FORM_FIELDS) {
            this.form.controls[f].valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
                const cur = this.apiFieldErrors();

                if (cur[f]) {
                    const next = { ...cur };

                    delete next[f];
                    this.apiFieldErrors.set(next);
                }
            });
        }

        this.loadPortalInviteAvailability();
    }

    private loadPortalInviteAvailability(): void {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId || !this.auth.hasOperationClaim(OWNER_PORTAL_MANAGE_CLAIM)) {
            return;
        }

        this.portalInvites
            .availability(clinicId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (a) => this.portalInviteAvailable.set(a.canInvite),
                error: () => this.portalInviteAvailable.set(false)
            });
    }

    hasUnsavedChanges(): boolean {
        return this.form.dirty || this.invoicingForm.dirty;
    }

    fieldMessage(field: ClientCreateFormFieldKey): string | null {
        const api = this.apiFieldErrors()[field];

        if (api) {
            return api;
        }

        const control = this.form.controls[field];

        if (!control.invalid || !control.touched) {
            return null;
        }

        return clientUpsertFieldErrorMessage(field, control.errors);
    }

    goBack(): void {
        void this.router.navigateByUrl(this.returnTarget.url);
    }

    onSubmit(): void {
        this.submitError.set(null);
        this.trialLimitError.set(null);
        this.apiFieldErrors.set({});
        this.invoicingApiErrors.set({});

        if (this.form.invalid || this.invoicingForm.invalid) {
            this.form.markAllAsTouched();
            this.invoicingForm.markAllAsTouched();

            return;
        }

        // Fatura bölümü hiç doldurulmadıysa gövdeye girmez (isteğe bağlı, ADR-036).
        const invoicing = mapClientInvoicingFormToDto(this.invoicingForm.getRawValue());
        const payload = {
            ...mapClientUpsertFormValueToCreateRequest(getClientUpsertFormValue(this.form)),
            ...(isClientInvoicingDtoEmpty(invoicing) ? {} : { invoicingIdentity: invoicing })
        };

        const sendPortalInvite = this.showPortalInvite() && this.portalInvite.value;

        this.submitting.set(true);
        this.clientsService.createClient(payload).subscribe({
            next: ({ id }) => {
                this.form.markAsPristine();
                this.invoicingForm.markAsPristine();

                if (!sendPortalInvite) {
                    this.submitting.set(false);
                    void this.router.navigate(['/panel/clients', id], { queryParams: { saved: '1' } });

                    return;
                }

                // Müşteri kaydı kalır; davet sonucu kartta söylenir (başarısızsa nedeni "Portal erişimi" kartında).
                const done = (portalInvite: 'sent' | 'failed') => {
                    this.submitting.set(false);
                    void this.router.navigate(['/panel/clients', id], { queryParams: { saved: '1', portalInvite } });
                };

                this.clientsService.sendPortalInvite(id, { replacePending: false }).subscribe({
                    next: () => done('sent'),
                    error: () => done('failed')
                });
            },
            error: (e: unknown) => {
                this.submitting.set(false);
                this.trialLimitError.set(trialLimitMessage(e));

                if (this.trialLimitError()) {
                    return;
                }

                if (e instanceof HttpErrorResponse) {
                    const parsed = parseClientCreateHttpError(e);
                    const invoicingErrors = parseClientInvoicingFieldErrors(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.invoicingApiErrors.set(invoicingErrors);
                    this.invoicingOpen.set(this.invoicingOpen() || Object.keys(invoicingErrors).length > 0);
                    this.submitError.set(parsed.summaryMessage);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt sırasında hata oluştu.');
            }
        });
    }
}
