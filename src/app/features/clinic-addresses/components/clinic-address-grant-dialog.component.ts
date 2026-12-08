import { ChangeDetectionStrategy, Component, computed, effect, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { CLINIC_ADDRESS_GRANT_OPTIONS, CLINIC_ADDRESS_GRANT_REASON_MAX, type ClinicAddressListItemDto } from '@/app/features/clinic-addresses/models/clinic-address.model';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';

export interface ClinicAddressGrantSubmit {
    additionalChanges: number;
    reason: string;
}

/**
 * Listedeki satırın kliniğine ek adres değiştirme hakkı (sözleşme §4): adres yazılmaz, satırın güncel adresi kullanılır. Kaç hak (1–3)
 * ve neden sorulur; neden denetim kaydına yazılır. Her açılışta 1 hak ve boş nedenle başlar.
 */
@Component({
    selector: 'app-clinic-address-grant-dialog',
    standalone: true,
    imports: [FormsModule, ButtonModule, DialogModule, SelectButtonModule, TextareaModule, DialogFocusReturnDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog header="Ek hak ver" [modal]="true" [dismissableMask]="!busy()" [closable]="!busy()" [style]="{ width: 'min(37.1429rem, 95vw)' }" [(visible)]="visible">
            @if (row(); as r) {
                <div class="mb-4 rounded-border bg-emphasis p-3 text-sm" data-testid="ca-grant-site">
                    <div class="font-semibold">{{ r.clinicName }}</div>
                    <div class="text-muted-color">{{ r.tenantName }}</div>
                    <div class="mt-1 font-mono break-all">vetinity.com/k/{{ r.slug }}</div>
                    <div class="mt-2">
                        Kullanılan hak <span class="font-semibold tabular-nums">{{ r.addressChangesUsed }} / {{ r.addressChangesTotal }}</span
                        >, kalan
                        <span class="font-semibold tabular-nums">{{ r.addressChangesRemaining }}</span>
                    </div>
                </div>

                <span id="ca-grant-count-label" class="block text-sm font-medium mb-2">Kaç hak verilecek?</span>
                <p-selectbutton [options]="countOptions" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabelledBy="ca-grant-count-label" [ngModel]="count()" (ngModelChange)="count.set($event)" data-testid="ca-grant-count" />
                <p class="mt-2 mb-4 text-sm text-muted-color" data-testid="ca-grant-after">Verilince toplam {{ r.addressChangesTotal + count() }} hak, kalan {{ r.addressChangesRemaining + count() }} olur.</p>

                <label for="ca-grant-reason" class="block text-sm font-medium mb-1">Neden</label>
                <textarea
                    id="ca-grant-reason"
                    pTextarea
                    class="w-full"
                    rows="3"
                    [maxlength]="reasonMax"
                    placeholder="Ör. klinik marka adını değiştirdi"
                    [ngModel]="reason()"
                    (ngModelChange)="reason.set($event)"
                    data-testid="ca-grant-reason"
                ></textarea>
                <p class="mt-1 mb-0 text-xs text-muted-color">Denetim kaydına yazılır. {{ reason().length }} / {{ reasonMax }}</p>

                @if (error(); as msg) {
                    <p class="text-danger mt-3 mb-0 text-sm" role="alert" data-testid="ca-grant-error">{{ msg }}</p>
                }
            }
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="visible.set(false)" [disabled]="busy()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="button" [disabled]="busy() || !canSubmit()" (click)="submit()" data-testid="ca-grant-submit"><i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : 'pi pi-plus'"></i>{{ count() }} hak ver</button>
            </ng-template>
        </p-dialog>
    `
})
export class ClinicAddressGrantDialogComponent {
    readonly visible = model(false);
    readonly row = input<ClinicAddressListItemDto | null>(null);
    readonly busy = input(false);
    readonly error = input<string | null>(null);
    readonly submitted = output<ClinicAddressGrantSubmit>();

    readonly countOptions = CLINIC_ADDRESS_GRANT_OPTIONS.map((value) => ({ label: `${value} hak`, value }));
    readonly reasonMax = CLINIC_ADDRESS_GRANT_REASON_MAX;
    readonly count = signal<number>(CLINIC_ADDRESS_GRANT_OPTIONS[0]);
    readonly reason = signal('');
    readonly canSubmit = computed(() => this.reason().trim().length > 0);

    constructor() {
        effect(() => {
            if (this.visible()) {
                untracked(() => {
                    this.count.set(CLINIC_ADDRESS_GRANT_OPTIONS[0]);
                    this.reason.set('');
                });
            }
        });
    }

    submit(): void {
        if (!this.canSubmit()) {
            return;
        }

        this.submitted.emit({ additionalChanges: this.count(), reason: this.reason().trim() });
    }
}
