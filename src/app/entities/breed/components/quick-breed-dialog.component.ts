import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, output, signal, model, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import type { BreedUpsertRequest } from '@/app/entities/breed/models/breed-upsert.model';
import { BreedsService } from '@/app/entities/breed/services/breeds.service';
import { type BreedUpsertFieldErrors, parseBreedUpsertHttpError } from '@/app/entities/breed/utils/breed-upsert-validation-parse.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { trimClientIdControlValue } from '@/app/shared/forms/client-pet-selection.utils';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { InputTextModule } from 'primeng/inputtext';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';

/**
 * Hayvan quick-create içinde, seçili türe yeni ırk eklemek (POST gövdesi: speciesId + name).
 */
@Component({
    selector: 'app-quick-breed-dialog',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, DialogModule, DialogUnsavedChangesDirective, DialogFocusReturnDirective, ButtonModule, InputTextModule, FormSubmitDirective, FormErrorSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [appUnsavedChanges]="form.dirty" header="Yeni ırk" [modal]="true" [dismissableMask]="true" [style]="{ width: 'min(31.4286rem, 95vw)' }" [contentStyle]="{ overflow: 'visible' }" [(visible)]="visible" (onShow)="onShow()">
            @if (ro.mutationBlocked()) {
                <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-3" role="status">İşletme salt okunur moddadır; ırk oluşturulamaz.</p>
            }
            @if (speciesLabel().trim()) {
                <p class="text-sm text-muted-color mt-0 mb-3">{{ speciesLabel() }}</p>
            }
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()" id="quick-breed-form">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12">
                        <label for="qb-name" class="block text-sm font-medium text-muted-color mb-2">Irk adı *</label>
                        <input id="qb-name" pInputText class="w-full" formControlName="name" />
                        @if (apiFieldErrors().name) {
                            <small class="text-danger">{{ apiFieldErrors().name }}</small>
                        } @else if (form.controls.name.invalid && form.controls.name.touched) {
                            @if (form.controls.name.hasError('required')) {
                                <small class="text-danger">Ad zorunludur.</small>
                            } @else if (form.controls.name.hasError('maxlength')) {
                                <small class="text-danger">Ad en fazla 128 karakter olabilir.</small>
                            }
                        }
                    </div>
                </div>
                @if (submitError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ submitError() }}</p>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="close()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="submit" form="quick-breed-form" [disabled]="submitting() || !speciesIdContext() || ro.mutationBlocked()"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
            </ng-template>
        </p-dialog>
    `
})
export class QuickBreedDialogComponent {
    /** Seçili tür kimliği (quick-pet formundan). */
    readonly speciesId = input<string>('');
    /** Gösterim: "Tür: Köpek" vb. */
    readonly speciesLabel = input<string>('');

    readonly visible = model(false);
    readonly breedCreated = output<string>();

    private readonly fb = inject(FormBuilder);
    private readonly breedsService = inject(BreedsService);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly apiFieldErrors = signal<BreedUpsertFieldErrors>({});

    readonly form = this.fb.nonNullable.group({
        name: ['', [Validators.required, Validators.maxLength(128)]]
    });

    constructor() {
        this.form.controls.name.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
            const cur = this.apiFieldErrors();

            if (cur.name) {
                const next = { ...cur };

                delete next.name;
                this.apiFieldErrors.set(next);
            }
        });
    }

    speciesIdContext(): string {
        return trimClientIdControlValue(this.speciesId());
    }

    onShow(): void {
        this.submitError.set(null);
        this.apiFieldErrors.set({});
        this.form.reset({
            name: ''
        });
    }

    close(): void {
        this.visible.set(false);
    }

    onSubmit(): void {
        if (this.ro.mutationBlocked()) {
            return;
        }

        this.submitError.set(null);
        this.apiFieldErrors.set({});
        const sid = this.speciesIdContext();

        if (!sid) {
            this.submitError.set('Tür seçili değil.');

            return;
        }

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const v = this.form.getRawValue();
        const payload: BreedUpsertRequest = {
            speciesId: sid,
            name: v.name.trim()
        };

        this.submitting.set(true);
        this.breedsService.createBreed(payload).subscribe({
            next: ({ id }) => {
                this.submitting.set(false);
                this.visible.set(false);
                this.breedCreated.emit(id);
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    const parsed = parseBreedUpsertHttpError(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.submitError.set(parsed.summaryMessage);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt sırasında hata oluştu.');
            }
        });
    }
}
