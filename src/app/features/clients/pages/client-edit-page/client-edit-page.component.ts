import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, Component, DestroyRef, ElementRef, inject, Injector, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { ClientContactPreferenceFieldsComponent } from '@/app/features/clients/components/client-contact-preference-fields.component';
import { ClientInvoicingFieldsComponent } from '@/app/features/clients/components/client-invoicing-fields.component';
import { mapClientUpsertFormValueToCreateRequest } from '@/app/entities/client/data/client.mapper';
import { type ClientInvoicingFieldKey, createClientInvoicingFormGroup, isClientInvoicingDtoEmpty, mapClientInvoicingDtoToFormValue, mapClientInvoicingFormToDto } from '@/app/entities/client/forms/client-invoicing-form.factory';
import { parseClientInvoicingFieldErrors } from '@/app/entities/client/utils/client-invoicing.utils';
import { createClientUpsertFormGroup, getClientUpsertFormValue } from '@/app/entities/client/forms/client-upsert-form.factory';
import { CLIENT_UPSERT_FORM_FIELDS } from '@/app/entities/client/forms/client-upsert-form.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { type ClientCreateFieldErrors, type ClientCreateFormFieldKey, parseClientCreateHttpError } from '@/app/entities/client/utils/client-create-validation-parse.utils';
import { clientUpsertFieldErrorMessage } from '@/app/entities/client/utils/client-upsert.validation.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { PhoneFormatDirective } from '@/app/shared/forms/phone-format/phone-format.directive';
import type { HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { FormFieldComponent } from '@/app/shared/forms/form-field/form-field.component';
import { revealSection } from '@/app/shared/utils/reveal-section.utils';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

/** Kimlik kartı rozetinden `?focus=` ile gelinebilen tercih alanları (2026-12-03). */
const REVEALABLE_FIELDS: readonly string[] = ['remindersOptedOut', 'whatsAppRemindersAllowed'];

@Component({
    selector: 'app-client-edit-page',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, ButtonModule, InputTextModule, ClientContactPreferenceFieldsComponent, ClientInvoicingFieldsComponent, AppPageHeaderComponent, AppLoadingStateComponent, AppErrorStateComponent, PhoneFormatDirective, FormFieldComponent, FormSubmitDirective, FormErrorSummaryComponent, ReadOnlyReasonDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (loading()) {
            <app-loading-state message="Müşteri bilgileri yükleniyor…" />
        } @else if (loadError()) {
            <div class="card">
                <app-error-state [detail]="loadError()!" [showRetry]="!!currentId()" (retry)="reload()" />
            </div>
        } @else {
            <app-page-header categoryLink="/panel/clients" categoryLinkLabel="Müşteri listesine dön" title="Müşteriyi düzenle" description="Müşteri kaydını güncelleyin." />

            <div class="card">
                @if (ro.mutationBlocked()) {
                    <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-4" role="status">İşletme salt okunur moddadır; müşteri kaydı güncellenemez.</p>
                }
                <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()">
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
                        <app-form-field class="col-span-12" label="Adres" fieldId="address" [error]="fieldMessage('address')">
                            <textarea id="address" rows="2" class="w-full p-inputtext p-component" formControlName="address"></textarea>
                        </app-form-field>
                        <div class="col-span-12">
                            <app-client-contact-preference-fields [form]="form" />
                        </div>
                        <app-form-field class="col-span-12" label="Not" fieldId="notes" [error]="fieldMessage('notes')" hint="Kliniğin iç notudur; sahip portalında görünmez.">
                            <textarea id="notes" rows="3" class="w-full p-inputtext p-component" formControlName="notes"></textarea>
                        </app-form-field>
                        @if (invoicingLoaded()) {
                            <div class="col-span-12">
                                <app-client-invoicing-fields [form]="invoicingForm" [open]="invoicingOpen()" [apiErrors]="invoicingApiErrors()" />
                            </div>
                        }
                    </div>

                    @if (submitError()) {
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
export class ClientEditPageComponent implements OnInit, HasUnsavedChanges {
    readonly copy = PANEL_COPY;

    private readonly fb = inject(FormBuilder);
    private readonly clientsService = inject(ClientsService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly injector = inject(Injector);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly loading = signal(false);
    readonly loadError = signal<string | null>(null);
    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly apiFieldErrors = signal<ClientCreateFieldErrors>({});
    readonly currentId = signal<string | null>(null);

    readonly form = createClientUpsertFormGroup(this.fb);
    readonly invoicingForm = createClientInvoicingFormGroup(this.fb);
    /** Tam değerler (`Clients.Update`) yüklendiyse bölüm gösterilir ve gövdeye girer; yüklenmezse sunucudaki değere dokunulmaz. */
    readonly invoicingLoaded = signal(false);
    readonly invoicingOpen = signal(false);
    readonly invoicingApiErrors = signal<Partial<Record<ClientInvoicingFieldKey, string>>>({});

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
    }

    ngOnInit(): void {
        const id = this.route.snapshot.paramMap.get('id');

        if (!id) {
            this.loadError.set('Geçersiz müşteri.');

            return;
        }

        this.currentId.set(id);
        this.reload();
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

    reload(): void {
        const id = this.currentId();

        if (!id) {
            return;
        }

        this.loading.set(true);
        this.loadError.set(null);
        this.clientsService.getClientById(id).subscribe({
            next: (client) => {
                this.form.patchValue({
                    fullName: client.fullName === '—' ? '' : client.fullName,
                    // Sunucu rakam dizisi saklar (905…); formda okunur biçim gösterilir, gönderimde sunucu yeniden normalize eder.
                    phone: client.phone === '—' ? '' : formatClientPhoneForDisplay(client.phone),
                    email: client.email === '—' ? '' : client.email,
                    address: client.address === '—' ? '' : client.address,
                    preferredContactChannel: client.preferredContactChannel,
                    remindersOptedOut: client.remindersOptedOut,
                    whatsAppRemindersAllowed: client.whatsAppConsent?.allowed === true,
                    notes: client.notes ?? ''
                });
                this.loading.set(false);
                this.loadInvoicing(id);
                this.revealRequestedField();
            },
            error: (e: unknown) => {
                this.loadError.set(panelHttpFailureMessage(e, 'Müşteri bilgileri yüklenemedi.'));
                this.loading.set(false);
            }
        });
    }

    /**
     * Kimlik kartındaki hatırlatma / WhatsApp rozetinden gelindiyse (`?focus=`, 2026-12-03) form çizildikten sonra alan ortaya kaydırılır,
     * kısa süre vurgulanır ve kutu odaklanır.
     */
    private revealRequestedField(): void {
        const field = this.route.snapshot.queryParamMap.get('focus');

        if (!field || !REVEALABLE_FIELDS.includes(field)) {
            return;
        }

        afterNextRender(
            () => {
                const wrapper = this.host.nativeElement.querySelector<HTMLElement>(`[data-field="${field}"]`);

                if (wrapper) {
                    revealSection(wrapper, wrapper.querySelector<HTMLElement>(`#${field}`));
                }
            },
            { injector: this.injector }
        );
    }

    private loadInvoicing(id: string): void {
        this.invoicingLoaded.set(false);
        this.clientsService.getInvoicingIdentity(id).subscribe({
            next: (dto) => {
                this.invoicingForm.reset(mapClientInvoicingDtoToFormValue(dto), { emitEvent: false });
                this.invoicingOpen.set(!isClientInvoicingDtoEmpty(dto));
                this.invoicingLoaded.set(true);
            },
            error: () => this.invoicingLoaded.set(false)
        });
    }

    onSubmit(): void {
        if (this.ro.mutationBlocked()) {
            return;
        }

        this.submitError.set(null);
        this.apiFieldErrors.set({});
        this.invoicingApiErrors.set({});

        if (this.form.invalid || this.invoicingForm.invalid || !this.currentId()) {
            this.form.markAllAsTouched();
            this.invoicingForm.markAllAsTouched();

            return;
        }

        const payload = {
            ...mapClientUpsertFormValueToCreateRequest(getClientUpsertFormValue(this.form)),
            ...(this.invoicingLoaded() ? { invoicingIdentity: mapClientInvoicingFormToDto(this.invoicingForm.getRawValue()) } : {})
        };

        this.submitting.set(true);
        this.clientsService.updateClient(this.currentId()!, payload).subscribe({
            next: () => {
                this.submitting.set(false);
                this.form.markAsPristine();
                this.invoicingForm.markAsPristine();
                void this.router.navigate(['/panel/clients', this.currentId()!], { queryParams: { saved: '1' } });
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    const parsed = parseClientCreateHttpError(e);
                    const invoicingErrors = parseClientInvoicingFieldErrors(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.invoicingApiErrors.set(invoicingErrors);
                    this.invoicingOpen.set(this.invoicingOpen() || Object.keys(invoicingErrors).length > 0);
                    this.submitError.set(parsed.summaryMessage);

                    return;
                }

                this.submitError.set(panelHttpFailureMessage(e, 'Kayıt sırasında hata oluştu.'));
            }
        });
    }

    goDetail(): void {
        if (!this.currentId()) {
            return;
        }

        void this.router.navigate(['/panel/clients', this.currentId()!]);
    }
}
