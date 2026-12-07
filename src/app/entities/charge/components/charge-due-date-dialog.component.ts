import { Component, computed, effect, inject, input, model, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { ChargeDueDateService } from '@/app/entities/charge/services/charge-due-date.service';
import { chargeDueStatus, istanbulTodayYmd, MAX_DUE_DATE_DAYS_AHEAD, maxDueDateYmd } from '@/app/entities/charge/utils/charge-due-date.utils';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';

/** Vade verilebilecek açık ücret (ücret listesi satırı ya da müşteri bakiyesindeki açık ücret). */
export interface ChargeDueDateTarget {
    readonly id: string;
    readonly description: string;
    readonly petName: string | null;
    readonly outstandingAmount: number;
    readonly dueDate: string | null;
}

/**
 * Açık ücretlere vade verme ya da vadeyi kaldırma (M7, `CHARGE_DUE_DATE_API_CONTRACT.md` §2). Tek ücrette liste gösterilmez; birden çok
 * ücrette hepsi seçili gelir. Yetki (`Charges.Create`) ve salt okunur denetimi çağıran bileşendedir.
 */
@Component({
    selector: 'app-charge-due-date-dialog',
    standalone: true,
    imports: [FormsModule, DialogModule, DialogFocusReturnDirective, ButtonModule, CheckboxModule, DateInputComponent, AppStatusTagComponent, MoneyPipe],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog header="Vade" [modal]="true" [dismissableMask]="!submitting()" [closable]="!submitting()" [style]="{ width: 'min(560px, 95vw)' }" [focusOnShow]="false" [(visible)]="visible">
            <form id="charge-due-date-form" (ngSubmit)="save(dueDate())">
                <p class="mt-0 mb-4 text-sm text-muted-color">Vadesi geçen borç <strong class="text-color">Vadesi geçen borçlar</strong> raporunda görünür; borç hatırlatıcısı açıksa vadeden sonraki gün müşteriye e-posta gider.</p>

                @if (charges().length === 1) {
                    <p class="mt-0 mb-4">
                        <span class="font-medium">{{ charges()[0].description }}</span>
                        <span class="text-muted-color"> · kalan {{ charges()[0].outstandingAmount | money }}</span>
                        @if (status(charges()[0]); as s) {
                            <app-status-tag class="ml-2" [label]="s.label" [severity]="s.severity" />
                        }
                    </p>
                } @else {
                    <fieldset class="border-0 p-0 m-0 mb-4">
                        <legend class="block text-sm font-medium text-muted-color mb-2">Ücretler</legend>
                        <ul class="list-none m-0 p-0 max-h-64 overflow-auto">
                            @for (c of charges(); track c.id) {
                                <li class="flex items-center gap-3 py-2 border-b border-surface-200 dark:border-surface-700 last:border-b-0">
                                    <p-checkbox [inputId]="'cdd-' + c.id" [binary]="true" [ngModel]="selected().has(c.id)" (ngModelChange)="toggle(c.id, $event)" [name]="'cdd-' + c.id" />
                                    <label [for]="'cdd-' + c.id" class="flex-1 min-w-0 cursor-pointer">
                                        <span class="block break-words">{{ c.description }}@if (c.petName) {<span class="text-muted-color"> · {{ c.petName }}</span>}</span>
                                        @if (status(c); as s) {
                                            <app-status-tag [label]="s.label" [severity]="s.severity" />
                                        }
                                    </label>
                                    <span class="font-medium tabular-nums whitespace-nowrap">{{ c.outstandingAmount | money }}</span>
                                </li>
                            }
                        </ul>
                        <p class="text-sm text-muted-color mt-0 mb-0 pt-2 border-t border-surface-200 dark:border-surface-700">{{ selected().size }} ücret · {{ selectedTotal() | money }}</p>
                    </fieldset>
                }

                <label for="cdd-date" class="block text-sm font-medium text-muted-color mb-2">Vade tarihi *</label>
                <app-date-input inputId="cdd-date" name="dueDate" [ngModel]="dueDate()" (ngModelChange)="dueDate.set($event ?? '')" [min]="today" [max]="maxDate" />
                <small class="block text-muted-color mt-1">Bugünden en çok {{ maxDays }} gün sonrası. Vade günü gecikme sayılmaz.</small>

                @if (submitError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ submitError() }}</p>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="visible.set(false)" [disabled]="submitting()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                @if (canClear()) {
                    <button pButton type="button" severity="secondary" [outlined]="true" (click)="save(null)" [disabled]="submitting() || selected().size === 0" data-testid="due-date-clear">
                        <i class="p-button-icon pi pi-eraser"></i>Vadeyi kaldır
                    </button>
                }
                <button pButton type="submit" form="charge-due-date-form" [disabled]="!canSave()" data-testid="due-date-save">
                    <i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Vadeyi kaydet
                </button>
            </ng-template>
        </p-dialog>
    `
})
export class ChargeDueDateDialogComponent {
    readonly visible = model(false);
    /** Aynı müşterinin açık ücretleri. */
    readonly charges = input<readonly ChargeDueDateTarget[]>([]);
    readonly saved = output<void>();

    private readonly dueDateService = inject(ChargeDueDateService);

    protected readonly today = istanbulTodayYmd();
    protected readonly maxDate = maxDueDateYmd(this.today);
    protected readonly maxDays = MAX_DUE_DATE_DAYS_AHEAD;

    readonly dueDate = signal('');
    readonly selected = signal<ReadonlySet<string>>(new Set());
    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);

    readonly selectedTotal = computed(() => this.charges().filter((c) => this.selected().has(c.id)).reduce((sum, c) => sum + c.outstandingAmount, 0));
    readonly canClear = computed(() => this.charges().some((c) => this.selected().has(c.id) && !!c.dueDate));
    readonly canSave = computed(() => !this.submitting() && this.selected().size > 0 && this.dueDate() >= this.today && this.dueDate() <= this.maxDate);

    constructor() {
        // Her açılışta tüm ücretler seçili gelir; ortak vade (hepsinde aynıysa) yalnız hâlâ geçerliyse doldurulur: geçmiş vade
        // etikette görünür, yenisi seçilir.
        effect(() => {
            if (!this.visible()) {
                return;
            }

            const charges = this.charges();

            untracked(() => {
                const dates = new Set(charges.map((c) => c.dueDate ?? ''));

                this.selected.set(new Set(charges.map((c) => c.id)));
                const common = dates.size === 1 ? [...dates][0] : '';

                this.dueDate.set(common >= this.today ? common : '');
                this.submitError.set(null);
            });
        });
    }

    protected status(c: ChargeDueDateTarget) {
        return chargeDueStatus(c.dueDate, c.outstandingAmount, this.today);
    }

    toggle(id: string, on: boolean): void {
        const next = new Set(this.selected());

        if (on) {
            next.add(id);
        } else {
            next.delete(id);
        }

        this.selected.set(next);
    }

    save(dueDate: string | null): void {
        const ids = this.charges().filter((c) => this.selected().has(c.id)).map((c) => c.id);

        if (ids.length === 0 || this.submitting() || (dueDate !== null && !this.canSave())) {
            return;
        }

        this.submitting.set(true);
        this.submitError.set(null);
        this.dueDateService.setDueDate(ids, dueDate).subscribe({
            next: () => {
                this.submitting.set(false);
                this.visible.set(false);
                this.saved.emit();
            },
            error: (e: unknown) => {
                this.submitting.set(false);
                this.submitError.set(panelHttpFailureMessage(e, 'Vade kaydedilemedi.'));
            }
        });
    }
}
