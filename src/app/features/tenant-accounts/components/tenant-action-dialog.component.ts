import { ChangeDetectionStrategy, Component, computed, effect, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { TENANT_REASON_MAX_LENGTH, TENANT_REASON_MIN_LENGTH } from '@/app/features/tenant-accounts/models/tenant-account.model';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';

export interface TenantActionSubmit {
    confirmName: string;
    reason: string;
}

/**
 * Klinik hesabı eylemlerinin ortak penceresi (ADR-058): kapat, yeniden aç, silme talebi, onay ve iptal. `confirmName` verilirse kullanıcı
 * hesabın adını birebir yazmadan düğme açılmaz (kesin karşılaştırma sunucuda: baş/son boşluk hariç, büyük-küçük harf dahil).
 */
@Component({
    selector: 'app-tenant-action-dialog',
    standalone: true,
    imports: [FormsModule, ButtonModule, DialogModule, InputTextModule, TextareaModule, DialogFocusReturnDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [header]="header()" [modal]="true" [dismissableMask]="!busy()" [closable]="!busy()" [style]="{ width: 'min(560px, 95vw)' }" [(visible)]="visible">
            <p class="mt-0 mb-3 text-sm" data-testid="tenant-action-intro">{{ intro() }}</p>
            @if (warning(); as w) {
                <p class="mt-0 mb-3 text-sm rounded-border border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300" role="alert" data-testid="tenant-action-warning">
                    <i class="pi pi-exclamation-triangle mr-1" aria-hidden="true"></i>{{ w }}
                </p>
            }
            @if (needsReason()) {
                <label for="tenant-action-reason" class="block text-sm font-medium mb-1">{{ reasonLabel() }}</label>
                <textarea id="tenant-action-reason" pTextarea class="w-full" rows="3" [maxlength]="reasonMax" [ngModel]="reason()" (ngModelChange)="reason.set($event)" data-testid="tenant-action-reason"></textarea>
                <p class="mt-1 mb-3 text-xs text-muted-color">En az {{ reasonMin }} karakter. Denetim kaydına yazılır.</p>
            }
            @if (confirmName(); as name) {
                <label for="tenant-action-confirm" class="block text-sm mb-1"
                    >Onaylamak için hesabın adını yazın: <span class="font-semibold">{{ name }}</span></label
                >
                <input id="tenant-action-confirm" pInputText class="w-full" autocomplete="off" [ngModel]="typedName()" (ngModelChange)="typedName.set($event)" data-testid="tenant-action-confirm" />
            }
            @if (error(); as msg) {
                <p class="text-danger mt-3 mb-0 text-sm" role="alert" data-testid="tenant-action-error">{{ msg }}</p>
            }
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="visible.set(false)" [disabled]="busy()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="button" [severity]="severity()" [disabled]="busy() || !canSubmit()" (click)="submit()" data-testid="tenant-action-submit">
                    <i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : submitIcon()"></i>{{ submitLabel() }}
                </button>
            </ng-template>
        </p-dialog>
    `
})
export class TenantActionDialogComponent {
    readonly visible = model(false);
    readonly header = input.required<string>();
    readonly intro = input.required<string>();
    readonly warning = input<string | null>(null);
    /** Verilirse kullanıcı bu adı birebir yazmalı. */
    readonly confirmName = input<string | null>(null);
    readonly needsReason = input(true);
    readonly reasonLabel = input('Neden');
    readonly submitLabel = input.required<string>();
    readonly submitIcon = input('pi pi-check');
    readonly severity = input<'danger' | 'warn' | 'primary' | 'secondary'>('primary');
    readonly busy = input(false);
    readonly error = input<string | null>(null);
    readonly submitted = output<TenantActionSubmit>();

    readonly reasonMin = TENANT_REASON_MIN_LENGTH;
    readonly reasonMax = TENANT_REASON_MAX_LENGTH;
    readonly reason = signal('');
    readonly typedName = signal('');

    readonly canSubmit = computed(() => {
        const reasonOk = !this.needsReason() || this.reason().trim().length >= this.reasonMin;
        const name = this.confirmName();
        const nameOk = !name || this.typedName().trim().normalize('NFC') === name.trim().normalize('NFC');
        return reasonOk && nameOk;
    });

    constructor() {
        // Her açılışta boş başlar: önceki eylemde yazılan ad ya da neden sonraki pencereye taşınmaz.
        effect(() => {
            if (this.visible()) {
                untracked(() => {
                    this.reason.set('');
                    this.typedName.set('');
                });
            }
        });
    }

    submit(): void {
        if (!this.canSubmit()) {
            return;
        }
        this.submitted.emit({ confirmName: this.typedName().trim(), reason: this.reason().trim() });
    }
}
