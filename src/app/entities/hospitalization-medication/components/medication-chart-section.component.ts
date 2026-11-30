import { Component, computed, effect, inject, input, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import type { Observable } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { AuthService } from '@/app/core/auth/auth.service';
import { ADMINISTRATIONS_CORRECT_CLAIM, ADMINISTRATIONS_CREATE_CLAIM, HOSPITALIZATIONS_READ_CLAIM, HOSPITALIZATIONS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { MedicationOrderDialogComponent } from '@/app/entities/hospitalization-medication/components/medication-order-dialog.component';
import type { MedicationChartDto, MedicationOrderDto, MedicationSlotDto } from '@/app/entities/hospitalization-medication/models/medication-chart.model';
import { HospitalizationMedicationService } from '@/app/entities/hospitalization-medication/services/hospitalization-medication.service';
import { isRecordedSlot, MEDICATION_SLOT_STATE_LABELS, medicationChartRows, medicationOrderSummary } from '@/app/entities/hospitalization-medication/utils/medication-chart.utils';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { dateTimeYearRangeValidator } from '@/app/shared/utils/date-input-validation.utils';
import {
    addGregorianDaysToYmd,
    formatTimeDisplay,
    formatWeekdayDayMonthDisplay,
    fromIstanbulDateTimeLocalInputToUtcIso,
    toIstanbulDateInputValue,
    toIstanbulDateTimeLocalInputValue
} from '@/app/shared/utils/date.utils';

const NOTE_MAX = 1000;

type ReasonAction = { kind: 'skip'; order: MedicationOrderDto; slot: MedicationSlotDto } | { kind: 'void'; order: MedicationOrderDto; slot: MedicationSlotDto } | { kind: 'stop'; order: MedicationOrderDto };

/**
 * Yatışın günlük uygulama çizelgesi (süreç denetimi bulgu 38, `HOSPITALIZATION_MODEL_API_CONTRACT.md` §12): talimatlar ve günün planlı dozları;
 * her doz "Uygulandı" ya da gerekçeyle "Atla" ile kaydedilir, yanlış kayıt gerekçeyle geri alınır. Stoklu ürünün dozu sunucuda mevcut uygulama
 * kuralıyla stoktan düşer (ek izin `Administrations.Create`, geri almada `Administrations.Correct`). Okuma izni yoksa hiç çizilmez.
 */
@Component({
    selector: 'app-medication-chart-section',
    standalone: true,
    imports: [ReactiveFormsModule, ButtonModule, DialogModule, DateInputComponent, AppEmptyStateComponent, AppErrorStateComponent, AppLoadingStateComponent, ReasonConfirmDialogComponent, MedicationOrderDialogComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (canRead) {
            <section class="card" aria-labelledby="medication-chart-title" data-testid="medication-chart-section">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h5 id="medication-chart-title" class="m-0">Uygulama çizelgesi</h5>
                    <div class="flex flex-wrap items-center gap-2">
                        <button pButton type="button" size="small" class="p-button-text p-button-secondary" (click)="shiftDay(-1)" aria-label="Önceki gün" data-testid="medication-chart-prev"><i class="pi pi-chevron-left"></i></button>
                        <span class="text-sm font-medium min-w-36 text-center" data-testid="medication-chart-day">{{ dayLabel() }}</span>
                        <button pButton type="button" size="small" class="p-button-text p-button-secondary" (click)="shiftDay(1)" aria-label="Sonraki gün" data-testid="medication-chart-next"><i class="pi pi-chevron-right"></i></button>
                        @if (!isToday()) {
                            <button pButton type="button" size="small" class="p-button-text" (click)="goToday()">Bugün</button>
                        }
                        @if (canManage() && chart()?.isActive) {
                            <button pButton type="button" size="small" (click)="orderDialogVisible.set(true)" data-testid="medication-order-add"><i class="p-button-icon pi pi-plus"></i>Tedavi ekle</button>
                        }
                    </div>
                </div>
                <p class="text-sm text-muted-color mt-0 mb-3">Planlı dozlar talimattan hesaplanır. Stoklu ürünün uygulanan dozu stoktan düşer; atlanan doz gerekçe ister.</p>

                @if (error()) {
                    <app-error-state [detail]="error()!" (retry)="reload()" />
                } @else if (loading() && !chart()) {
                    <app-loading-state message="Çizelge yükleniyor…" />
                } @else if (rows().length === 0) {
                    <app-empty-state message="Bu yatış için ilaç ya da tedavi talimatı yok." />
                } @else {
                    <div class="flex flex-col gap-3" [class.opacity-60]="loading()" [attr.aria-busy]="loading()">
                        @for (row of rows(); track row.order.id) {
                            <div class="rounded-lg border border-surface-200 dark:border-surface-700 p-3" data-testid="medication-order-row">
                                <div class="flex flex-wrap items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <span class="font-medium">{{ row.order.name }}</span>
                                        <span class="text-sm text-muted-color"> · {{ summary(row.order) }}</span>
                                        @if (row.order.stoppedAtUtc) {
                                            <span class="text-sm text-muted-color" data-testid="medication-order-stopped"> · durduruldu {{ time(row.order.stoppedAtUtc) }}</span>
                                        }
                                        @if (row.order.notes) {
                                            <p class="text-sm text-muted-color mt-1 mb-0 whitespace-pre-wrap">{{ row.order.notes }}</p>
                                        }
                                    </div>
                                    @if (canManage() && chart()?.isActive && !row.order.stoppedAtUtc) {
                                        <button pButton type="button" size="small" class="p-button-text p-button-secondary" (click)="openReason({ kind: 'stop', order: row.order })" data-testid="medication-order-stop"><i class="pi pi-stop-circle"></i>Durdur</button>
                                    }
                                </div>
                                @if (row.slots.length === 0) {
                                    <p class="text-sm text-muted-color mt-2 mb-0">Bu gün planlı doz yok.</p>
                                } @else {
                                    <ul class="list-none m-0 mt-2 p-0 flex flex-col gap-2">
                                        @for (slot of row.slots; track slot.scheduledAtUtc) {
                                            <li class="flex flex-wrap items-center gap-2 text-sm" [attr.data-state]="slot.state" data-testid="medication-slot">
                                                <span class="font-medium tabular-nums w-12">{{ time(slot.scheduledAtUtc) }}</span>
                                                <span class="rounded px-2 py-0.5 text-xs font-medium" [class]="stateClass(slot)">{{ stateLabel(slot) }}</span>
                                                @if (isRecorded(slot)) {
                                                    <span class="text-muted-color">
                                                        {{ time(slot.performedAtUtc) }}
                                                        @if (slot.performedByName) {
                                                            · {{ slot.performedByName }}
                                                        }
                                                        @if (slot.skipReason) {
                                                            · {{ slot.skipReason }}
                                                        }
                                                        @if (slot.note) {
                                                            · {{ slot.note }}
                                                        }
                                                    </span>
                                                }
                                                <span class="ml-auto flex gap-1">
                                                    @if (!isRecorded(slot) && canRecord(row.order)) {
                                                        <button pButton type="button" size="small" (click)="openAdminister(row.order, slot)" data-testid="medication-slot-administer"><i class="pi pi-check"></i>Uygulandı</button>
                                                        <button pButton type="button" size="small" class="p-button-outlined p-button-secondary" (click)="openReason({ kind: 'skip', order: row.order, slot })" data-testid="medication-slot-skip">Atla</button>
                                                    }
                                                    @if (isRecorded(slot) && canVoid(slot)) {
                                                        <button pButton type="button" size="small" class="p-button-text p-button-secondary" (click)="openReason({ kind: 'void', order: row.order, slot })" data-testid="medication-slot-void"><i class="pi pi-undo"></i>Geri al</button>
                                                    }
                                                </span>
                                            </li>
                                        }
                                    </ul>
                                }
                            </div>
                        }
                    </div>
                }
            </section>

            <app-medication-order-dialog [(visible)]="orderDialogVisible" [hospitalizationId]="hospitalizationId()" (saved)="reload()" />

            <p-dialog header="Doz uygulandı" [modal]="true" [closable]="!administering()" [style]="{ width: 'min(28rem, 95vw)' }" [draggable]="false" [(visible)]="administerVisible">
                @if (administerTarget(); as t) {
                    <p class="mt-0 mb-1 font-medium">{{ t.order.name }} · planlı {{ time(t.slot.scheduledAtUtc) }}</p>
                    @if (t.order.productId) {
                        <p class="mt-0 mb-4 text-sm text-muted-color">Kayıtla birlikte stoktan düşer (parti otomatik seçilir) ve ücreti bekleyen işlere eklenir.</p>
                    }
                }
                <form [formGroup]="administerForm" (ngSubmit)="submitAdminister()" id="medication-administer-form">
                    <label for="md-at" class="block text-sm font-medium text-muted-color mb-2">Uygulama zamanı</label>
                    <app-date-input inputId="md-at" type="datetime-local" formControlName="administeredAtLocal" />
                    <label for="md-note" class="block text-sm font-medium text-muted-color mt-3 mb-2">Not</label>
                    <textarea id="md-note" rows="2" class="w-full p-inputtext p-component" formControlName="note" [attr.maxlength]="noteMax"></textarea>
                    @if (administerError()) {
                        <p class="text-danger mt-3 mb-0" role="alert" data-testid="medication-administer-error">{{ administerError() }}</p>
                    }
                </form>
                <ng-template #footer>
                    <button pButton type="button" severity="secondary" (click)="administerVisible.set(false)" [disabled]="administering()">Vazgeç</button>
                    <button pButton type="submit" form="medication-administer-form" [disabled]="administering()" data-testid="medication-administer-save"><i class="p-button-icon" [class]="administering() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
                </ng-template>
            </p-dialog>

            <app-reason-confirm-dialog
                [(visible)]="reasonVisible"
                [header]="reasonCopy().header"
                [summary]="reasonCopy().summary"
                [description]="reasonCopy().description"
                [confirmLabel]="reasonCopy().confirm"
                [failureFallback]="reasonCopy().failure"
                [execute]="executeReason"
                (confirmed)="reload()"
            />
        }
    `
})
export class MedicationChartSectionComponent {
    readonly hospitalizationId = input.required<string>();

    private readonly medication = inject(HospitalizationMedicationService);
    private readonly auth = inject(AuthService);
    private readonly fb = inject(FormBuilder);
    private readonly ro = inject(TenantReadOnlyContextService);

    readonly canRead = this.auth.hasOperationClaim(HOSPITALIZATIONS_READ_CLAIM);
    private readonly canUpdate = this.auth.hasOperationClaim(HOSPITALIZATIONS_UPDATE_CLAIM);
    private readonly canAdminister = this.auth.hasOperationClaim(ADMINISTRATIONS_CREATE_CLAIM);
    private readonly canCorrect = this.auth.hasOperationClaim(ADMINISTRATIONS_CORRECT_CLAIM);
    readonly canManage = computed(() => this.canUpdate && !this.ro.mutationBlocked());

    protected readonly noteMax = NOTE_MAX;

    private readonly today = toIstanbulDateInputValue(new Date().toISOString());
    readonly date = signal(this.today);
    readonly isToday = computed(() => this.date() === this.today);
    readonly dayLabel = computed(() => formatWeekdayDayMonthDisplay(`${this.date()}T12:00:00Z`));

    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly chart = signal<MedicationChartDto | null>(null);
    readonly rows = computed(() => {
        const c = this.chart();

        return c ? medicationChartRows(c) : [];
    });

    readonly orderDialogVisible = signal(false);

    readonly administerVisible = signal(false);
    readonly administerTarget = signal<{ order: MedicationOrderDto; slot: MedicationSlotDto } | null>(null);
    readonly administering = signal(false);
    readonly administerError = signal<string | null>(null);
    readonly administerForm = this.fb.nonNullable.group({
        administeredAtLocal: ['', dateTimeYearRangeValidator()],
        note: ['', Validators.maxLength(NOTE_MAX)]
    });

    readonly reasonVisible = signal(false);
    readonly reasonAction = signal<ReasonAction | null>(null);
    readonly reasonCopy = computed(() => {
        const a = this.reasonAction();
        const summary = a ? (a.kind === 'stop' ? a.order.name : `${a.order.name} · planlı ${this.time(a.slot.scheduledAtUtc)}`) : null;

        switch (a?.kind) {
            case 'skip':
                return { header: 'Dozu atla', summary, description: 'Doz verilmedi olarak gerekçesiyle kaydedilir; stok düşmez.', confirm: 'Atla', failure: 'Doz kaydedilemedi.' };
            case 'void':
                return {
                    header: 'Kaydı geri al',
                    summary,
                    description: a.slot.administrationId ? 'Yanlış kayıt geri alınır; bağlı uygulama iptal edilir ve stok geri eklenir. Doz yeniden planlı görünür.' : 'Yanlış kayıt geri alınır; doz yeniden planlı görünür.',
                    confirm: 'Geri al',
                    failure: 'Kayıt geri alınamadı.'
                };
            default:
                return { header: 'Talimatı durdur', summary, description: 'Bundan sonraki planlı dozlar çizelgeden kalkar; kayıtlı dozlar kalır.', confirm: 'Durdur', failure: 'Talimat durdurulamadı.' };
        }
    });
    /** Gerekçe diyaloğunun çağrısı; hangi işlem olduğu `reasonAction`'dan okunur. */
    readonly executeReason = (reason: string): Observable<unknown> => {
        const a = this.reasonAction()!;
        const id = this.hospitalizationId();

        switch (a.kind) {
            case 'skip':
                return this.medication.recordDose(id, a.order.id, { scheduledAtUtc: a.slot.scheduledAtUtc, action: 'Skipped', skipReason: reason });
            case 'void':
                return this.medication.voidDose(id, a.slot.doseId!, reason);
            default:
                return this.medication.stopOrder(id, a.order.id, reason);
        }
    };

    constructor() {
        effect(() => {
            this.hospitalizationId();
            this.date();

            if (this.canRead) {
                untracked(() => this.reload());
            }
        });
    }

    reload(): void {
        this.loading.set(true);
        this.error.set(null);
        this.medication.getChart(this.hospitalizationId(), this.date()).subscribe({
            next: (c) => {
                this.chart.set(c);
                this.loading.set(false);
            },
            error: (e: unknown) => {
                this.error.set(panelHttpFailureMessage(e, 'Uygulama çizelgesi yüklenemedi.'));
                this.loading.set(false);
            }
        });
    }

    shiftDay(delta: number): void {
        const next = addGregorianDaysToYmd(this.date(), delta);

        if (next) {
            this.date.set(next);
        }
    }

    goToday(): void {
        this.date.set(this.today);
    }

    canRecord(order: MedicationOrderDto): boolean {
        return this.canManage() && !!this.chart()?.isActive && !order.stoppedAtUtc && (!order.productId || this.canAdminister);
    }

    canVoid(slot: MedicationSlotDto): boolean {
        return this.canManage() && !!this.chart()?.isActive && !!slot.doseId && (!slot.administrationId || this.canCorrect);
    }

    openAdminister(order: MedicationOrderDto, slot: MedicationSlotDto): void {
        this.administerTarget.set({ order, slot });
        this.administerError.set(null);
        this.administerForm.reset({ administeredAtLocal: toIstanbulDateTimeLocalInputValue(new Date().toISOString()), note: '' });
        this.administerVisible.set(true);
    }

    submitAdminister(): void {
        const t = this.administerTarget();

        if (!t || this.administering() || this.administerForm.invalid) {
            this.administerForm.markAllAsTouched();

            return;
        }

        const v = this.administerForm.getRawValue();
        const administeredAtUtc = v.administeredAtLocal.trim() ? fromIstanbulDateTimeLocalInputToUtcIso(v.administeredAtLocal) : null;

        if (v.administeredAtLocal.trim() && !administeredAtUtc) {
            this.administerError.set('Geçerli bir uygulama zamanı girin.');

            return;
        }

        this.administering.set(true);
        this.administerError.set(null);
        this.medication
            .recordDose(this.hospitalizationId(), t.order.id, { scheduledAtUtc: t.slot.scheduledAtUtc, action: 'Administered', administeredAtUtc, note: v.note.trim() || null })
            .subscribe({
                next: () => {
                    this.administering.set(false);
                    this.administerVisible.set(false);
                    this.reload();
                },
                error: (e: unknown) => {
                    this.administering.set(false);
                    this.administerError.set(panelHttpFailureMessage(e, 'Doz kaydedilemedi.'));
                }
            });
    }

    openReason(action: ReasonAction): void {
        this.reasonAction.set(action);
        this.reasonVisible.set(true);
    }

    protected summary(order: MedicationOrderDto): string {
        return medicationOrderSummary(order);
    }

    protected time(utc: string | null): string {
        return formatTimeDisplay(utc);
    }

    protected isRecorded(slot: MedicationSlotDto): boolean {
        return isRecordedSlot(slot.state);
    }

    protected stateLabel(slot: MedicationSlotDto): string {
        return MEDICATION_SLOT_STATE_LABELS[slot.state];
    }

    protected stateClass(slot: MedicationSlotDto): string {
        switch (slot.state) {
            case 'Administered':
                return 'bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-200';
            case 'Skipped':
                return 'bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-200';
            case 'Overdue':
                return 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200';
            default:
                return 'bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200';
        }
    }
}
