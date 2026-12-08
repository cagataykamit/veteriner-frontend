import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, input, output, signal, model, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { mapClientUpsertFormValueToCreateRequest } from '@/app/entities/client/data/client.mapper';
import { createClientUpsertFormGroup, getClientUpsertFormValue } from '@/app/entities/client/forms/client-upsert-form.factory';
import { CLIENT_UPSERT_FORM_FIELDS } from '@/app/entities/client/forms/client-upsert-form.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { type ClientCreateFieldErrors, type ClientCreateFormFieldKey, parseClientCreateHttpError } from '@/app/entities/client/utils/client-create-validation-parse.utils';
import { clientUpsertFieldErrorMessage } from '@/app/entities/client/utils/client-upsert.validation.utils';
import { quickClientPrefill } from '@/app/entities/client/utils/quick-client-prefill.utils';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { InputTextModule } from 'primeng/inputtext';
import { AppTrialLimitNoticeComponent } from '@/app/shared/ui/trial-limit-notice/app-trial-limit-notice.component';
import { trialLimitMessage } from '@/app/shared/utils/api-error.utils';
import { PhoneFormatDirective } from '@/app/shared/forms/phone-format/phone-format.directive';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';

/**
 * Randevu / muayene formlarında tam sayfa ayrılmadan müşteri oluşturma (create contract ile aynı).
 * Bir şey yazıldıysa dışarı tıklama diyaloğu kapatmaz (yazılan kaybolmasın); İptal ve çarpı kapatır.
 */
@Component({
    selector: 'app-quick-client-dialog',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, DialogModule, DialogUnsavedChangesDirective, DialogFocusReturnDirective, ButtonModule, InputTextModule, AppTrialLimitNoticeComponent, PhoneFormatDirective, FormSubmitDirective, FormErrorSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [appUnsavedChanges]="form.dirty" header="Yeni müşteri ekle" [modal]="true" [dismissableMask]="true" [style]="{ width: 'min(37.1429rem, 95vw)' }" [(visible)]="visible" (onShow)="onShow()">
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()" id="quick-client-form">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 md:col-span-6">
                        <label for="qc-fullName" class="block text-sm font-medium text-muted-color mb-2">Ad soyad *</label>
                        <input id="qc-fullName" pInputText class="w-full" formControlName="fullName" />
                        @if (fieldMessage('fullName'); as msg) {
                            <small class="text-danger">{{ msg }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="qc-phone" class="block text-sm font-medium text-muted-color mb-2">Telefon *</label>
                        <input appPhoneFormat id="qc-phone" pInputText class="w-full" formControlName="phone" inputmode="tel" autocomplete="tel" />
                        @if (fieldMessage('phone'); as msg) {
                            <small class="text-danger">{{ msg }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="qc-email" class="block text-sm font-medium text-muted-color mb-2">E-posta</label>
                        <input id="qc-email" type="email" pInputText class="w-full" formControlName="email" />
                        @if (fieldMessage('email'); as msg) {
                            <small class="text-danger">{{ msg }}</small>
                        }
                    </div>
                    <div class="col-span-12">
                        <label for="qc-address" class="block text-sm font-medium text-muted-color mb-2">Adres</label>
                        <textarea id="qc-address" rows="2" class="w-full p-inputtext p-component" formControlName="address"></textarea>
                        @if (fieldMessage('address'); as msg) {
                            <small class="text-danger">{{ msg }}</small>
                        }
                    </div>
                </div>
                @if (submitError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ submitError() }}</p>
                }
                @if (trialLimitError(); as message) {
                    <div class="mt-3"><app-trial-limit-notice [message]="message" /></div>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="close()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="submit" form="quick-client-form" [disabled]="submitting()"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Müşteriyi kaydet</button>
            </ng-template>
        </p-dialog>
    `
})
export class QuickClientDialogComponent {
    readonly visible = model(false);
    /** Aramada bulunamayan metin; açılışta ad veya telefon alanına yazılır (APPT-017/019). */
    readonly initialText = input('');
    readonly clientCreated = output<string>();

    private readonly fb = inject(FormBuilder);
    private readonly clientsService = inject(ClientsService);
    private readonly destroyRef = inject(DestroyRef);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    /** Deneme müşteri kotası (`Trial.ClientQuotaExceeded`, 422): sunucu metni + "Aboneliğe geç". */
    readonly trialLimitError = signal<string | null>(null);
    readonly apiFieldErrors = signal<ClientCreateFieldErrors>({});

    readonly form = createClientUpsertFormGroup(this.fb);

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

    onShow(): void {
        this.submitError.set(null);
        this.trialLimitError.set(null);
        this.apiFieldErrors.set({});
        this.form.reset({
            ...quickClientPrefill(this.initialText()),
            email: '',
            address: ''
        });
    }

    close(): void {
        this.visible.set(false);
    }

    onSubmit(): void {
        this.submitError.set(null);
        this.trialLimitError.set(null);
        this.apiFieldErrors.set({});

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const payload = mapClientUpsertFormValueToCreateRequest(getClientUpsertFormValue(this.form));

        this.submitting.set(true);
        this.clientsService.createClient(payload).subscribe({
            next: ({ id }) => {
                this.submitting.set(false);
                this.visible.set(false);
                this.clientCreated.emit(id);
            },
            error: (e: unknown) => {
                this.submitting.set(false);
                this.trialLimitError.set(trialLimitMessage(e));

                if (this.trialLimitError()) {
                    return;
                }

                if (e instanceof HttpErrorResponse) {
                    const parsed = parseClientCreateHttpError(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.submitError.set(parsed.summaryMessage);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt sırasında hata oluştu.');
            }
        });
    }
}
