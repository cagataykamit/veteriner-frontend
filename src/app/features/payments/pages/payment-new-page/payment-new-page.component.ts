import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, of, switchMap } from 'rxjs';
import type { OverpaymentPreview } from '@/app/entities/payment/models/payment-create.model';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { injectReturnTarget } from '@/app/shared/utils/return-target.utils';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import type { ClientOpenChargeVm } from '@/app/entities/client/models/client-balance-vm.model';
import { mapPaymentUpsertFormToWriteRequest } from '@/app/entities/payment/data/payment.mapper';
import { PaymentsService } from '@/app/entities/payment/services/payments.service';
import {
    allocationAmountError,
    allocationTotal,
    buildAllocations,
    creditApplyError,
    PAYMENT_CURRENCY,
    receivedAmountError,
    receivedCreditAmount
} from '@/app/features/payments/utils/payment-allocation.utils';
import { CashRegisterSelectComponent } from '@/app/entities/cash-register/components/cash-register-select.component';
import { ClientCreditsService } from '@/app/entities/client-credit/services/client-credits.service';
import { CLIENT_CREDIT_PROBLEM_MESSAGES } from '@/app/entities/client-credit/utils/client-credit-error.utils';
import { PAYMENT_WRITE_METHOD_OPTIONS } from '@/app/entities/payment/utils/payment-method.utils';
import { type PaymentUpsertFieldErrors, parsePaymentUpsertHttpError } from '@/app/features/payments/utils/payment-upsert-validation-parse.utils';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { trimClientIdControlValue } from '@/app/shared/forms/client-pet-selection.utils';
import { messageFromHttpError, panelHttpFailureMessage, problemCodeFromHttpError } from '@/app/shared/utils/api-error.utils';
import { formatUtcIsoAsLocalDateDisplay, fromIstanbulDateTimeLocalInputToUtcIso, toIstanbulDateTimeLocalInputValue } from '@/app/shared/utils/date.utils';
import { dateTimeYearRangeValidator, effectiveDateTimeLocalInputMin } from '@/app/shared/utils/date-input-validation.utils';
import { PAYMENT_DATE_TOO_FAR_PAST_MESSAGE, paymentDateNotTooFarPastValidator, paymentDateTimeLocalMinAllowed } from '@/app/features/payments/utils/payment-date-validation.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { parseDecimalFormInput } from '@/app/shared/utils/decimal-form.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { AuthService } from '@/app/core/auth/auth.service';
import { EDOCUMENTS_ISSUE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { EDocumentsService } from '@/app/entities/e-document/services/e-documents.service';
import { FormsModule } from '@angular/forms';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { FocusFirstFieldDirective } from '@/app/shared/ui/focus-first-field/focus-first-field.directive';
import type { HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { FormFieldComponent } from '@/app/shared/forms/form-field/form-field.component';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';

/** Açık tutar bu arada değişti: güncel bakiye yeniden okunur, aynı `requestId` ile tekrar denemek güvenlidir. */
const STALE_BALANCE_CODES = new Set(['PaymentAllocations.ExceedsOutstanding', 'Payments.ConcurrencyConflict']);
const STALE_BALANCE_MESSAGE = 'Açık tutarlar değişti; güncel tutarlar yüklendi. Kontrol edip tekrar kaydedin.';
/** Krediden mahsupta kredi ya da açık tutar bu arada değişti: bakiye yeniden okunur, aynı `requestId` ile tekrar denemek güvenlidir. */
const STALE_CREDIT_CODES = new Set(['PaymentAllocations.ExceedsOutstanding', 'ClientCredits.ConcurrencyConflict', 'ClientCredits.InsufficientBalance']);
const STALE_CREDIT_MESSAGE = 'Kredi ya da açık tutarlar değişti; güncel tutarlar yüklendi. Kontrol edip tekrar deneyin.';
const DUPLICATE_MISMATCH_MESSAGE ='Bu form için ödeme daha önce kaydedilmiş olabilir. Ödeme listesini kontrol edin; gerekirse sayfayı yenileyip yeni bir ödeme girin.';

@Component({
    selector: 'app-payment-new-page',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterLink, ButtonModule, CheckboxModule, SelectModule, TableModule, AppPageHeaderComponent, ClientSearchComponent, DateInputComponent, TrDateTimePipe, CashRegisterSelectComponent, FocusFirstFieldDirective, FormFieldComponent, FormSubmitDirective, FormErrorSummaryComponent, ReadOnlyReasonDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header categoryLink="/panel/payments" categoryLinkLabel="Ödeme listesine dön" title="Yeni ödeme" description="Müşterinin açık ücretlerinden hangilerine ne kadar ödeme alındığını girin." />

        <div class="card">
            @if (ro.mutationBlocked()) {
                <p class="text-amber-700 dark:text-amber-300 text-sm mt-0 mb-4" role="status">İşletme salt okunur moddadır; kayıt oluşturulamaz.</p>
            }
            <p class="text-sm text-muted-color mt-0 mb-4">Aktif Klinik: {{ activeClinicLabel() }}</p>
            <form appFormSubmit appFocusFirstField [formGroup]="form" (ngSubmit)="onSubmit()">
                <app-form-error-summary />
                <div class="grid grid-cols-12 gap-4">
                    <app-form-field class="col-span-12 md:col-span-6" label="Müşteri" fieldId="clientId" [error]="apiFieldErrors().clientId ? apiFieldErrors().clientId : form.controls.clientId.invalid && form.controls.clientId.touched ? 'Müşteri seçimi zorunludur.' : null" [required]="true">
                        <app-client-search inputId="clientId" formControlName="clientId" />
                    </app-form-field>

                    @if (clientSelected() && !balanceLoading() && !balanceError() && creditBalance() > 0) {
                        <div class="col-span-12" data-testid="payment-credit">
                            <div class="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 rounded-lg bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800" role="status">
                                <span class="font-medium"><i class="pi pi-wallet mr-2" aria-hidden="true"></i>Kullanılabilir kredi: {{ money(creditBalance()) }}</span>
                                @if (openCharges().length > 0) {
                                    <span class="text-sm text-muted-color">Ücretlere tutar girip krediden kapatabilirsiniz; ödeme kaydı oluşmaz.</span>
                                    <button pButton type="button" size="small" class="ml-auto" [disabled]="!canApplyCredit() || busy() || ro.mutationBlocked()" (click)="applyCredit()">
                                        <i class="p-button-icon" [class]="applyingCredit() ? 'pi pi-spin pi-spinner' : 'pi pi-wallet'"></i>Krediden öde
                                    </button>
                                }
                            </div>
                            @if (creditLimitError(); as err) {
                                <small class="text-danger block mt-1">{{ err }}</small>
                            }
                            @if (creditError()) {
                                <p class="text-danger mt-2 mb-0" role="alert">{{ creditError() }}</p>
                            }
                        </div>
                    }

                    <div class="col-span-12">
                        <span class="block text-sm font-medium text-muted-color mb-2">Hangi ücrete?{{ prepayment() ? '' : ' *' }}</span>
                        @if (!clientSelected()) {
                            <p class="text-sm text-muted-color m-0">Önce müşteriyi seçin.</p>
                        } @else if (balanceLoading()) {
                            <p class="text-sm text-muted-color m-0" role="status">Açık ücretler yükleniyor…</p>
                        } @else if (balanceError()) {
                            <p class="text-danger m-0" role="alert">{{ balanceError() }}</p>
                        } @else if (openCharges().length === 0) {
                            @if (prepayment()) {
                                <p class="text-sm m-0" role="status" data-testid="payment-prepayment">
                                    Avans (peşin ödeme): alınan tutarın tamamı müşteri kredisine yazılır; sonraki ücretler krediden kapatılabilir.
                                    <button pButton type="button" size="small" severity="secondary" [text]="true" (click)="setPrepayment(false)">Vazgeç</button>
                                </p>
                            } @else {
                                <p class="text-sm m-0" role="status">
                                    Bu müşterinin açık ücreti yok. Ödemeyi bir ücrete bağlamak için önce
                                    <a [routerLink]="['/panel/charges/new']" [queryParams]="chargeNewQueryParams()" class="text-primary font-medium no-underline">ücret ekleyin</a>
                                    ya da peşin alınan tutarı avans olarak kaydedin.
                                </p>
                                <button pButton type="button" size="small" severity="secondary" [outlined]="true" class="mt-2" (click)="setPrepayment(true)" data-testid="payment-prepayment-start">
                                    <i class="p-button-icon pi pi-wallet"></i>Avans/peşin ödeme olarak kaydet
                                </button>
                            }
                        } @else {
                            <div class="flex flex-wrap items-center gap-3 mb-2">
                                <span class="font-medium" data-testid="payment-total-outstanding">Toplam borç {{ money(totalOutstanding()) }}</span>
                                <button pButton type="button" size="small" severity="secondary" [outlined]="true" (click)="fillAllOutstanding()" data-testid="payment-fill-all">
                                    <i class="p-button-icon pi pi-check-square"></i>Tamamını al
                                </button>
                            </div>
                            <div class="overflow-x-auto table-stack-phone">
                                <p-table [value]="openCharges()" dataKey="chargeId" size="small" [tableStyle]="{ 'min-width': '44rem' }">
                                    <ng-template #header>
                                        <tr>
                                            <th>Ücret</th>
                                            <th>Tarih</th>
                                            <th class="text-right">Kalan</th>
                                            <th class="text-right" style="width: 14rem">Bu ödemeden</th>
                                        </tr>
                                    </ng-template>
                                    <ng-template #body let-row>
                                        <tr>
                                            <td>
                                                <div class="break-words max-sm:font-medium">{{ row.description }}</div>
                                                @if (row.petName) {
                                                    <div class="text-sm text-muted-color">{{ row.petName }}</div>
                                                }
                                            </td>
                                            <td class="whitespace-nowrap" data-label="Tarih">{{ row.createdAtUtc | trDateTime }}</td>
                                            <td class="text-right whitespace-nowrap" data-label="Kalan">{{ money(row.outstandingAmount) }}</td>
                                            <td class="text-right" data-label="Bu ödemeden">
                                                <div class="flex items-center justify-end max-sm:justify-start gap-2">
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        inputmode="decimal"
                                                        class="p-inputtext p-component w-28 text-right"
                                                        [attr.aria-label]="'Ödenecek tutar: ' + row.description"
                                                        [value]="amountOf(row)"
                                                        (input)="onAmountInput(row, $any($event.target).value)"
                                                    />
                                                    <button pButton type="button" size="small" severity="secondary" [text]="true" (click)="fillOutstanding(row)">Tamamı</button>
                                                </div>
                                                @if (rowError(row); as err) {
                                                    <small class="text-danger">{{ err }}</small>
                                                }
                                            </td>
                                        </tr>
                                    </ng-template>
                                </p-table>
                            </div>
                        }
                    </div>

                    @if (!prepayment()) {
                        <div class="col-span-12 md:col-span-6 lg:col-span-3">
                            <span class="block text-sm font-medium text-muted-color mb-2">Seçilen ücretlerin toplamı</span>
                            <div class="p-inputtext p-component w-full font-semibold" aria-live="polite">{{ money(total()) }}</div>
                        </div>
                    }
                    <div class="col-span-12 md:col-span-6 lg:col-span-3">
                        <label for="receivedAmount" class="block text-sm font-medium text-muted-color mb-2">Alınan tutar{{ prepayment() ? ' *' : '' }}</label>
                        <input
                            id="receivedAmount"
                            type="number"
                            step="0.01"
                            min="0"
                            inputmode="decimal"
                            class="p-inputtext p-component w-full text-right"
                            [placeholder]="prepayment() ? '' : money(total())"
                            [value]="receivedInput() ?? ''"
                            (input)="onReceivedInput($any($event.target).value)"
                        />
                        @if (receivedError(); as err) {
                            <small class="text-danger block">{{ err }}</small>
                        } @else if (apiFieldErrors().amount) {
                            <small class="text-danger block">{{ apiFieldErrors().amount }}</small>
                        } @else if (creditAmount() > 0 && !prepayment()) {
                            <!-- Fazla tutarın dağılımı kaydetmeden önce (süreç denetimi 31): önce açık borçlara (en eskiden), kalanı krediye. -->
                            <div class="text-sm" data-testid="payment-overpayment" aria-live="polite">
                                @if (overpaymentPreview(); as pv) {
                                    @if (pv.added.length > 0) {
                                        <span class="block font-medium">Fazlası ({{ money(creditAmount()) }}) önce açık borçlara sayılır:</span>
                                        <ul class="m-0 my-1 pl-4" data-testid="payment-overpayment-added">
                                            @for (a of pv.added; track a.chargeId) {
                                                <li>{{ dateText(a.chargedAtUtc) }} · {{ a.description }} — {{ money(a.amount) }}</li>
                                            }
                                        </ul>
                                        @if (pv.creditAmount > 0) {
                                            <span class="block">Kalan {{ money(pv.creditAmount) }} müşteri kredisine yazılır.</span>
                                        }
                                    } @else {
                                        <span class="block font-medium">Fazlası ({{ money(creditAmount()) }}) müşteri kredisine yazılır.</span>
                                    }
                                } @else {
                                    <span class="block text-muted-color">Fazlasının dağılımı hesaplanıyor…</span>
                                }
                            </div>
                        } @else {
                            <small class="text-muted-color block">{{ prepayment() ? 'Tamamı müşteri kredisine yazılır; yalnız ₺.' : 'Boş bırakılırsa seçilen ücretlerin toplamı alınır; yalnız ₺.' }}</small>
                        }
                    </div>
                    <app-form-field class="col-span-12 md:col-span-6 lg:col-span-3" label="Yöntem" fieldId="method" [error]="apiFieldErrors().method ? apiFieldErrors().method : null" [required]="true">
                        <p-select inputId="method" [options]="methodOptions" formControlName="method" optionLabel="label" optionValue="value" class="w-full" />
                    </app-form-field>
                    <app-cash-register-select fieldClass="col-span-12 md:col-span-6 lg:col-span-3" [clinicId]="activeClinicId" [method]="methodValue()" [(value)]="cashRegisterId" [disabled]="busy()" />
                    <app-form-field class="col-span-12 md:col-span-6 lg:col-span-3" label="Ödeme tarihi / saati" fieldId="paidAtLocal" [error]="form.controls.paidAtLocal.hasError('dateYearInvalid') && form.controls.paidAtLocal.touched ? 'Yıl 4 haneli olmalıdır.' : form.controls.paidAtLocal.hasError('paymentDateTooFarPast') && form.controls.paidAtLocal.touched ? paymentDateTooFarPastMessage : apiFieldErrors().paidAtLocal ? apiFieldErrors().paidAtLocal : form.controls.paidAtLocal.hasError('required') && form.controls.paidAtLocal.touched ? 'Ödeme tarihi / saati zorunludur.' : null" [required]="true">
                        <app-date-input inputId="paidAtLocal" type="datetime-local" formControlName="paidAtLocal" [min]="paymentDateMinAllowed" limit="past" />
                    </app-form-field>
                    <app-form-field class="col-span-12" label="Not" fieldId="note" [error]="apiFieldErrors().note ? apiFieldErrors().note : null">
                        <textarea id="note" rows="3" class="w-full p-inputtext p-component" formControlName="note"></textarea>
                    </app-form-field>
                </div>

                @if (submitError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                }

                @if (eDocumentAvailable()) {
                    <div class="flex items-center gap-2 mt-4" data-testid="payment-edoc">
                        <p-checkbox inputId="paymentIssueEDocument" [binary]="true" [ngModel]="issueEDocument()" (ngModelChange)="issueEDocument.set($event)" [ngModelOptions]="{ standalone: true }" />
                        <label for="paymentIssueEDocument" class="text-sm">e-Belge kes <span class="text-muted-color">(tamamen ödenen ücretler için)</span></label>
                    </div>
                }

                <div class="flex flex-wrap gap-2 mt-4">
                    <button pButton type="submit" [disabled]="busy() || ro.mutationBlocked()" appReadOnlyReason><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>{{ copy.buttonSave }}</button>
                    <button pButton type="button" severity="secondary" (click)="goBack()" [disabled]="busy()"><i class="p-button-icon pi pi-times"></i>{{ copy.buttonCancel }}</button>
                </div>
            </form>
        </div>
    `
})
export class PaymentNewPageComponent implements OnInit, HasUnsavedChanges {
    readonly copy = PANEL_COPY;
    protected readonly paymentDateTooFarPastMessage = PAYMENT_DATE_TOO_FAR_PAST_MESSAGE;

    private readonly fb = inject(FormBuilder);
    private readonly paymentsService = inject(PaymentsService);
    private readonly clientsService = inject(ClientsService);
    private readonly clientCreditsService = inject(ClientCreditsService);
    private readonly router = inject(Router);
    /** İptal: geldiği yer (`returnUrl`, önceki sayfa, bağlamdaki kart), yoksa liste. */
    private readonly returnTarget = injectReturnTarget('/panel/payments');
    private readonly route = inject(ActivatedRoute);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);
    private readonly eDocuments = inject(EDocumentsService);
    /** Ödeme alınca e-belge (ADR-036 AK-4, 2026-11-11): entegratör bağlıysa görünür; varsayılan klinik e-Belge ayarından. */
    readonly eDocumentAvailable = signal(false);
    readonly issueEDocument = signal(false);

    /** Form başına bir kez üretilir; hata sonrası yeniden denemede de aynı kalır (ikinci ödeme oluşmaz). */
    private readonly requestId = crypto.randomUUID();
    /** Krediden mahsup için ayrı anahtar (ayrı uç); aynı kuralla form başına bir. */
    private readonly creditRequestId = crypto.randomUUID();

    /** Muayene/geliş bağlamı yalnız bağlamın müşterisi seçiliyken geçerlidir. */
    private context: { clientId: string; examinationId: string | null; visitId: string | null; chargeId: string | null } | null = null;

    /** Ödeme zamanı alt sınırı sayfa açılışında bir kez hesaplanır: şablonda her değişiklik algılama turunda yeniden hesaplanınca dakika sınırında NG0100 veriyordu. 7 gün kuralını doğrulayıcı (paymentDateNotTooFarPastValidator) her an uygular. */
    readonly paymentDateMinAllowed = effectiveDateTimeLocalInputMin(paymentDateTimeLocalMinAllowed());
    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);

    readonly activeClinicLabel = signal<string>('Belirlenmedi');
    readonly apiFieldErrors = signal<PaymentUpsertFieldErrors>({});

    readonly clientIdValue = signal('');
    readonly clientSelected = computed(() => this.clientIdValue() !== '');
    /** "Ücret ekleyin" bağlantısı: müşteri yanında bilinen geliş de taşınır (Yeni ücret'te yeniden seçmek gerekmesin). */
    readonly chargeNewQueryParams = computed(() => ({ clientId: this.clientIdValue(), ...(this.context?.visitId ? { visitId: this.context.visitId } : {}) }));
    readonly balanceLoading = signal(false);
    readonly balanceError = signal<string | null>(null);
    /** Aktif kliniğin açık ücretleri (başka klinik ücretine tahsis edilemez). */
    readonly openCharges = signal<ClientOpenChargeVm[]>([]);
    private readonly amounts = signal<Record<string, number | null>>({});
    /** Tutar satırları, alınan tutar ve avans seçimi formda değil; kullanıcı değiştirdiyse kaydedilmemiş sayılır (bağlamdan dolan tutar sayılmaz). */
    private allocationEdited = false;

    readonly allocations = computed(() => buildAllocations(this.openCharges(), this.amounts()));
    readonly total = computed(() => allocationTotal(this.allocations()));
    /** Açık ücretlerin kalanı toplamı (tek tıkla tamamını alma, H2). */
    readonly totalOutstanding = computed(() => this.openCharges().reduce((sum, c) => sum + c.outstandingAmount, 0));
    private readonly hasRowErrors = computed(() => this.openCharges().some((c) => this.rowError(c) !== null));
    private readonly formValid = signal(false);

    /** Açık ücreti olmayan müşteride tutarın tamamı avans (kredi) olarak kaydedilir. */
    readonly prepayment = signal(false);
    /** "Alınan tutar"; boşsa (`null`) seçilen ücretlerin toplamı alınmış sayılır. */
    readonly receivedInput = signal<number | null>(null);
    readonly receivedError = computed(() => receivedAmountError(this.receivedInput(), this.total()));
    private readonly received = computed(() => this.receivedInput() ?? this.total());
    readonly creditAmount = computed(() => receivedCreditAmount(this.received(), this.total()));
    /** Fazla ödemenin sunucu önizlemesi; fazla yoksa null. Kayıt aynı kuralla dağılır. */
    readonly overpaymentPreview = signal<OverpaymentPreview | null>(null);
    readonly dateText = formatUtcIsoAsLocalDateDisplay;
    private readonly overpaymentInput = computed(() => {
        const credit = this.creditAmount();
        const clientId = this.clientIdValue();
        const clinicId = this.activeClinicId;

        return credit > 0 && !this.prepayment() && clientId && clinicId ? { clinicId, clientId, allocations: this.allocations(), creditAmount: credit } : null;
    });
    readonly canSubmit = computed(
        () =>
            this.formValid() &&
            !this.hasRowErrors() &&
            !this.balanceLoading() &&
            !this.receivedError() &&
            (this.prepayment() ? this.openCharges().length === 0 && this.received() > 0 : this.total() > 0)
    );

    /** Aktif klinikteki kullanılabilir kredi (bakiye ucundan); ödeme ekranı önce krediyi önerir. */
    readonly creditBalance = signal(0);
    readonly applyingCredit = signal(false);
    readonly creditError = signal<string | null>(null);
    readonly creditLimitError = computed(() => creditApplyError(this.total(), this.creditBalance()));
    readonly canApplyCredit = computed(() => this.creditBalance() > 0 && this.total() > 0 && !this.hasRowErrors() && !this.creditLimitError() && !this.balanceLoading());
    readonly busy = computed(() => this.submitting() || this.applyingCredit());

    readonly methodOptions = [...PAYMENT_WRITE_METHOD_OPTIONS];
    /** Nakitte kasa sorulur (TIER-008); boşsa sunucu Ana kasayı kullanır. */
    readonly methodValue = signal('cash');
    readonly cashRegisterId = signal<string | null>(null);
    readonly activeClinicId = this.auth.getClinicId()?.trim() || null;

    private readonly overpaymentSub = toObservable(this.overpaymentInput)
        .pipe(
            debounceTime(300),
            switchMap((input) => {
                this.overpaymentPreview.set(null);

                return input ? this.paymentsService.previewOverpayment(input).pipe(catchError(() => of(null))) : of(null);
            }),
            takeUntilDestroyed()
        )
        .subscribe((pv) => this.overpaymentPreview.set(pv));

    readonly form = this.fb.nonNullable.group({
        clientId: ['', Validators.required],
        method: ['cash', Validators.required],
        paidAtLocal: [toIstanbulDateTimeLocalInputValue(new Date().toISOString()), [Validators.required, dateTimeYearRangeValidator(), paymentDateNotTooFarPastValidator()]],
        note: ['']
    });

    readonly money = (amount: number | null) => formatMoney(amount, PAYMENT_CURRENCY);

    ngOnInit(): void {
        this.loadEDocumentDefaults();
        this.activeClinicLabel.set(this.auth.getClinicName() ?? this.auth.getClinicId() ?? 'Belirlenmedi');
        this.form.statusChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.formValid.set(this.form.valid));
        this.form.controls.method.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((m) => this.methodValue.set(m));
        this.formValid.set(this.form.valid);
        this.form.controls.clientId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((clientId) => {
            this.submitError.set(null);

            if (clientId === null || clientId === undefined) {
                this.form.controls.clientId.setValue('', { emitEvent: false });
            }

            const id = trimClientIdControlValue(this.form.controls.clientId.value);

            this.clientIdValue.set(id);

            if (this.context && this.context.clientId !== id) {
                this.context = null;
            }

            if (!id) {
                this.resetCharges();

                return;
            }

            this.loadBalance(id);
        });
        this.applyRouteContext();
    }

    hasUnsavedChanges(): boolean {
        return this.form.dirty || this.allocationEdited;
    }

    goBack(): void {
        void this.router.navigateByUrl(this.returnTarget.url);
    }

    amountOf(row: ClientOpenChargeVm): number | string {
        return this.amounts()[row.chargeId] ?? '';
    }

    onAmountInput(row: ClientOpenChargeVm, raw: string): void {
        this.allocationEdited = true;
        this.amounts.update((a) => ({ ...a, [row.chargeId]: parseDecimalFormInput(raw) }));
    }

    fillAllOutstanding(): void {
        this.allocationEdited = true;
        this.amounts.set(Object.fromEntries(this.openCharges().map((c) => [c.chargeId, c.outstandingAmount])));
    }

    fillOutstanding(row: ClientOpenChargeVm): void {
        this.allocationEdited = true;
        this.amounts.update((a) => ({ ...a, [row.chargeId]: row.outstandingAmount }));
    }

    rowError(row: ClientOpenChargeVm): string | null {
        return allocationAmountError(this.amounts()[row.chargeId], row.outstandingAmount);
    }

    onReceivedInput(raw: string): void {
        this.allocationEdited = true;
        this.receivedInput.set(parseDecimalFormInput(raw));
    }

    setPrepayment(on: boolean): void {
        this.allocationEdited = true;
        this.prepayment.set(on);
        this.receivedInput.set(null);
        this.submitError.set(null);
    }

    /** Seçilen ücret tutarları krediden kapatılır (ödeme oluşmaz); başarıda müşteri kartına dönülür, kart bilgi mesajını gösterir. */
    applyCredit(): void {
        if (this.busy() || this.ro.mutationBlocked() || !this.canApplyCredit()) {
            return;
        }

        const clientId = this.clientIdValue();

        this.creditError.set(null);
        this.submitError.set(null);
        this.applyingCredit.set(true);
        this.clientCreditsService.applyCredit(clientId, this.creditRequestId, this.allocations()).subscribe({
            next: () => {
                // Başarıda düğme kilitli kalır (sayfadan çıkılır); aynı requestId ile tekrar mahsup zaten yazılmaz.
                this.markSaved();
                void this.router.navigate(['/panel/clients', clientId], { queryParams: { creditApplied: '1' } });
            },
            error: (e: unknown) => {
                this.applyingCredit.set(false);

                if (!(e instanceof HttpErrorResponse)) {
                    this.creditError.set(e instanceof Error ? e.message : 'Krediden ödenemedi.');

                    return;
                }

                const code = problemCodeFromHttpError(e);

                if (code && STALE_CREDIT_CODES.has(code)) {
                    this.creditError.set(STALE_CREDIT_MESSAGE);
                    this.loadBalance(clientId, true);

                    return;
                }

                this.creditError.set(messageFromHttpError(e, 'Krediden ödenemedi.', CLIENT_CREDIT_PROBLEM_MESSAGES));
            }
        });
    }

    onSubmit(): void {
        if (this.busy() || this.ro.mutationBlocked()) {
            return;
        }

        this.submitError.set(null);
        this.apiFieldErrors.set({});

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        if (!this.canSubmit()) {
            this.submitError.set(this.prepayment() ? 'Geçerli bir alınan tutar girin.' : 'En az bir ücrete geçerli bir tutar girin.');

            return;
        }

        const v = this.form.getRawValue();
        const clinicId = this.auth.getClinicId()?.trim() ?? '';

        if (!clinicId) {
            this.submitError.set('Aktif klinik bulunamadı. Lütfen yeniden giriş yapın.');

            return;
        }

        const paidAtLocal = v.paidAtLocal?.trim() ?? '';
        const paidAtUtc = fromIstanbulDateTimeLocalInputToUtcIso(paidAtLocal);

        if (!paidAtUtc) {
            this.submitError.set('Geçerli bir ödeme tarihi / saati seçin.');

            return;
        }

        const payload = {
            ...mapPaymentUpsertFormToWriteRequest({
                clinicId,
                clientId: v.clientId,
                examinationId: this.context?.examinationId,
                amount: this.received(),
                currency: PAYMENT_CURRENCY,
                method: v.method,
                paidAtUtc,
                note: v.note
            }),
            requestId: this.requestId,
            allocations: this.allocations(),
            creditAmount: this.creditAmount(),
            cashRegisterId: v.method === 'cash' ? this.cashRegisterId() : null
        };

        this.submitting.set(true);
        this.paymentsService.createPayment(payload).subscribe({
            next: ({ id }) => {
                // Başarıda düğme kilitli kalır (sayfadan çıkılır); aynı requestId ile tekrar kayıt zaten oluşmaz.
                this.markSaved();

                if (!this.eDocumentAvailable() || !this.issueEDocument()) {
                    void this.router.navigate(['/panel/payments', id], { queryParams: { saved: '1' } });

                    return;
                }

                // Ödeme kaydedildi; belge hatası ödemeyi geri almaz, sonuç detay sayfasında bildirilir.
                this.eDocuments.issueFromPayment(id).subscribe({
                    next: (r) => {
                        const failed = r.skipped.length > 0 || r.documents.some((d) => d.status === 'Failed');
                        const eDocument = failed ? 'failed' : r.documents.length > 0 ? 'issued' : 'none';

                        void this.router.navigate(['/panel/payments', id], { queryParams: { saved: '1', eDocument } });
                    },
                    error: () => void this.router.navigate(['/panel/payments', id], { queryParams: { saved: '1', eDocument: 'failed' } })
                });
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    this.handleHttpError(e);

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Kayıt oluşturulamadı.');
            }
        });
    }

    private markSaved(): void {
        this.form.markAsPristine();
        this.allocationEdited = false;
    }

    /** Entegratör bağlıysa ve belge kesme izni varsa seçenek görünür; varsayılan klinik ayarından. Hata olursa seçenek gizli kalır. */
    private loadEDocumentDefaults(): void {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId || !this.auth.hasOperationClaim(EDOCUMENTS_ISSUE_CLAIM)) {
            return;
        }

        this.eDocuments
            .reminders()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (r) => {
                    if (!r.connected) {
                        return;
                    }

                    this.eDocumentAvailable.set(true);
                    this.eDocuments
                        .getSettings(clinicId)
                        .pipe(takeUntilDestroyed(this.destroyRef))
                        .subscribe({ next: (s) => this.issueEDocument.set(s.issueOnPaymentByDefault), error: () => undefined });
                },
                error: () => undefined
            });
    }

    private handleHttpError(e: HttpErrorResponse): void {
        const code = problemCodeFromHttpError(e);

        if (code && STALE_BALANCE_CODES.has(code)) {
            this.submitError.set(STALE_BALANCE_MESSAGE);
            this.loadBalance(this.clientIdValue(), true);

            return;
        }

        if (code === 'Payments.DuplicateRequestMismatch') {
            this.submitError.set(DUPLICATE_MISMATCH_MESSAGE);

            return;
        }

        const parsed = parsePaymentUpsertHttpError(e);

        this.apiFieldErrors.set(parsed.fieldErrors);
        this.submitError.set(Object.keys(parsed.fieldErrors).length > 0 ? null : parsed.summaryMessage);
    }

    /** Muayene/geliş ekranlarından gelen bağlam: müşteri ön seçilir, o muayene/gelişin ücretleri dolu gelir. */
    private applyRouteContext(): void {
        const q = this.route.snapshot.queryParamMap;
        const clientId = q.get('clientId')?.trim() ?? '';

        if (!clientId) {
            return;
        }

        this.context = {
            clientId,
            examinationId: q.get('examinationId')?.trim() || null,
            visitId: q.get('visitId')?.trim() || null,
            chargeId: q.get('chargeId')?.trim() || null
        };
        this.form.controls.clientId.setValue(clientId);
    }

    private resetCharges(): void {
        this.openCharges.set([]);
        this.amounts.set({});
        this.creditBalance.set(0);
        this.creditError.set(null);
        this.prepayment.set(false);
        this.receivedInput.set(null);
        this.balanceError.set(null);
        this.balanceLoading.set(false);
    }

    private loadBalance(clientId: string, keepAmounts = false): void {
        const clinicId = this.auth.getClinicId()?.trim() ?? '';

        if (!keepAmounts) {
            this.resetCharges();
        }

        this.balanceLoading.set(true);
        this.balanceError.set(null);
        this.clientsService.getClientBalance(clientId).subscribe({
            next: (b) => {
                if (clientId !== this.clientIdValue()) {
                    return;
                }

                const charges = b.openCharges.filter((c) => c.clinicId === clinicId);

                this.openCharges.set(charges);
                this.creditBalance.set(b.creditBalance);

                if (charges.length > 0) {
                    this.prepayment.set(false);
                }

                this.amounts.update((a) => (keepAmounts ? this.keepEnteredAmounts(charges, a) : this.contextAmounts(charges)));
                this.balanceLoading.set(false);
            },
            error: (e: Error) => {
                if (clientId !== this.clientIdValue()) {
                    return;
                }

                this.balanceError.set(panelHttpFailureMessage(e, 'Açık ücretler yüklenemedi.'));
                this.balanceLoading.set(false);
            }
        });
    }

    /** Bağlamdaki ücret, muayene veya gelişe ait açık ücretler tam tutarla dolu başlar; bağlam yoksa boş. */
    private contextAmounts(charges: ClientOpenChargeVm[]): Record<string, number | null> {
        const ctx = this.context;
        const filled: Record<string, number | null> = {};

        if (!ctx || (!ctx.chargeId && !ctx.examinationId && !ctx.visitId)) {
            return filled;
        }

        for (const c of charges) {
            const matches = ctx.chargeId ? c.chargeId === ctx.chargeId : ctx.examinationId ? c.examinationId === ctx.examinationId : c.visitId === ctx.visitId;

            if (matches) {
                filled[c.chargeId] = c.outstandingAmount;
            }
        }

        return filled;
    }

    /** Yeniden okumada girilen tutarlar korunur (kapanmış ücretinki atılır); yeni kalanı aşan tutar satır hatası gösterir. */
    private keepEnteredAmounts(charges: ClientOpenChargeVm[], previous: Record<string, number | null>): Record<string, number | null> {
        const kept: Record<string, number | null> = {};

        for (const c of charges) {
            if (previous[c.chargeId] != null) {
                kept[c.chargeId] = previous[c.chargeId];
            }
        }

        return kept;
    }
}
