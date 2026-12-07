import { Component, effect, inject, input, model, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import type { ExaminationAddendumVm } from '@/app/entities/examination/models/examination-vm.model';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import { REASON_MAX, REASON_MIN, reasonLength } from '@/app/shared/forms/reason-length.validator';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';

export const ADDENDUM_TEXT_MAX = 4000;

/** Metin kırpılmış uzunlukla doğrulanır (boşluk-only metin geçersiz). */
function addendumText(c: { value: unknown }): { addendumText: true } | null {
    const len = typeof c.value === 'string' ? c.value.trim().length : 0;

    return len >= 1 && len <= ADDENDUM_TEXT_MAX ? null : { addendumText: true };
}

/**
 * Kesinleşmiş muayeneye ek not (`Examinations.Addendum`): gerekçe 5–500, metin ≤ 4000. Ek not silinemez/düzenlenemez.
 * Backend'de idempotency yoktur; gönderim sürerken tekrar tıklama ikinci kayıt oluşturmaz (kilit burada).
 * Yetki denetimi çağıran bileşende yapılır.
 */
@Component({
    selector: 'app-examination-addendum-dialog',
    standalone: true,
    imports: [ReactiveFormsModule, DialogModule, DialogUnsavedChangesDirective, DialogFocusReturnDirective, ButtonModule, FormSubmitDirective, FormErrorSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [appUnsavedChanges]="form.dirty" header="Ek not ekle" [modal]="true" [dismissableMask]="!submitting()" [closable]="!submitting()" [style]="{ width: 'min(44.2858rem, 95vw)' }" [(visible)]="visible">
            <p class="mt-0 text-muted-color">Ek not kalıcıdır; eklendikten sonra düzenlenemez veya silinemez. İlk muayene metni değişmez.</p>
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()" id="examination-addendum-form">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12">
                        <label for="ad-reason" class="block text-sm font-medium text-muted-color mb-2">Gerekçe *</label>
                        <textarea id="ad-reason" rows="2" class="w-full p-inputtext p-component" formControlName="reason"></textarea>
                        @if (form.controls.reason.invalid && form.controls.reason.touched) {
                            <small class="text-danger">Gerekçe {{ reasonMin }}–{{ reasonMax }} karakter olmalıdır.</small>
                        }
                    </div>
                    <div class="col-span-12">
                        <label for="ad-text" class="block text-sm font-medium text-muted-color mb-2">Ek not *</label>
                        <textarea id="ad-text" rows="6" class="w-full p-inputtext p-component" formControlName="text"></textarea>
                        <small class="text-muted-color">{{ form.controls.text.value.trim().length }} / {{ textMax }}</small>
                        @if (form.controls.text.invalid && form.controls.text.touched) {
                            <small class="text-danger ml-2">Ek not 1–{{ textMax }} karakter olmalıdır.</small>
                        }
                    </div>
                </div>
                @if (submitError()) {
                    <p class="text-danger mt-3 mb-0" role="alert" data-testid="addendum-error">{{ submitError() }}</p>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="close()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="submit" form="examination-addendum-form" [disabled]="submitting()" data-testid="addendum-submit"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Ek notu kaydet</button>
            </ng-template>
        </p-dialog>
    `
})
export class ExaminationAddendumDialogComponent {
    readonly visible = model(false);
    readonly examinationId = input.required<string>();
    readonly added = output<ExaminationAddendumVm>();

    private readonly fb = inject(FormBuilder);
    private readonly examinationsService = inject(ExaminationsService);

    protected readonly reasonMin = REASON_MIN;
    protected readonly reasonMax = REASON_MAX;
    protected readonly textMax = ADDENDUM_TEXT_MAX;

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);

    readonly form = this.fb.nonNullable.group({
        reason: ['', reasonLength],
        text: ['', [Validators.required, addendumText]]
    });

    constructor() {
        effect(() => {
            if (this.visible()) {
                untracked(() => {
                    this.submitError.set(null);
                    this.form.reset({ reason: '', text: '' });
                });
            }
        });
    }

    close(): void {
        this.visible.set(false);
    }

    onSubmit(): void {
        if (this.submitting()) {
            return;
        }

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        this.submitError.set(null);
        this.submitting.set(true);
        this.examinationsService.addAddendum(this.examinationId(), this.form.getRawValue()).subscribe({
            next: (addendum) => {
                this.submitting.set(false);
                this.visible.set(false);
                this.added.emit(addendum);
            },
            error: (e: unknown) => {
                this.submitting.set(false);
                this.submitError.set(panelHttpFailureMessage(e, 'Ek not kaydedilemedi.'));
            }
        });
    }
}
