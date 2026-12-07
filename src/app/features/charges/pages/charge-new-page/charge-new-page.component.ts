import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { injectReturnTarget } from '@/app/shared/utils/return-target.utils';
import { map, startWith, type Observable, type Subscription } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXAMINATIONS_READ_CLAIM, PAYMENTS_CREATE_CLAIM, VISITS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { ChargeLineEditorComponent, chargeLinesTotal, createChargeLineGroup } from '@/app/features/charges/components/charge-line-editor.component';
import { ChargesService } from '@/app/features/charges/services/charges.service';
import type { ChargeVm } from '@/app/entities/charge/models/charge-vm.model';
import { istanbulTodayYmd, maxDueDateYmd } from '@/app/entities/charge/utils/charge-due-date.utils';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { prefillPetFromRoute } from '@/app/shared/panel/examination-create-route-context.utils';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import type { TodayItemVm } from '@/app/entities/visit/models/visit-vm.model';
import { trimClientIdControlValue, type SelectOption } from '@/app/shared/forms/client-pet-selection.utils';
import { PetSearchComponent } from '@/app/entities/pet/components/pet-search.component';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { formatUtcIsoAsLocalDateTimeDisplay, formatUtcIsoAsLocalTimeDisplay, toIstanbulDateInputValue } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { FocusFirstFieldDirective } from '@/app/shared/ui/focus-first-field/focus-first-field.directive';
import type { HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { FormFieldComponent } from '@/app/shared/forms/form-field/form-field.component';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

/** Çok kalemli ücretin satır üst sınırı (sözleşme: POST /charges/batch en çok 50). */
const MAX_LINES = 50;

@Component({
    selector: 'app-charge-new-page',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, ButtonModule, SelectModule, ClientSearchComponent, PetSearchComponent, AppPageHeaderComponent, ChargeLineEditorComponent, FocusFirstFieldDirective, FormFieldComponent, FormSubmitDirective, FormErrorSummaryComponent, ReadOnlyReasonDirective, DateInputComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header categoryLink="/panel/charges" categoryLinkLabel="Ücret listesine dön" title="Yeni ücret" description="Müşteriye bir ya da birden çok ücret satırı ekleyin. Ücret ödeme sayılmaz." />

        <div class="card">
            @if (ro.mutationBlocked()) {
                <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-4" role="status">İşletme salt okunur moddadır; kayıt oluşturulamaz.</p>
            }
            @if (loadError()) {
                <p class="text-danger mt-0 mb-4" role="alert">{{ loadError() }}</p>
            }
            <form appFormSubmit #formSubmit="appFormSubmit" appFocusFirstField [formGroup]="form" (ngSubmit)="onSubmit(canCollectPayment)">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <app-form-field class="col-span-12 md:col-span-6" label="Müşteri" fieldId="chargeClient" [error]="form.controls.clientId.invalid && form.controls.clientId.touched ? 'Listeden bir müşteri seçin.' : null" [required]="true">
                        <app-client-search inputId="chargeClient" formControlName="clientId" />
                    </app-form-field>
                    <div class="col-span-12 md:col-span-6">
                        <label for="chargePet" class="block text-sm font-medium text-muted-color mb-2">Hasta</label>
                        <app-pet-search inputId="chargePet" formControlName="petId" [clientId]="form.controls.clientId.value" />
                    </div>
                    @if (canLinkVisit) {
                        <div class="col-span-12 md:col-span-6">
                            <label for="chargeVisit" class="block text-sm font-medium text-muted-color mb-2">Geliş (bugün)</label>
                            <p-select
                                inputId="chargeVisit"
                                formControlName="visitId"
                                [options]="visitOptions()"
                                optionLabel="label"
                                optionValue="value"
                                [placeholder]="!hasClient() ? 'Önce müşteri seçin' : visitOptions().length ? 'Bağlanacak geliş (isteğe bağlı)' : 'Bu müşteri için bugün geliş yok'"
                                [showClear]="true"
                                class="w-full"
                            />
                        </div>
                    }
                    @if (canLinkExamination) {
                        <div class="col-span-12 md:col-span-6">
                            <label for="chargeExam" class="block text-sm font-medium text-muted-color mb-2">Muayene</label>
                            <p-select
                                inputId="chargeExam"
                                formControlName="examinationId"
                                [options]="examinationOptions()"
                                optionLabel="label"
                                optionValue="value"
                                [placeholder]="!hasClient() ? 'Önce müşteri seçin' : examinationOptions().length ? 'Bağlanacak muayene (isteğe bağlı)' : 'Bağlanabilir muayene yok'"
                                [filter]="true"
                                filterPlaceholder="Ara…"
                                filterBy="label"
                                [showClear]="true"
                                class="w-full"
                                [loading]="loadingExaminations()"
                            />
                        </div>
                    }
                    @for (line of form.controls.lines.controls; track line; let i = $index) {
                        @if (i > 0) {
                            <hr class="col-span-12 m-0 border-0 border-t border-surface" />
                        }
                        <app-charge-line-editor [group]="line" [index]="i" [count]="form.controls.lines.length" (remove)="removeLine(i)" />
                    }
                    <div class="col-span-12 flex flex-wrap items-center justify-between gap-3">
                        <button pButton type="button" size="small" severity="secondary" [outlined]="true" [disabled]="form.controls.lines.length >= maxLines" (click)="addLine()" data-testid="charge-add-line">
                            <i class="p-button-icon pi pi-plus"></i>Kalem ekle
                        </button>
                        @if (form.controls.lines.length > 1) {
                            <span class="font-semibold" aria-live="polite" data-testid="charge-total">Toplam: {{ totalDisplay() }}</span>
                        }
                    </div>
                    <!-- Borç vadesi (M7): isteğe bağlı; tüm kalemlere yazılır. -->
                    <div class="col-span-12 md:col-span-6">
                        <label for="chargeDueDate" class="block text-sm font-medium text-muted-color mb-2">Ödeme vadesi</label>
                        <app-date-input inputId="chargeDueDate" formControlName="dueDate" [min]="dueDateMin" [max]="dueDateMax" />
                        <small class="block text-muted-color mt-1">İsteğe bağlı. Vadesi geçen borç raporda görünür ve borç hatırlatıcısı vadeye göre gider.</small>
                    </div>
                </div>

                @if (submitError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                }

                <div class="flex flex-wrap gap-2 mt-4">
                    <button
                        pButton
                        type="submit"
                        [disabled]="submitting() || ro.mutationBlocked()" appReadOnlyReason
                    ><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : (canCollectPayment ? 'pi pi-wallet' : 'pi pi-check')"></i>{{ canCollectPayment ? 'Kaydet ve ödemeyi şimdi al' : copy.buttonSave }}</button>
                    @if (canCollectPayment) {
                        <button pButton type="button" severity="secondary" (click)="formSubmit.revealIssues() || onSubmit(false)" [disabled]="submitting() || ro.mutationBlocked()"><i class="p-button-icon pi pi-check"></i>{{ copy.buttonSave }}</button>
                    }
                    <button pButton type="button" severity="secondary" (click)="goBack()" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>{{ copy.buttonCancel }}</button>
                </div>
            </form>
        </div>
    `
})
export class ChargeNewPageComponent implements OnInit, HasUnsavedChanges {
    readonly copy = PANEL_COPY;
    protected readonly maxLines = MAX_LINES;
    protected readonly dueDateMin = istanbulTodayYmd();
    protected readonly dueDateMax = maxDueDateYmd(this.dueDateMin);

    private readonly fb = inject(FormBuilder);
    private readonly chargesService = inject(ChargesService);
    private readonly examinationsService = inject(ExaminationsService);
    private readonly visitsService = inject(VisitsService);
    private readonly router = inject(Router);
    /** İptal ve kayıt sonrası: geldiği yer (`returnUrl`, önceki sayfa, bağlamdaki kart), yoksa ücret listesi. */
    private readonly returnTarget = injectReturnTarget('/panel/charges');
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);

    /** Ücret kaydından sonra ödeme formuna geçilebilir (B-03); yoksa kayıt liste ekranına döner. */
    readonly canCollectPayment = this.auth.hasOperationClaim(PAYMENTS_CREATE_CLAIM);
    readonly canLinkVisit = this.auth.hasOperationClaim(VISITS_READ_CLAIM);
    readonly canLinkExamination = this.auth.hasOperationClaim(EXAMINATIONS_READ_CLAIM);

    /** Form başına bir kez üretilir; hata sonrası yeniden denemede de aynı kalır (ikinci ücret oluşmaz). */
    private readonly requestId = crypto.randomUUID();

    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly loadError = signal<string | null>(null);
    readonly loadingExaminations = signal(false);
    readonly examinationOptions = signal<SelectOption[]>([]);
    private examinationsSub?: Subscription;
    private readonly todayItems = signal<TodayItemVm[]>([]);
    /** "Bugün" listesinin tarihi (yyyy-MM-dd); önceki günden süren gelişler bağlanabilir geliş sayılmaz. */
    private readonly todayDate = signal('');
    private visitPresetId = this.route.snapshot.queryParamMap.get('visitId')?.trim() || null;
    private examinationPresetId = this.route.snapshot.queryParamMap.get('examinationId')?.trim() || null;
    /** Adresten gelen müşteri/hayvan ön seçimleri uygulandı; sonraki değişiklikler kullanıcıdan gelir. */
    private presetsSettled = false;

    readonly form = this.fb.nonNullable.group({
        clientId: ['', Validators.required],
        petId: [''],
        visitId: [''],
        examinationId: [''],
        /** Ödeme vadesi `yyyy-MM-dd` (M7); boş = vadesiz. */
        dueDate: [''],
        /** Ücret satırları (süreç denetimi 30): tek satırda tekli ücret, birden çokta tek istekte atomik çok kalemli ücret. */
        lines: this.fb.array([createChargeLineGroup(this.fb)])
    });

    private readonly formValue = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), {
        initialValue: this.form.getRawValue()
    });

    /** Bugünkü tek gelişin otomatik seçildiği müşteri/hasta; kullanıcı kaldırırsa aynı seçim için yeniden seçilmez. */
    private autoVisitKey: string | null = null;

    /** Satırların toplamı; bir satırın tutarı yoksa (eksik ya da sıfıra yuvarlanıyor) `null`: kayıt yapılmaz. */
    readonly totalAmount = computed(() => {
        this.formValue();

        return chargeLinesTotal(this.form.controls.lines.controls);
    });
    readonly totalDisplay = computed(() => formatMoney(this.totalAmount(), 'TRY'));

    /** Seçili müşterinin bugünkü (yanlış işaretlenmemiş) gelişleri; hayvan seçiliyse yalnız o hayvanın. */
    readonly visitOptions = computed<SelectOption[]>(() => {
        const { clientId, petId } = this.formValue();
        const cid = trimClientIdControlValue(clientId);
        const pid = trimClientIdControlValue(petId);

        return this.todayItems()
            .filter((i) => i.visitId && !i.isVoided && this.arrivedToday(i) && i.clientId === cid && (!pid || i.petId === pid))
            .map((i) => ({
                value: i.visitId as string,
                label: `${i.petName} — ${formatUtcIsoAsLocalTimeDisplay(i.arrivedAtUtc)} gelişi`
            }));
    });

    /** Geliş ve muayene seçimi müşteriye bağlı: müşteri seçilene kadar "yok" denmez, alanlar kapalı (G-12). */
    readonly hasClient = computed(() => !!trimClientIdControlValue(this.formValue().clientId));

    constructor() {
        effect(() => {
            const enabled = this.hasClient();

            for (const control of [this.form.controls.visitId, this.form.controls.examinationId]) {
                if (enabled) {
                    control.enable({ emitEvent: false });
                } else {
                    control.disable({ emitEvent: false });
                }
            }
        });

        // Seçili müşteri/hastanın bugün tek gelişi varsa ücret o gelişe bağlanır (O10); birden çoksa seçim kullanıcıdadır.
        effect(() => {
            const options = this.visitOptions();
            const { clientId, petId } = this.formValue();
            const key = `${trimClientIdControlValue(clientId)}|${trimClientIdControlValue(petId)}`;

            if (options.length !== 1 || this.autoVisitKey === key || this.form.controls.visitId.value) {
                return;
            }

            this.autoVisitKey = key;
            this.form.controls.visitId.setValue(options[0].value as string, { emitEvent: false });
        });
    }

    addLine(): void {
        if (this.form.controls.lines.length >= MAX_LINES) {
            return;
        }

        this.form.controls.lines.push(createChargeLineGroup(this.fb));
        this.form.markAsDirty();
    }

    removeLine(index: number): void {
        if (this.form.controls.lines.length > 1) {
            this.form.controls.lines.removeAt(index);
            this.form.markAsDirty();
        }
    }

    ngOnInit(): void {
        if (this.canLinkVisit) {
            this.visitsService.getToday().subscribe({
                next: (t) => {
                    this.todayDate.set(t.date);
                    this.todayItems.set(t.items);
                    this.applyVisitPreset();
                },
                error: () => this.todayItems.set([])
            });
        }

        this.form.controls.clientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((clientId) => {
            this.form.patchValue({ petId: '', visitId: '', examinationId: '' }, { emitEvent: false });
            this.examinationOptions.set([]);
            this.dropExaminationPresetIfSettled();
            const id = trimClientIdControlValue(clientId);

            this.form.updateValueAndValidity();
            this.loadExaminations(id);
        });
        this.form.controls.petId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((petId) => {
            this.form.patchValue({ visitId: '', examinationId: '' }, { emitEvent: false });
            this.dropExaminationPresetIfSettled();
            this.form.updateValueAndValidity();
            this.loadExaminations(trimClientIdControlValue(this.form.controls.clientId.value), trimClientIdControlValue(petId));
        });
        // Abonelikler kurulduktan sonra: query'den gelen müşteri ön seçimi değişiklik akışını tetiklemeli.
        const query = this.route.snapshot.queryParamMap;
        const preset = query.get('clientId')?.trim();
        const petPreset = query.get('petId')?.trim();

        if (!prefillPetFromRoute(query, this.form.controls.clientId, this.form.controls.petId) && preset) {
            this.form.controls.clientId.setValue(preset);

            // Geliş/muayene bağlamıyla gelen hayvan: yardımcı (başka bağlam var diye) atlar, burada seçilir.
            if (petPreset) {
                this.form.controls.petId.setValue(petPreset);
            }
        }

        this.presetsSettled = true;
        this.applyVisitPreset();
    }

    /** Adres ön ayarları yerleştikten sonra müşteri/hayvan değişirse bekleyen muayene ön ayarı geçersizdir. */
    private dropExaminationPresetIfSettled(): void {
        if (this.presetsSettled) {
            this.examinationPresetId = null;
        }
    }

    private arrivedToday(item: TodayItemVm): boolean {
        return !!item.arrivedAtUtc && toIstanbulDateInputValue(item.arrivedAtUtc) === this.todayDate();
    }

    /** Ödeme ekranından gelen `visitId`: geliş bugünün listesindeyse hayvan ve geliş önceden seçilir (bir kez). */
    private applyVisitPreset(): void {
        const visitId = this.visitPresetId;
        const item = visitId ? this.todayItems().find((i) => i.visitId === visitId && this.arrivedToday(i)) : undefined;

        if (!item || item.clientId !== trimClientIdControlValue(this.form.controls.clientId.value)) {
            return;
        }

        this.visitPresetId = null;

        // Hayvan zaten adresten seçiliyse yeniden atanmaz: muayene listesi ve seçimi sıfırlanmasın.
        if (trimClientIdControlValue(this.form.controls.petId.value) !== item.petId) {
            this.form.controls.petId.setValue(item.petId);
        }

        this.form.controls.visitId.setValue(item.visitId as string, { emitEvent: false });
    }

    /**
     * Muayene ekranından gelen `examinationId`: muayene yüklenen seçeneklerdeyse önceden seçilir. Ön ayar, adres ön seçimleri
     * (müşteri, sonra hayvan) peş peşe liste yüklediği için her yüklemede yeniden uygulanır; kullanıcı değişikliğinde düşer.
     */
    private applyExaminationPreset(): void {
        const examinationId = this.examinationPresetId;

        if (!examinationId || !this.examinationOptions().some((o) => o.value === examinationId)) {
            return;
        }

        this.form.controls.examinationId.setValue(examinationId, { emitEvent: false });
    }

    hasUnsavedChanges(): boolean {
        return this.form.dirty;
    }

    goBack(): void {
        if (!this.returnsToChargeList()) {
            void this.router.navigateByUrl(this.returnTarget.url);

            return;
        }

        const clientId = trimClientIdControlValue(this.form.controls.clientId.value);

        void this.router.navigate(['/panel/charges'], { queryParams: clientId ? { clientId } : {} });
    }

    /** Ücret listesinden ya da doğrudan gelindiyse liste seçili müşteriyle açılır; muayene, müşteri kartı gibi yerden gelindiyse oraya dönülür. */
    private returnsToChargeList(): boolean {
        return this.returnTarget.source === 'list' || this.returnTarget.url.split(/[?#]/)[0] === '/panel/charges';
    }

    onSubmit(thenCollectPayment = false): void {
        if (this.submitting() || this.ro.mutationBlocked()) {
            return;
        }

        this.submitError.set(null);

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const v = this.form.getRawValue();

        if (this.totalAmount() === null) {
            return;
        }

        const lines = v.lines.map((l) => ({ description: l.description, quantity: l.quantity!, unitPrice: l.unitPrice!, lineKind: l.lineKind, vatRate: l.vatRate }));
        const context = { clientId: v.clientId, petId: v.petId, visitId: v.visitId, examinationId: v.examinationId, requestId: this.requestId, dueDate: v.dueDate || null };
        // Tek satır tekli ücret ucuna, birden çok satır tek istekte atomik çok kalemli uca gider (ADR-056 K2).
        const save$: Observable<ChargeVm[]> =
            lines.length === 1
                ? this.chargesService.createCharge({ ...context, ...lines[0] }).pipe(map((r) => [r.charge]))
                : this.chargesService.createCharges({ ...context, lines }).pipe(map((r) => r.charges));

        this.submitting.set(true);
        save$.subscribe({
                next: (charges) => {
                    // Başarıda düğme kilitli kalır (sayfadan çıkılır); aynı requestId ile tekrar kayıt zaten oluşmaz.
                    const { id: chargeId, clientId, visitId, examinationId } = charges[0];

                    this.form.markAsPristine();

                    if (thenCollectPayment) {
                        // Tek ücret ödemede seçili gelir; birden çok ücrette müşteri ve geliş bağlamı yeter (açık ücretler listelenir).
                        void this.router.navigate(['/panel/payments/new'], {
                            queryParams: { clientId, ...(charges.length === 1 ? { chargeId } : {}), ...(visitId ? { visitId } : {}), ...(examinationId ? { examinationId } : {}) }
                        });

                        return;
                    }

                    if (!this.returnsToChargeList()) {
                        void this.router.navigateByUrl(this.returnTarget.url);

                        return;
                    }

                    void this.router.navigate(['/panel/charges'], { queryParams: { clientId, saved: '1' } });
                },
                error: (e: Error) => {
                    this.submitting.set(false);
                    this.submitError.set(panelHttpFailureMessage(e, 'Ücret kaydedilemedi.'));
                }
            });
    }

    /**
     * Müşteri veya hasta her değiştiğinde önceki istek iptal edilir; böylece geç gelen eski yanıt
     * (ör. adresten birlikte dolumda önce giden "yalnız müşteri" isteği) güncel listeyi ezemez.
     */
    private loadExaminations(clientId: string, petId = ''): void {
        this.examinationsSub?.unsubscribe();

        if (!this.canLinkExamination || !clientId) {
            this.loadingExaminations.set(false);

            return;
        }

        this.loadingExaminations.set(true);
        this.examinationsSub = this.examinationsService
            .getExaminations({ page: 1, pageSize: 50, clientId, petId: petId || undefined })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (r) => {
                    this.examinationOptions.set(
                        r.items.map((e) => ({
                            value: e.id,
                            label: `${formatUtcIsoAsLocalDateTimeDisplay(e.examinedAtUtc)} — ${e.petName} — ${e.visitReason}`
                        }))
                    );
                    this.loadingExaminations.set(false);
                    this.applyExaminationPreset();
                },
                error: () => {
                    this.examinationOptions.set([]);
                    this.loadingExaminations.set(false);
                }
            });
    }
}
