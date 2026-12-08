import { CommonModule } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, model, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { Router } from '@angular/router';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { SelectModule } from 'primeng/select';
import { catchError, forkJoin, map, Observable, of, Subject, switchMap } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CHARGES_CREATE_CLAIM, CLIENTS_CREATE_CLAIM, PETS_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import type { PetListItemVm } from '@/app/entities/pet/models/pet-vm.model';
import { VisitPreparationFieldsComponent } from '@/app/entities/visit/components/visit-preparation-fields.component';
import { VisitQuickRegistrationComponent, type RegistrationOwner } from '@/app/entities/visit/components/visit-quick-registration.component';
import { type CreateVisitRequest, type PetSuggestion, type TodayItemVm, VISIT_ARRIVAL_REASON_MAX, type VisitCreateResultVm, type VisitVm } from '@/app/entities/visit/models/visit-vm.model';
import { findVeterinarianUserId } from '@/app/entities/visit/data/visit.mapper';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import type { SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { CLIENT_PHONE_DISPLAY_PLACEHOLDER, formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';

const PET_SEARCH_PAGE_SIZE = 10;

function petSelected(c: AbstractControl): ValidationErrors | null {
    // AutoComplete yazarken string, listeden seçilince nesne tutar; yalnızca seçilmiş hasta geçerlidir.
    const v = c.value as PetSuggestion | string | null;

    return v && typeof v === 'object' && v.id ? null : { required: true };
}

/** Randevudan gelişte pencerenin okuduğu alanlar: Bugün satırı da randevu ayrıntısı da verir. */
export type ArrivalAppointment = Pick<
    TodayItemVm,
    'appointmentId' | 'petName' | 'speciesName' | 'clientId' | 'clientName' | 'appointmentReasonName' | 'appointmentNotes' | 'responsibleVeterinarianUserId'
>;

/** Geliş nedeni önerisi: randevu nedeni ve notu (şikâyet) birlikte, sunucu sınırında kesilir (süreç denetimi 9). */
export function arrivalReasonFromAppointment(appointment: ArrivalAppointment | null): string {
    const text = [appointment?.appointmentReasonName?.trim(), appointment?.appointmentNotes?.trim()].filter((x) => !!x).join(' — ');

    return text.length > VISIT_ARRIVAL_REASON_MAX ? text.slice(0, VISIT_ARRIVAL_REASON_MAX) : text;
}

/**
 * Hasta kabulü. `appointment` verilirse randevudan "Geldi" (hasta kilitli); verilmezse randevusuz hızlı geliş
 * (tek alanda hasta araması). Sorumlu hekim iki akışta da opsiyoneldir. Geliş hazırlığı (neden, şablon / paket) ve "sonra ücret ekle"
 * isteğe bağlıdır; boş bırakılınca geliş yine iki tıkla biter. Mevcut açık geliş dönerse (`created: false`) sunucu hazırlığı değiştirmez.
 * Çift tıklama: gönderim sürerken düğme kilitli, `onSubmit` ikinci çağrıyı yok sayar; sunucu da mevcut Visit'i döndürür.
 */
@Component({
    selector: 'app-visit-arrival-dialog',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, DialogModule, DialogUnsavedChangesDirective, DialogFocusReturnDirective, ButtonModule, SelectModule, AutoCompleteModule, CheckboxModule, VisitQuickRegistrationComponent, VisitPreparationFieldsComponent, FormSubmitDirective, FormErrorSummaryComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [appUnsavedChanges]="form.dirty" [header]="appointment() ? 'Hasta geldi' : 'Randevusuz geliş'" [modal]="true" [dismissableMask]="!submitting()" [closable]="!submitting()" [style]="{ width: 'min(40rem, 95vw)' }" [(visible)]="visible">
            @if (loadError()) {
                <p class="text-danger mt-0 mb-3" role="alert">{{ loadError() }}</p>
            }
            <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()" id="visit-arrival-form">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    @if (appointment(); as appt) {
                        <div class="col-span-12">
                            <p class="m-0 font-medium">{{ appt.petName }} · {{ appt.speciesName }}</p>
                            <p class="m-0 text-sm text-muted-color">{{ appt.clientName }}</p>
                        </div>
                    } @else {
                        <div class="col-span-12">
                            <label for="va-pet" class="block text-sm font-medium text-muted-color mb-2">Hasta *</label>
                            <p-autocomplete
                                inputId="va-pet"
                                formControlName="pet"
                                [suggestions]="petSuggestions()"
                                (completeMethod)="onPetSearch($event)"
                                optionLabel="label"
                                [delay]="300"
                                [minQueryLength]="2"
                                [showClear]="true"
                                [fluid]="true"
                                placeholder="Hasta, sahip, telefon veya mikroçip ile arayın"
                                emptyMessage="Eşleşen hasta bulunamadı."
                                appendTo="body"
                            />
                            @if (petTextUnselected()) {
                                <small class="text-danger">Listeden bir hasta seçin.</small>
                            }
                        </div>
                        @if (registration(); as reg) {
                            <div class="col-span-12">
                                <app-visit-quick-registration [searchTerm]="lastSearchTerm()" [existingOwner]="reg.owner" (registered)="onRegistered($event)" (cancelled)="registration.set(null)" />
                            </div>
                        } @else {
                            <div class="col-span-12 flex flex-wrap items-center gap-x-3 -mt-2">
                                @if (canRegisterNewOwner) {
                                    <span class="text-sm text-muted-color">Hasta kayıtlı değil mi?</span>
                                    <button pButton type="button" size="small" [text]="true" (click)="openRegistration(null)"><i class="p-button-icon pi pi-user-plus"></i>Yeni müşteri ve hasta ekle</button>
                                } @else {
                                    <small class="text-muted-color">Hasta kayıtlı değilse kaydı resepsiyon oluşturur.</small>
                                }
                                @if (canAddPet && selectedOwner(); as owner) {
                                    <button pButton type="button" size="small" [text]="true" (click)="openRegistration(owner)"><i class="p-button-icon pi pi-plus"></i>Bu müşteriye yeni hasta ekle</button>
                                }
                            </div>
                        }
                    }
                    <!-- Diyalog açıkken oluşur: şablon listesi her açılışta bir kez okunur, kapalı diyalog istek atmaz. -->
                    @if (visible()) {
                        <div class="col-span-12">
                            <app-visit-preparation-fields [(reason)]="arrivalReason" [(templateId)]="preparedTemplateId" />
                        </div>
                    }
                    <div class="col-span-12">
                        <label for="va-vet" class="block text-sm font-medium text-muted-color mb-2">Sorumlu hekim (isteğe bağlı)</label>
                        <p-select
                            inputId="va-vet"
                            formControlName="veterinarianId"
                            [options]="veterinarianOptions()"
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Hekim seçilmedi"
                            [showClear]="true"
                            class="w-full"
                            [loading]="loadingVeterinarians()"
                            appendTo="body"
                        />
                    </div>
                    <div class="col-span-12 flex items-center gap-2">
                        <p-checkbox inputId="va-urgent" formControlName="isUrgent" [binary]="true" />
                        <label for="va-urgent" class="font-medium">Acil</label>
                    </div>
                    @if (canCreateCharge) {
                        <div class="col-span-12 flex items-center gap-2 -mt-2">
                            <p-checkbox inputId="va-charge" formControlName="addChargeAfter" [binary]="true" />
                            <label for="va-charge">Kaydettikten sonra ücret ekle</label>
                        </div>
                    }
                </div>
                @if (submitError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ submitError() }}</p>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="close()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="submit" form="visit-arrival-form" [disabled]="submitting()"><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ appointment() ? 'Geldi olarak kaydet' : 'Kaydet' }}</button>
            </ng-template>
        </p-dialog>
    `
})
export class VisitArrivalDialogComponent {
    readonly visible = model(false);
    /** Doluysa randevudan geliş (hasta kilitli); `null` ise randevusuz geliş. */
    readonly appointment = input<ArrivalAppointment | null>(null);
    /** Randevusuz geliş için hasta önceden seçili gelir (hasta detayındaki "Geldi" eylemi). */
    readonly presetPet = input<PetSuggestion | null>(null);
    /** Sunucu yanıtı (yeni ya da mevcut Visit); `created` bayrağı üst bileşenin mesajını belirler. */
    readonly arrived = output<VisitCreateResultVm>();

    private readonly fb = inject(FormBuilder);
    private readonly router = inject(Router);
    private readonly auth = inject(AuthService);
    private readonly visitsService = inject(VisitsService);
    private readonly clientsService = inject(ClientsService);
    private readonly petsService = inject(PetsService);
    private readonly destroyRef = inject(DestroyRef);

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly loadError = signal<string | null>(null);
    readonly loadingVeterinarians = signal(false);
    readonly petSuggestions = signal<PetSuggestion[]>([]);
    /** Hızlı kayıt açıksa (`owner`: kayıtlı sahibe hayvan ekleme); kapalıysa `null`. */
    readonly registration = signal<{ owner: RegistrationOwner | null } | null>(null);
    readonly lastSearchTerm = signal('');
    /** Yeni müşteri + hasta için ikisi de, mevcut sahibe hayvan için yalnızca `Pets.Create` gerekir. */
    readonly canAddPet = this.auth.hasOperationClaim(PETS_CREATE_CLAIM);
    readonly canRegisterNewOwner = this.canAddPet && this.auth.hasOperationClaim(CLIENTS_CREATE_CLAIM);
    /** "Kaydettikten sonra ücret ekle": mevcut ücret formuna geliş bağlamıyla gidilir (fatura/teklif belgesi yok). */
    readonly canCreateCharge = this.auth.hasOperationClaim(CHARGES_CREATE_CLAIM);
    /** Geliş hazırlığı (isteğe bağlı); randevulu gelişte neden randevu nedeniyle önerilir. */
    readonly arrivalReason = signal('');
    readonly preparedTemplateId = signal<string | null>(null);
    /** Hızlı kayıtla az önce oluşturulan hasta; Visit adımı hata verirse mesajda belirtilir. */
    private registeredPetId: string | null = null;
    readonly veterinarianOptions = signal<SelectOption[]>([]);

    readonly form = this.fb.group({
        pet: this.fb.control<PetSuggestion | string | null>(null, petSelected),
        veterinarianId: this.fb.nonNullable.control(''),
        isUrgent: this.fb.nonNullable.control(false),
        addChargeAfter: this.fb.nonNullable.control(false)
    });

    /** Sahip adı çözümlemesi aramalar arasında paylaşılır (aynı sahip için tekrar istek yok). */
    private readonly ownerNames = new Map<string, string>();
    /** Aynı adlı müşterileri ayırt etmek için telefon (H15); yoksa boş. */
    private readonly ownerPhones = new Map<string, string>();
    private readonly petSearch$ = new Subject<string>();

    constructor() {
        // Form, diyalog açılırken (görünürlük değişince) hazırlanır; p-dialog'un onShow olayı açılış animasyonundan
        // ~300 ms sonra tetiklenir ve o sırada kullanıcının yazdıklarını sıfırlardı.
        effect(() => {
            if (this.visible()) {
                untracked(() => this.prepareForm());
            }
        });
        // Sunucu tarafı arama (`search`: Türkçe harf, telefon, mikroçip, sahip adı backend'de çözülür); `switchMap` eski yanıtı atar.
        this.petSearch$
            .pipe(
                switchMap((term) =>
                    this.petsService.getPets({ page: 1, pageSize: PET_SEARCH_PAGE_SIZE, search: term, status: 'Active' }).pipe(
                        switchMap((r) => this.withOwnerLabels(r.items)),
                        catchError((e: unknown) => {
                            this.loadError.set(panelHttpFailureMessage(e, 'Hasta araması yapılamadı.'));

                            return of([] as PetSuggestion[]);
                        })
                    )
                ),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe((suggestions) => this.petSuggestions.set(suggestions));
    }

    /** Hata yalnız yazılmış ama listeden seçilmemiş metin için gösterilir; boş alan dokunulmadan hata vermez. */
    petTextUnselected(): boolean {
        const v = this.form.controls.pet.value;

        return this.form.controls.pet.touched && typeof v === 'string' && v.trim().length > 0;
    }

    onPetSearch(event: AutoCompleteCompleteEvent): void {
        const term = event.query.trim();

        this.lastSearchTerm.set(term);

        if (term) {
            this.loadError.set(null);
            this.petSearch$.next(term);
        }
    }

    /** Diyalog her açıldığında formu ve yüklemeleri sıfırlar. */
    private prepareForm(): void {
        this.submitError.set(null);
        this.loadError.set(null);
        this.petSuggestions.set([]);
        this.form.reset({ pet: this.appointment() ? null : this.presetPet(), veterinarianId: '', isUrgent: false, addChargeAfter: false });
        this.arrivalReason.set(arrivalReasonFromAppointment(this.appointment()));
        this.preparedTemplateId.set(null);
        this.registration.set(null);
        this.registeredPetId = null;
        this.lastSearchTerm.set('');

        // Randevulu geliş: hasta randevudan gelir; devre dışı kontrol geçerliliği etkilemez.
        if (this.appointment()) {
            this.form.controls.pet.disable({ emitEvent: false });
        } else {
            this.form.controls.pet.enable({ emitEvent: false });
        }

        this.loadVeterinarians();
    }

    close(): void {
        this.visible.set(false);
    }

    /** Seçili hastanın sahibi (liste yanıtında sahip kimliği varsa); "bu sahibe yeni hayvan" için. */
    selectedOwner(): RegistrationOwner | null {
        const pet = this.form.controls.pet.value;

        return pet && typeof pet === 'object' && pet.clientId ? { id: pet.clientId, name: pet.clientName } : null;
    }

    openRegistration(owner: RegistrationOwner | null): void {
        this.registration.set({ owner });
    }

    /** Müşteri/hayvan kaydedildi: hasta seçilir ve geliş (Visit) hemen açılır; Visit hata verirse hasta yeniden oluşturulmaz. */
    onRegistered(pet: PetSuggestion): void {
        this.registeredPetId = pet.id;
        this.registration.set(null);
        this.form.controls.pet.setValue(pet);
        this.onSubmit();
    }

    onSubmit(): void {
        if (this.submitting()) {
            return;
        }

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const request = this.buildRequest();

        if (!request) {
            this.submitError.set('Aktif klinik bulunamadı. Lütfen yeniden giriş yapın.');

            return;
        }

        const addCharge = this.canCreateCharge && this.form.controls.addChargeAfter.value;

        this.submitError.set(null);
        this.submitting.set(true);
        this.visitsService.createVisit(request).subscribe({
            next: (result) => {
                this.submitting.set(false);
                this.visible.set(false);
                this.arrived.emit(result);

                // Üst bileşenin kendi yönlendirmesinden sonra: son gezinme kazanır, kullanıcı ücret formuna düşer.
                if (addCharge) {
                    this.openCharge(result.visit, request);
                }
            },
            error: (e: unknown) => {
                this.submitting.set(false);
                const message = panelHttpFailureMessage(e, 'Geliş kaydı oluşturulamadı.');

                this.submitError.set(request.petId && request.petId === this.registeredPetId ? `Kayıt tamamlandı, ancak geliş kaydı oluşturulamadı: ${message} Tekrar denemek için Kaydet'e basın.` : message);
            }
        });
    }

    private buildRequest(): CreateVisitRequest | null {
        const { pet, veterinarianId, isUrgent } = this.form.getRawValue();
        const appointmentId = this.appointment()?.appointmentId;
        const preparation = this.preparation();

        if (appointmentId) {
            return { appointmentId, responsibleVeterinarianUserId: veterinarianId, isUrgent, ...preparation };
        }

        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId || !pet || typeof pet !== 'object') {
            return null;
        }

        return { clinicId, petId: pet.id, responsibleVeterinarianUserId: veterinarianId, isUrgent, ...preparation };
    }

    /** Yalnız dolu hazırlık alanları isteğe girer (boş form eski istekle aynıdır). */
    private preparation(): Pick<CreateVisitRequest, 'arrivalReason' | 'preparedExaminationTemplateId'> {
        const reason = this.arrivalReason().trim();
        const templateId = this.preparedTemplateId();

        return { ...(reason ? { arrivalReason: reason } : {}), ...(templateId ? { preparedExaminationTemplateId: templateId } : {}) };
    }

    /** Mevcut "Ücret ekle" formu: müşteri, hasta ve geliş bağlamıyla (hasta tekrar seçilmez). Mevcut geliş dönmüşse o gelişe bağlanır. */
    private openCharge(visit: VisitVm, request: CreateVisitRequest): void {
        const pet = this.form.controls.pet.value;
        const clientId = this.appointment()?.clientId ?? (pet && typeof pet === 'object' && request.petId === pet.id ? pet.clientId : null);

        void this.router.navigate(['/panel/charges/new'], { queryParams: { clientId, petId: visit.petId, visitId: visit.id } });
    }

    /** Aynı ada sahip hastaları ayırt etmek için sonuçlara müşteri adı ve telefonu eklenir (liste DTO'sunda yok). */
    private withOwnerLabels(pets: PetListItemVm[]): Observable<PetSuggestion[]> {
        const missing = [...new Set(pets.map((p) => p.clientId).filter((id): id is string => !!id && !this.ownerNames.has(id)))];
        const lookups = missing.map((id) =>
            this.clientsService.getClientById(id).pipe(
                map((c) => {
                    const phone = formatClientPhoneForDisplay(c.phone);

                    this.ownerNames.set(id, c.fullName);
                    this.ownerPhones.set(id, phone === CLIENT_PHONE_DISPLAY_PLACEHOLDER ? '' : phone);
                }),
                catchError(() => of(this.ownerNames.set(id, '—')))
            )
        );

        return (lookups.length ? forkJoin(lookups) : of([])).pipe(
            map(() =>
                pets.map((p) => ({
                    id: p.id,
                    label: `${p.name} — ${p.speciesName} · Müşteri: ${(p.clientId && this.ownerNames.get(p.clientId)) || '—'}${p.clientId && this.ownerPhones.get(p.clientId) ? ` · ${this.ownerPhones.get(p.clientId)}` : ''}`,
                    clientId: p.clientId,
                    clientName: (p.clientId && this.ownerNames.get(p.clientId)) || '—'
                }))
            )
        );
    }

    /** Hekim opsiyonel: liste yüklenemezse geliş hekimsiz kaydedilebilir. */
    private loadVeterinarians(): void {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId) {
            return;
        }

        this.loadingVeterinarians.set(true);
        this.visitsService.getVeterinarians(clinicId).subscribe({
            next: (vets) => {
                this.veterinarianOptions.set(vets.map((v) => ({ label: v.name, value: v.userId })));
                // Varsayılan: randevunun hekimi (listede aktifse), yoksa hekim kullanıcının kendisi; kullanıcı yüklenirken başka seçim
                // yaptıysa ezilmez (2026-11-19).
                const appointmentVet = this.appointment()?.responsibleVeterinarianUserId ?? null;
                const preferred = appointmentVet && vets.some((v) => v.userId === appointmentVet) ? appointmentVet : findVeterinarianUserId(vets, this.auth.getUserId());

                if (preferred && !this.form.controls.veterinarianId.value) {
                    this.form.controls.veterinarianId.setValue(preferred);
                }

                this.loadingVeterinarians.set(false);
            },
            error: (e: unknown) => {
                this.veterinarianOptions.set([]);
                this.loadError.set(panelHttpFailureMessage(e, 'Hekim listesi yüklenemedi; hekim seçmeden devam edebilirsiniz.'));
                this.loadingVeterinarians.set(false);
            }
        });
    }
}
