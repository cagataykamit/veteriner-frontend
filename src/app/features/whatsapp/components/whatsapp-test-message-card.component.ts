import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { WhatsAppTestTemplate } from '@/app/entities/whatsapp/models/whatsapp.model';
import { WhatsAppService } from '@/app/entities/whatsapp/services/whatsapp.service';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';

/** Deneme iletisi (ADR-057 §4.1): Meta'nın hazır örnek şablonu ya da Vetinity şablonu örnek değerlerle, hemen gönderilir. */
@Component({
    selector: 'app-whatsapp-test-message-card',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, InputTextModule, SelectModule, ReadOnlyReasonDirective],
    template: `
        <div class="card mb-4" data-testid="whatsapp-test-message">
            <h5 class="mt-0 mb-2">Deneme iletisi</h5>
            <p class="text-sm text-muted-color mt-0 mb-4">
                Bağlantıyı kendi telefonunuzla deneyin. Meta'nın örnek şablonu onay beklemez; randevu ve aşı şablonları onaylandıktan sonra gider. Meta test numarası kullanıyorsanız alıcı numarayı Meta'da izinli listeye eklemiş olmalısınız.
            </p>
            <form class="flex flex-wrap items-end gap-3" (ngSubmit)="send()">
                <div class="grow min-w-[14rem] max-w-xs">
                    <label for="waTestPhone" class="block text-sm font-medium text-muted-color mb-2">Telefon</label>
                    <input pInputText id="waTestPhone" name="phone" class="w-full" inputmode="tel" placeholder="0532 000 00 00" [(ngModel)]="phone" />
                </div>
                <div class="grow min-w-[14rem] max-w-xs">
                    <label for="waTestTemplate" class="block text-sm font-medium text-muted-color mb-2">İleti</label>
                    <p-select inputId="waTestTemplate" class="w-full" [options]="templateOptions" optionLabel="label" optionValue="value" [(ngModel)]="template" [ngModelOptions]="{ standalone: true }" />
                </div>
                <button pButton type="submit" [disabled]="!phone.trim() || busy() || ro.mutationBlocked()" appReadOnlyReason data-testid="whatsapp-test-send">
                    <i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : 'pi pi-send'"></i>Gönder
                </button>
            </form>
            @if (error()) {
                <p class="text-danger text-sm mt-3 mb-0" role="alert" data-testid="whatsapp-test-error">{{ error() }}</p>
            }
        </div>
    `
})
export class WhatsAppTestMessageCardComponent {
    readonly clinicId = input.required<string>();
    /** Deneme yapıldı (başarısız deneme de geçmişe yazılır); sayfa geçmişi yeniler. */
    readonly attempted = output<void>();

    private readonly service = inject(WhatsAppService);
    private readonly messages = inject(MessageService);
    private readonly destroyRef = inject(DestroyRef);
    readonly ro = inject(TenantReadOnlyContextService);

    protected readonly templateOptions: { value: WhatsAppTestTemplate; label: string }[] = [
        { value: 'HelloWorld', label: "Meta'nın örnek iletisi (hello_world)" },
        { value: 'AppointmentReminder', label: 'Randevu hatırlatması (örnek değerlerle)' },
        { value: 'VaccinationReminder', label: 'Aşı hatırlatması (örnek değerlerle)' }
    ];

    readonly busy = signal(false);
    readonly error = signal<string | null>(null);
    phone = '';
    template: WhatsAppTestTemplate = 'HelloWorld';

    send(): void {
        if (!this.phone.trim()) {
            return;
        }

        this.busy.set(true);
        this.error.set(null);
        this.service
            .sendTest(this.clinicId(), this.phone.trim(), this.template)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.busy.set(false);
                    this.attempted.emit();
                    this.messages.add({ severity: 'success', summary: "İleti Meta'ya iletildi", detail: 'Teslim durumu gönderim geçmişinde güncellenir.', life: 5000 });
                },
                error: (e: unknown) => {
                    this.busy.set(false);
                    this.error.set(panelHttpFailureMessage(e, 'Deneme iletisi gönderilemedi.'));
                    this.attempted.emit();
                }
            });
    }
}
