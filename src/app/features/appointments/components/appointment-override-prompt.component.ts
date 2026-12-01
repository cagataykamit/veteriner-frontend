import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';

export const APPOINTMENT_OVERRIDE_REASON_MIN = 5;
export const APPOINTMENT_OVERRIDE_REASON_MAX = 500;

/**
 * Aşılabilir planlama hatasında "Yine de kaydet" (süreç denetimi bulgu 5/52): kural hatası metni, zorunlu gerekçe ve iki seçenek.
 * Randevu formları (yeni, düzenle) aynı bileşeni kullanır; istek gerekçeyle yeniden gönderilir ve sunucu denetime yazar.
 */
@Component({
    selector: 'app-appointment-override-prompt',
    standalone: true,
    imports: [FormsModule, ButtonModule, TextareaModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="mt-4 rounded-border border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-900/25" role="alert" data-testid="appointment-override-prompt">
            <p class="m-0 mb-2 font-semibold">{{ message() }}</p>
            <p class="m-0 mb-2 text-muted-color">Acil ya da çift randevuysa gerekçe yazıp yine de kaydedebilirsiniz. Randevu takvimde işaretli görünür ve kayda geçer.</p>
            <label for="appointment-override-reason" class="block font-medium mb-1">Gerekçe</label>
            <textarea
                id="appointment-override-reason"
                pTextarea
                class="w-full"
                rows="2"
                [maxlength]="max"
                [ngModel]="reason()"
                (ngModelChange)="reason.set($event)"
                data-testid="appointment-override-reason"
            ></textarea>
            <div class="flex flex-wrap gap-2 mt-2">
                <button pButton type="button" severity="warn" [disabled]="busy() || reason().trim().length < min" (click)="confirmed.emit(reason().trim())" data-testid="appointment-override-confirm">
                    <i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : 'pi pi-exclamation-triangle'"></i>Yine de kaydet
                </button>
                <button pButton type="button" severity="secondary" [disabled]="busy()" (click)="dismissed.emit()"><i class="p-button-icon pi pi-pencil"></i>Saati değiştir</button>
            </div>
        </div>
    `
})
export class AppointmentOverridePromptComponent {
    readonly message = input.required<string>();
    readonly busy = input(false);
    readonly confirmed = output<string>();
    readonly dismissed = output<void>();

    readonly min = APPOINTMENT_OVERRIDE_REASON_MIN;
    readonly max = APPOINTMENT_OVERRIDE_REASON_MAX;
    readonly reason = signal('');
}
