import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, OnInit, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { tap } from 'rxjs';
import { BreedsService } from '@/app/entities/breed/services/breeds.service';
import { PET_GENDER_FORM_OPTIONS, PET_NEUTERED_FORM_OPTIONS, PET_NEUTERED_UNKNOWN_LABEL } from '@/app/entities/pet/utils/pet-status.utils';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { DATE_INPUT_MIN } from '@/app/shared/utils/date-input-validation.utils';
import { AuthService } from '@/app/core/auth/auth.service';
import { SPECIES_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { mapQuickRegisterFormsToRequest } from '@/app/entities/client/data/client.mapper';
import { createClientUpsertFormGroup } from '@/app/entities/client/forms/client-upsert-form.factory';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { parseClientCreateHttpError, type ClientCreateFieldErrors } from '@/app/entities/client/utils/client-create-validation-parse.utils';
import { clientUpsertFieldErrorMessage } from '@/app/entities/client/utils/client-upsert.validation.utils';
import { mapPetUpsertFormToCreateRequest } from '@/app/entities/pet/data/pet.mapper';
import { createPetUpsertFormGroup, getPetUpsertFormValue } from '@/app/entities/pet/forms/pet-upsert-form.factory';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { parsePetCreateHttpError } from '@/app/entities/pet/utils/pet-create-validation-parse.utils';
import { SpeciesService } from '@/app/entities/species/services/species.service';
import { createSpeciesByName } from '@/app/entities/species/utils/species-inline-create.utils';
import { type InlineCreateConfig, InlineCreateDirective } from '@/app/shared/forms/inline-create/inline-create.directive';
import { InlineCreateOptionComponent } from '@/app/shared/forms/inline-create/inline-create-option.component';
import type { PetSuggestion } from '@/app/entities/visit/models/visit-vm.model';
import { splitSearchTermForRegistration } from '@/app/entities/visit/utils/visit-registration.utils';
import type { SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { AppTrialLimitNoticeComponent } from '@/app/shared/ui/trial-limit-notice/app-trial-limit-notice.component';
import { panelHttpFailureMessage, problemCodeFromHttpError, trialLimitMessage } from '@/app/shared/utils/api-error.utils';
import { PhoneFormatDirective } from '@/app/shared/forms/phone-format/phone-format.directive';

export interface RegistrationOwner {
    id: string;
    name: string;
}

const DUPLICATE_CLIENT_CODE = 'Clients.DuplicateClient';
const DUPLICATE_CLIENT_MESSAGE = 'Bu ad ve telefonla kayıtlı müşteri var. Aramada müşteriyi bulup seçin.';

/**
 * Randevusuz gelişte kayıtsız hasta kaydı (Visit'i üst diyalog açar).
 * Yeni müşteri: tek işlemli `POST /clients/quick-register` (yarım kayıt oluşmaz). Kayıtlı sahibe hayvan: `POST /pets`.
 * Form doğrulamaları mevcut müşteri/hayvan upsert factory'lerinden gelir (telefon zorunlu dahil).
 */
@Component({
    selector: 'app-visit-quick-registration',
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        ButtonModule,
        CheckboxModule,
        InputTextModule,
        SelectModule,
        DateInputComponent,
        AppTrialLimitNoticeComponent,
        PhoneFormatDirective,
        InlineCreateDirective,
        InlineCreateOptionComponent
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <section class="rounded-lg border border-surface-200 dark:border-surface-700 p-4" aria-label="Hızlı kayıt" (keydown.enter)="onEnter($event)">
            <h3 class="text-base font-semibold mt-0 mb-3">{{ owner() ? 'Bu müşteriye yeni hasta ekle' : 'Yeni müşteri ve hasta ekle' }}</h3>
            <div class="grid grid-cols-12 gap-3">
                @if (owner(); as o) {
                    <div class="col-span-12">
                        <span class="text-sm text-muted-color">Müşteri:</span> <span class="font-medium">{{ o.name }}</span>
                    </div>
                } @else {
                    <div class="col-span-12 md:col-span-6">
                        <label for="vr-fullName" class="block text-sm font-medium text-muted-color mb-2">Müşteri adı soyadı *</label>
                        <input id="vr-fullName" pInputText class="w-full" [formControl]="clientForm.controls.fullName" autocomplete="off" />
                        @if (clientMessage('fullName'); as msg) {
                            <small class="text-danger">{{ msg }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="vr-phone" class="block text-sm font-medium text-muted-color mb-2">Telefon *</label>
                        <input appPhoneFormat id="vr-phone" pInputText class="w-full" inputmode="tel" autocomplete="off" [formControl]="clientForm.controls.phone" />
                        @if (clientMessage('phone'); as msg) {
                            <small class="text-danger">{{ msg }}</small>
                        }
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="vr-email" class="block text-sm font-medium text-muted-color mb-2">E-posta (isteğe bağlı)</label>
                        <input id="vr-email" pInputText class="w-full" type="email" inputmode="email" autocomplete="off" [formControl]="clientForm.controls.email" />
                        @if (clientMessage('email'); as msg) {
                            <small class="text-danger">{{ msg }}</small>
                        } @else if (!hasEmail()) {
                            <!-- Süreç denetimi bulgu 47: hatırlatmalar ve portal daveti e-postayla gider. -->
                            <small class="block text-muted-color" data-testid="vr-email-missing"><i class="pi pi-info-circle mr-1" aria-hidden="true"></i>E-posta yoksa aşı ve randevu hatırlatması ile portal daveti gönderilemez.</small>
                        }
                    </div>
                    <!-- ADR-057 K7: WhatsApp hatırlatması yalnız izinli müşteriye gider. -->
                    <div class="col-span-12">
                        <label for="vr-whatsapp" class="flex items-center gap-2 cursor-pointer mb-0">
                            <p-checkbox inputId="vr-whatsapp" [binary]="true" [formControl]="clientForm.controls.whatsAppRemindersAllowed" data-testid="vr-whatsapp-consent" />
                            <span class="text-sm">WhatsApp'tan hatırlatma izni var</span>
                        </label>
                    </div>
                }
                <div class="col-span-12 md:col-span-6">
                    <label for="vr-petName" class="block text-sm font-medium text-muted-color mb-2">Hasta adı *</label>
                    <input id="vr-petName" pInputText class="w-full" autocomplete="off" [formControl]="petForm.controls.name" />
                    @if (petForm.controls.name.invalid && petForm.controls.name.touched) {
                        <small class="text-danger">Hasta adı zorunludur.</small>
                    }
                </div>
                <div class="col-span-12 md:col-span-6">
                    <label for="vr-species" class="block text-sm font-medium text-muted-color mb-2">Tür *</label>
                    <p-select
                        inputId="vr-species"
                        [formControl]="petForm.controls.speciesId"
                        [options]="speciesOptions()"
                        optionLabel="label"
                        optionValue="value"
                        [placeholder]="loadingSpecies() ? 'Türler yükleniyor…' : 'Tür seçin'"
                        [filter]="true"
                        filterPlaceholder="Ara…"
                        filterBy="label"
                        class="w-full"
                        [loading]="loadingSpecies()"
                        [appInlineCreate]="speciesCreate()"
                        appendTo="body"
                    >
                        <ng-template #emptyfilter><app-inline-create-option /></ng-template>
                    </p-select>
                    <!-- Liste yüklenirken seçilemeyen alan için "zorunlu" hatası gösterilmez; yer tutucu yüklendiğini söyler (süreç denetimi 1). -->
                    @if (petForm.controls.speciesId.invalid && petForm.controls.speciesId.touched && !loadingSpecies()) {
                        <small class="text-danger">Tür seçimi zorunludur.</small>
                    }
                </div>
                <div class="col-span-12 md:col-span-6">
                    <label for="vr-microchip" class="block text-sm font-medium text-muted-color mb-2">Mikroçip (isteğe bağlı)</label>
                    <input id="vr-microchip" pInputText class="w-full" autocomplete="off" [formControl]="petForm.controls.microchipNumber" />
                    @if (petForm.controls.microchipNumber.invalid) {
                        <small class="text-danger">En fazla 50 karakter olabilir.</small>
                    }
                </div>
                <div class="col-span-12">
                    <button pButton type="button" [text]="true" class="p-0" [attr.aria-expanded]="moreOpen()" aria-controls="vr-more" (click)="moreOpen.set(!moreOpen())">
                        <i class="p-button-icon pi" [class.pi-chevron-down]="!moreOpen()" [class.pi-chevron-up]="moreOpen()"></i>Daha fazla bilgi
                    </button>
                </div>
                <!-- Süreç denetimi bulgu 2: cinsiyet, doğum tarihi ya da yaklaşık yaş, ırk ve kısırlaştırma; hepsi isteğe bağlı. -->
                @if (moreOpen()) {
                    <div id="vr-more" class="col-span-12 grid grid-cols-12 gap-3" data-testid="vr-more">
                        <div class="col-span-12 md:col-span-6">
                            <label for="vr-gender" class="block text-sm font-medium text-muted-color mb-2">Cinsiyet</label>
                            <p-select inputId="vr-gender" [formControl]="petForm.controls.gender" [options]="genderOptions" optionLabel="label" optionValue="value" placeholder="Seçin" [showClear]="true" class="w-full" appendTo="body" />
                        </div>
                        <div class="col-span-12 md:col-span-6">
                            <label for="vr-breed" class="block text-sm font-medium text-muted-color mb-2">Irk</label>
                            <p-select
                                inputId="vr-breed"
                                [formControl]="petForm.controls.breedId"
                                [options]="breedOptions()"
                                optionLabel="label"
                                optionValue="value"
                                [placeholder]="petForm.controls.speciesId.value ? 'Irk seçin' : 'Önce tür seçin'"
                                [loading]="loadingBreeds()"
                                [showClear]="true"
                                [filter]="true"
                                filterBy="label"
                                filterPlaceholder="Ara…"
                                class="w-full"
                                appendTo="body"
                            />
                        </div>
                        <div class="col-span-12 md:col-span-6">
                            <label for="vr-birthDate" class="block text-sm font-medium text-muted-color mb-2">Doğum tarihi</label>
                            <app-date-input inputId="vr-birthDate" type="date" [formControl]="petForm.controls.birthDate" [min]="dateInputMin" limit="past" />
                            @if (petForm.controls.birthDate.invalid && petForm.controls.birthDate.touched) {
                                <small class="text-danger">Doğum tarihi geçerli değil.</small>
                            }
                        </div>
                        <fieldset class="col-span-12 md:col-span-6 border-0 p-0 m-0" [disabled]="!!birthDate()">
                            <legend class="block text-sm font-medium text-muted-color mb-2">Yaklaşık yaş (tarih bilinmiyorsa)</legend>
                            <div class="flex gap-2">
                                <input pInputText class="w-full" type="number" min="0" max="50" inputmode="numeric" aria-label="Yaklaşık yaş, yıl" placeholder="Yıl" [formControl]="ageYears" />
                                <input pInputText class="w-full" type="number" min="0" max="11" inputmode="numeric" aria-label="Yaklaşık yaş, ay" placeholder="Ay" [formControl]="ageMonths" />
                            </div>
                            @if (ageYears.invalid || ageMonths.invalid) {
                                <small class="text-danger">Yıl 0-50, ay 0-11 olmalıdır.</small>
                            }
                        </fieldset>
                        <div class="col-span-12 md:col-span-6">
                            <label for="vr-neutered" class="block text-sm font-medium text-muted-color mb-2">Kısırlaştırılmış mı?</label>
                            <p-select inputId="vr-neutered" [formControl]="petForm.controls.isNeutered" [options]="neuteredOptions" optionLabel="label" optionValue="value" [placeholder]="neuteredUnknownLabel" [showClear]="true" class="w-full" appendTo="body" />
                        </div>
                    </div>
                }
            </div>
            @if (stepError()) {
                <p class="text-danger mt-3 mb-0" role="alert">{{ stepError() }}</p>
            }
            @if (trialLimitError(); as message) {
                <div class="mt-3"><app-trial-limit-notice [message]="message" /></div>
            }
            <div class="flex flex-wrap gap-2 mt-4">
                <button pButton type="button" [disabled]="submitting() || !canSubmit()" (click)="submit()"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ owner() ? 'Hastayı kaydet ve geliş için seç' : 'Müşteri ve hastayı kaydet' }}</button>
                <button pButton type="button" severity="secondary" [disabled]="submitting()" (click)="cancelled.emit()"><i class="p-button-icon" [class]="duplicateClient() ? 'pi pi-search' : 'pi pi-times'"></i>{{ duplicateClient() ? 'Aramaya dön' : 'Vazgeç' }}</button>
            </div>
        </section>
    `
})
export class VisitQuickRegistrationComponent implements OnInit {
    /** Aranan metin; telefon biçimindeyse telefona, aksi halde sahip adına yazılır. */
    readonly searchTerm = input('');
    /** Doluysa kayıtlı sahibe yalnızca hayvan eklenir. */
    readonly existingOwner = input<RegistrationOwner | null>(null);
    /** Hayvan (ve gerekirse müşteri) oluştu; üst diyalog Visit'i açar. */
    readonly registered = output<PetSuggestion>();
    readonly cancelled = output<void>();

    private readonly fb = inject(FormBuilder);
    private readonly clientsService = inject(ClientsService);
    private readonly petsService = inject(PetsService);
    private readonly speciesService = inject(SpeciesService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly breedsService = inject(BreedsService);
    private readonly destroyRef = inject(DestroyRef);

    readonly clientForm = createClientUpsertFormGroup(this.fb);
    readonly petForm = createPetUpsertFormGroup(this.fb);
    /** Yaklaşık yaş: doğum tarihi boşsa sunucu tarihi hesaplar (`approximateAgeMonths`). */
    readonly ageYears = this.fb.control<number | null>(null, [Validators.min(0), Validators.max(50)]);
    readonly ageMonths = this.fb.control<number | null>(null, [Validators.min(0), Validators.max(11)]);

    readonly moreOpen = signal(false);
    readonly breedOptions = signal<SelectOption[]>([]);
    readonly loadingBreeds = signal(false);
    readonly genderOptions = [...PET_GENDER_FORM_OPTIONS];
    readonly neuteredOptions = [...PET_NEUTERED_FORM_OPTIONS];
    readonly neuteredUnknownLabel = PET_NEUTERED_UNKNOWN_LABEL;
    protected readonly dateInputMin = DATE_INPUT_MIN;
    readonly birthDate = toSignal(this.petForm.controls.birthDate.valueChanges, { initialValue: '' });
    private readonly email = toSignal(this.clientForm.controls.email.valueChanges, { initialValue: '' });
    readonly hasEmail = computed(() => !!this.email()?.trim());

    readonly owner = signal<RegistrationOwner | null>(null);
    readonly submitting = signal(false);
    readonly stepError = signal<string | null>(null);
    /** Deneme müşteri/hasta kotası (`Trial.ClientQuotaExceeded` / `Trial.PetQuotaExceeded`, 422): sunucu metni + "Aboneliğe geç". */
    readonly trialLimitError = signal<string | null>(null);
    /** `409 Clients.DuplicateClient`: aynı ad ve telefonla müşteri var; kullanıcı aramadan seçmeli. */
    readonly duplicateClient = signal(false);
    readonly apiClientErrors = signal<ClientCreateFieldErrors>({});
    readonly speciesOptions = signal<SelectOption[]>([]);
    /** Aranan tür yoksa adıyla eklenir ve seçilir (O1). */
    readonly speciesCreate = computed<InlineCreateConfig>(() => ({
        canCreate: this.auth.hasOperationClaim(SPECIES_CREATE_CLAIM) && !this.ro.mutationBlocked(),
        create: (name) => createSpeciesByName(this.speciesService, name).pipe(tap((id) => this.speciesOptions.update((o) => [...o, { value: id, label: name.trim() }])))
    }));
    readonly loadingSpecies = signal(false);

    ngOnInit(): void {
        this.owner.set(this.existingOwner());
        const { fullName, phone } = splitSearchTermForRegistration(this.searchTerm());

        this.clientForm.patchValue({ fullName, phone });
        this.loadSpecies();
        this.petForm.controls.speciesId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((speciesId) => {
            this.petForm.controls.breedId.setValue('');
            this.loadBreeds(speciesId);
        });
    }

    clientMessage(field: 'fullName' | 'phone' | 'email'): string | null {
        const api = this.apiClientErrors()[field];

        if (api) {
            return api;
        }

        const control = this.clientForm.controls[field];

        return control.invalid && control.touched ? clientUpsertFieldErrorMessage(field, control.errors) : null;
    }

    canSubmit(): boolean {
        const pet = this.petForm.controls;
        const petOk = pet.name.valid && pet.speciesId.valid && pet.microchipNumber.valid && pet.birthDate.valid && this.ageYears.valid && this.ageMonths.valid;
        const client = this.clientForm.controls;

        return petOk && (!!this.owner() || (client.fullName.valid && client.phone.valid && client.email.valid));
    }

    /** Metin alanında Enter bu bölümü kaydeder; üstteki geliş formunu göndermez (bölümün kendi formu yok, geliş formunun içinde). */
    onEnter(event: Event): void {
        if (!(event.target instanceof HTMLInputElement)) {
            return;
        }

        event.preventDefault();
        this.submit();
    }

    submit(): void {
        if (this.submitting()) {
            return;
        }

        if (!this.canSubmit()) {
            this.clientForm.markAllAsTouched();
            this.petForm.markAllAsTouched();

            return;
        }

        this.stepError.set(null);
        this.trialLimitError.set(null);
        this.duplicateClient.set(false);
        this.apiClientErrors.set({});
        this.submitting.set(true);
        const owner = this.owner();

        if (owner) {
            this.addPetToOwner(owner);
        } else {
            this.registerNewClient();
        }
    }

    private registerNewClient(): void {
        const client = this.clientForm.getRawValue();
        const pet = getPetUpsertFormValue(this.petForm);

        this.clientsService.quickRegister(mapQuickRegisterFormsToRequest(client, pet, this.approximateAge())).subscribe({
            next: ({ clientId, petId }) => this.finish(petId, pet.name, pet.speciesId, { id: clientId, name: client.fullName.trim() }),
            error: (e: unknown) => this.failQuickRegister(e)
        });
    }

    private addPetToOwner(owner: RegistrationOwner): void {
        this.petForm.controls.clientId.setValue(owner.id);
        const value = getPetUpsertFormValue(this.petForm);
        const age = this.approximateAge();
        const payload = {
            ...mapPetUpsertFormToCreateRequest(value, this.breedOptions()),
            // Hızlı kayıtla aynı kural: tarih boşsa yaklaşık yaş (ay) gönderilir.
            approximateAgeMonths: !value.birthDate.trim() && (age.years != null || age.months != null) ? (age.years ?? 0) * 12 + (age.months ?? 0) : undefined
        };

        this.petsService.createPet(payload).subscribe({
            next: ({ id }) => this.finish(id, payload.name, payload.speciesId, owner),
            error: (e: unknown) => this.failPet(e)
        });
    }

    private finish(petId: string, petName: string, speciesId: string, owner: RegistrationOwner): void {
        this.submitting.set(false);
        const species = this.speciesOptions().find((o) => o.value === speciesId.trim())?.label ?? '—';

        this.registered.emit({
            id: petId,
            label: `${petName.trim()} — ${species} · Müşteri: ${owner.name}`,
            clientId: owner.id,
            clientName: owner.name
        });
    }

    private failQuickRegister(e: unknown): void {
        this.submitting.set(false);
        this.trialLimitError.set(trialLimitMessage(e));

        if (this.trialLimitError()) {
            return;
        }

        if (!(e instanceof HttpErrorResponse)) {
            this.stepError.set(panelHttpFailureMessage(e, 'Kayıt oluşturulamadı.'));

            return;
        }

        if (problemCodeFromHttpError(e) === DUPLICATE_CLIENT_CODE) {
            this.duplicateClient.set(true);
            this.stepError.set(DUPLICATE_CLIENT_MESSAGE);

            return;
        }

        const parsed = parseClientCreateHttpError(e);

        this.apiClientErrors.set(parsed.fieldErrors);
        this.stepError.set(parsed.summaryMessage ?? 'Kayıt oluşturulamadı. Bilgileri kontrol edin.');
    }

    private failPet(e: unknown): void {
        this.submitting.set(false);
        this.trialLimitError.set(trialLimitMessage(e));

        if (this.trialLimitError()) {
            return;
        }

        this.stepError.set(e instanceof HttpErrorResponse ? (parsePetCreateHttpError(e).summaryMessage ?? 'Hasta kaydedilemedi. Bilgileri kontrol edin.') : panelHttpFailureMessage(e, 'Hasta kaydedilemedi.'));
    }

    private approximateAge(): { years: number | null; months: number | null } {
        const toNumber = (v: number | string | null): number | null => (v === null || v === '' ? null : Number(v));

        return { years: toNumber(this.ageYears.value), months: toNumber(this.ageMonths.value) };
    }

    private loadBreeds(speciesId: string): void {
        this.breedOptions.set([]);

        if (!speciesId?.trim()) {
            return;
        }

        this.loadingBreeds.set(true);
        this.breedsService.getBreedList({ activeOnly: true, speciesId }).subscribe({
            next: (items) => {
                this.breedOptions.set(items.map((x) => ({ value: x.id, label: x.name })));
                this.loadingBreeds.set(false);
            },
            // Irk isteğe bağlı: liste gelmezse kayıt ırksız yapılabilir.
            error: () => this.loadingBreeds.set(false)
        });
    }

    private loadSpecies(): void {
        this.loadingSpecies.set(true);
        this.speciesService.getSpeciesList({ activeOnly: true }).subscribe({
            next: (items) => {
                this.speciesOptions.set(items.map((x) => ({ value: x.id, label: x.name })));
                this.loadingSpecies.set(false);
            },
            error: (e: unknown) => {
                this.stepError.set(panelHttpFailureMessage(e, 'Tür listesi yüklenemedi.'));
                this.loadingSpecies.set(false);
            }
        });
    }
}
