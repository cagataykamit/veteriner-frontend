import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, output, signal, model, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { tap } from 'rxjs';
import { mapPetUpsertFormToCreateRequest } from '@/app/entities/pet/data/pet.mapper';
import { createPetUpsertFormGroup, getPetUpsertFormValue, type PetUpsertFormGroup } from '@/app/entities/pet/forms/pet-upsert-form.factory';
import { BreedsService } from '@/app/entities/breed/services/breeds.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { SpeciesService } from '@/app/entities/species/services/species.service';
import { createSpeciesByName } from '@/app/entities/species/utils/species-inline-create.utils';
import { type InlineCreateConfig, InlineCreateDirective } from '@/app/shared/forms/inline-create/inline-create.directive';
import { InlineCreateOptionComponent } from '@/app/shared/forms/inline-create/inline-create-option.component';
import { type PetCreateFieldErrors, type PetCreateFormFieldKey, parsePetCreateHttpError } from '@/app/entities/pet/utils/pet-create-validation-parse.utils';
import { PET_GENDER_FORM_OPTIONS } from '@/app/entities/pet/utils/pet-status.utils';
import { trimClientIdControlValue, type SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { messageFromHttpError, trialLimitMessage } from '@/app/shared/utils/api-error.utils';
import { AppTrialLimitNoticeComponent } from '@/app/shared/ui/trial-limit-notice/app-trial-limit-notice.component';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { QuickBreedDialogComponent } from '@/app/entities/breed/components/quick-breed-dialog.component';
import { AuthService } from '@/app/core/auth/auth.service';
import { BREEDS_CREATE_CLAIM, SPECIES_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';

/**
 * Seçili müşteri için tam sayfa ayrılmadan hayvan oluşturma (`mapPetUpsertFormToCreateRequest` ile aynı write hattı).
 */
@Component({
    selector: 'app-quick-pet-dialog',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, DialogModule, DialogUnsavedChangesDirective, DialogFocusReturnDirective, ButtonModule, InputTextModule, SelectModule, QuickBreedDialogComponent, AppTrialLimitNoticeComponent, InlineCreateDirective, InlineCreateOptionComponent, FormSubmitDirective, FormErrorSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [appUnsavedChanges]="form.dirty" header="Yeni hasta" [modal]="true" [dismissableMask]="true" [style]="{ width: 'min(560px, 95vw)' }" [contentStyle]="{ overflow: 'visible' }" [(visible)]="visible" (onShow)="onDialogShow()">
            @if (selectionError()) {
                <p class="text-danger mt-0 mb-3" role="alert">{{ selectionError() }}</p>
            }
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()" id="quick-pet-form">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 md:col-span-6">
                        <label for="qp-name" class="block text-sm font-medium text-muted-color mb-2">Hasta adı *</label>
                        <input id="qp-name" pInputText class="w-full" formControlName="name" />
                        @if (apiFieldErrors().name) {
                            <small class="text-danger">{{ apiFieldErrors().name }}</small>
                        } @else if (form.controls.name.invalid && form.controls.name.touched) {
                            <small class="text-danger">Hasta adı zorunludur.</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="qp-speciesId" class="block text-sm font-medium text-muted-color mb-2">Tür *</label>
                        <p-select
                            inputId="qp-speciesId"
                            formControlName="speciesId"
                            [options]="speciesOptions()"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Tür seçin"
                            class="w-full"
                            [loading]="loadingSpecies()"
                            [showClear]="true"
                            [filter]="true"
                            filterBy="label"
                            filterPlaceholder="Ara…"
                            [appInlineCreate]="speciesCreate()"
                            appendTo="body"
                        >
                            <ng-template #emptyfilter><app-inline-create-option /></ng-template>
                        </p-select>
                        @if (apiFieldErrors().speciesId) {
                            <small class="text-danger">{{ apiFieldErrors().speciesId }}</small>
                        } @else if (form.controls.speciesId.invalid && form.controls.speciesId.touched) {
                            <small class="text-danger">Tür seçimi zorunludur.</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <!-- "Yeni ırk" etiket satırında: tür seçilince alan uzamaz, Kaydet aşağı kaymaz (süreç denetimi 3). -->
                        <div class="flex items-center justify-between gap-2 mb-2">
                            <label for="qp-breedId" class="block text-sm font-medium text-muted-color">Irk</label>
                            @if (hasSpeciesForQuickBreed() && canShowQuickBreedButton()) {
                                <button pButton type="button" [text]="true" size="small" class="p-0 text-sm" (click)="quickBreedOpen.set(true)" data-testid="quick-pet-new-breed">
                                    <i class="p-button-icon pi pi-plus"></i>Yeni ırk
                                </button>
                            }
                        </div>
                        <p-select
                            inputId="qp-breedId"
                            formControlName="breedId"
                            [options]="breedOptions()"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Irk seçin"
                            class="w-full"
                            [loading]="loadingBreeds()"
                            [showClear]="true"
                            [filter]="true"
                            filterBy="label"
                            filterPlaceholder="Ara…"
                            appendTo="body"
                        />
                        @if (apiFieldErrors().breedId) {
                            <small class="text-danger">{{ apiFieldErrors().breedId }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="qp-gender" class="block text-sm font-medium text-muted-color mb-2">Cinsiyet</label>
                        <p-select inputId="qp-gender" formControlName="gender" [options]="genderOptions" optionLabel="label" optionValue="value" placeholder="Seçin" class="w-full" [showClear]="true" appendTo="body" />
                        @if (apiFieldErrors().gender) {
                            <small class="text-danger">{{ apiFieldErrors().gender }}</small>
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
                <button pButton type="submit" form="quick-pet-form" [disabled]="submitting() || !ownerClientIdTrimmed()"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
            </ng-template>
        </p-dialog>

        <app-quick-breed-dialog [(visible)]="quickBreedOpen" [speciesId]="quickBreedSpeciesId()" [speciesLabel]="quickBreedSpeciesLabelForDialog()" (breedCreated)="onQuickBreedCreated($event)" />
    `
})
export class QuickPetDialogComponent {
    /** Dialog açıldığında seçili müşteri kimliği (boşsa kayıt engellenir). */
    readonly ownerClientId = input<string>('');
    /** Aramada bulunamayan hasta adı; açılışta ad alanına yazılır (APPT-018/019). */
    readonly initialName = input('');

    readonly visible = model(false);
    readonly petCreated = output<string>();

    private readonly fb = inject(FormBuilder);
    private readonly petsService = inject(PetsService);
    private readonly speciesService = inject(SpeciesService);
    private readonly breedsService = inject(BreedsService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    /** Irk oluşturma yetkisi yoksa (ya da salt okunurda) "Bu tür için yeni ırk" görünmez; basıp hata almasın (H19). */
    readonly canShowQuickBreedButton = (): boolean => this.auth.hasOperationClaim(BREEDS_CREATE_CLAIM) && !this.ro.mutationBlocked();
    /** Aranan tür yoksa adıyla eklenir ve seçilir (O1). */
    readonly speciesCreate = computed<InlineCreateConfig>(() => ({
        canCreate: this.auth.hasOperationClaim(SPECIES_CREATE_CLAIM) && !this.ro.mutationBlocked(),
        create: (name) => createSpeciesByName(this.speciesService, name).pipe(tap((id) => this.speciesOptions.update((o) => [...o, { value: id, label: name.trim() }])))
    }));

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    /** Deneme hasta kotası (`Trial.PetQuotaExceeded`, 422): sunucu metni + "Aboneliğe geç". */
    readonly trialLimitError = signal<string | null>(null);
    readonly selectionError = signal<string | null>(null);
    readonly loadingSpecies = signal(false);
    readonly loadingBreeds = signal(false);
    readonly speciesOptions = signal<SelectOption[]>([]);
    readonly breedOptions = signal<SelectOption[]>([]);
    readonly apiFieldErrors = signal<PetCreateFieldErrors>({});

    readonly quickBreedOpen = signal(false);

    readonly genderOptions = [...PET_GENDER_FORM_OPTIONS];

    readonly form: PetUpsertFormGroup = createPetUpsertFormGroup(this.fb);

    constructor() {
        const fields: PetCreateFormFieldKey[] = ['clientId', 'name', 'speciesId', 'breedId', 'gender', 'birthDate', 'colorId', 'weightStr', 'notes'];

        for (const f of fields) {
            const control = this.form.controls[f] as AbstractControl;

            control.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
                const cur = this.apiFieldErrors();

                if (cur[f]) {
                    const next = { ...cur };

                    delete next[f];
                    this.apiFieldErrors.set(next);
                }
            });
        }

        this.form.controls.speciesId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((speciesId) => {
            this.form.controls.breedId.setValue('');
            this.breedOptions.set([]);

            if (speciesId === null || speciesId === undefined) {
                this.form.controls.speciesId.setValue('', { emitEvent: false });
            }

            const sid = trimClientIdControlValue(this.form.controls.speciesId.value);

            if (!sid) {
                this.syncBreedIdDisabledState();

                return;
            }

            this.loadBreedsForSpecies(sid);
        });
    }

    onDialogShow(): void {
        this.quickBreedOpen.set(false);
        this.submitError.set(null);
        this.trialLimitError.set(null);
        this.selectionError.set(null);
        this.apiFieldErrors.set({});
        this.form.reset({
            clientId: this.ownerClientId().trim(),
            name: this.initialName().trim(),
            speciesId: '',
            breedId: '',
            gender: '',
            birthDate: '',
            colorId: '',
            patternId: '',
            weightStr: '',
            notes: ''
        });
        this.breedOptions.set([]);
        this.syncBreedIdDisabledState();

        if (!this.speciesOptions().length) {
            this.loadSpecies();
        }
    }

    close(): void {
        this.visible.set(false);
    }

    ownerClientIdTrimmed(): string {
        return trimClientIdControlValue(this.ownerClientId());
    }

    hasSpeciesForQuickBreed(): boolean {
        return !!trimClientIdControlValue(this.form.controls.speciesId.value);
    }

    quickBreedSpeciesId(): string {
        return trimClientIdControlValue(this.form.controls.speciesId.value);
    }

    quickBreedSpeciesLabelForDialog(): string {
        const id = trimClientIdControlValue(this.form.controls.speciesId.value);

        if (!id) {
            return '';
        }

        const opt = this.speciesOptions().find((o) => o.value === id);

        return opt ? `Tür: ${opt.label}` : '';
    }

    onQuickBreedCreated(breedId: string): void {
        const sid = trimClientIdControlValue(this.form.controls.speciesId.value);
        const bid = breedId.trim();

        if (!sid || !bid) {
            return;
        }

        this.loadBreedsForSpecies(sid, bid);
    }

    onSubmit(): void {
        this.submitError.set(null);
        this.trialLimitError.set(null);
        this.apiFieldErrors.set({});
        const cid = this.ownerClientIdTrimmed();

        if (!cid) {
            this.submitError.set('Önce müşteri seçin.');

            return;
        }

        this.form.controls.clientId.setValue(cid, { emitEvent: false });

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const payload = mapPetUpsertFormToCreateRequest(getPetUpsertFormValue(this.form), this.breedOptions());

        this.submitting.set(true);
        this.petsService.createPet(payload).subscribe({
            next: ({ id }) => {
                this.submitting.set(false);
                this.visible.set(false);
                this.petCreated.emit(id);
            },
            error: (e: unknown) => {
                this.submitting.set(false);
                this.trialLimitError.set(trialLimitMessage(e));

                if (this.trialLimitError()) {
                    return;
                }

                if (e instanceof HttpErrorResponse) {
                    const parsed = parsePetCreateHttpError(e);

                    this.apiFieldErrors.set(parsed.fieldErrors);
                    this.submitError.set(parsed.summaryMessage);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt sırasında hata oluştu.');
            }
        });
    }

    private loadSpecies(): void {
        this.loadingSpecies.set(true);
        this.selectionError.set(null);
        this.speciesService.getSpeciesList({ activeOnly: true }).subscribe({
            next: (items) => {
                this.speciesOptions.set(
                    items.map((x) => ({
                        value: x.id,
                        label: x.name
                    }))
                );
                this.loadingSpecies.set(false);
            },
            error: (e: unknown) => {
                this.selectionError.set(this.mapLoadError(e, 'Tür listesi yüklenemedi.'));
                this.loadingSpecies.set(false);
            }
        });
    }

    private loadBreedsForSpecies(speciesId: string, selectBreedId?: string): void {
        this.loadingBreeds.set(true);
        this.syncBreedIdDisabledState();
        this.selectionError.set(null);
        this.breedsService.getBreedList({ activeOnly: true, speciesId }).subscribe({
            next: (items) => {
                this.breedOptions.set(
                    items.map((x) => ({
                        value: x.id,
                        label: x.name
                    }))
                );
                const want = selectBreedId?.trim();

                if (want) {
                    const exists = items.some((x) => x.id === want);

                    if (exists) {
                        this.form.controls.breedId.setValue(want, { emitEvent: true });
                    }
                }

                this.loadingBreeds.set(false);
                this.syncBreedIdDisabledState();
            },
            error: (e: unknown) => {
                this.selectionError.set(this.mapLoadError(e, 'Irk listesi yüklenemedi.'));
                this.loadingBreeds.set(false);
                this.syncBreedIdDisabledState();
            }
        });
    }

    private syncBreedIdDisabledState(): void {
        const sid = trimClientIdControlValue(this.form.controls.speciesId.value);
        const shouldDisable = !sid || this.loadingBreeds();
        const control = this.form.controls.breedId;

        if (shouldDisable) {
            control.disable({ emitEvent: false });

            return;
        }

        control.enable({ emitEvent: false });
    }

    private mapLoadError(e: unknown, fallback: string): string {
        if (e instanceof HttpErrorResponse) {
            return messageFromHttpError(e, fallback);
        }

        return e instanceof Error ? e.message : fallback;
    }
}
