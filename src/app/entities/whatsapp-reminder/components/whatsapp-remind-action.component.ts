import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { map, Observable, of, catchError } from 'rxjs';
import type { WhatsAppReminderSendBody, WhatsAppReminderSentDto, WhatsAppReminderTarget } from '@/app/entities/whatsapp-reminder/models/whatsapp-reminder.model';
import { WhatsAppReminderService } from '@/app/entities/whatsapp-reminder/services/whatsapp-reminder.service';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

/**
 * Satırdan WhatsApp hatırlatması: bağlantıyı alıp WhatsApp'ı açar, sonucu sayfanın bildirimiyle söyler (sayfa `MessageService` ve
 * `<p-toast>` sağlar). Başarıda gönderim kaydı döner, retde `null`. Hata metni olumlu dille sunucu koduna göre gelir.
 */
export function remindViaWhatsApp(
    api: WhatsAppReminderService,
    messages: MessageService | null,
    body: WhatsAppReminderSendBody,
    petName: string
): Observable<WhatsAppReminderSentDto | null> {
    return api.sendAndOpen(body).pipe(
        map((result) => {
            if (messages) {
                addTracedToast(messages, 'WhatsAppRemind', 'whatsapp-reminders', {
                    severity: 'success',
                    summary: "WhatsApp'ta açıldı",
                    detail: `${petName ? `${petName} için mesaj` : 'Mesaj'} hazır; WhatsApp'ta gönderin.`,
                    life: 6000
                });
            }

            return result.sent;
        }),
        catchError((err: unknown) => {
            if (messages) {
                addTracedToast(messages, 'WhatsAppRemind', 'whatsapp-reminders', {
                    severity: 'error',
                    summary: 'Hatırlatma açılamadı',
                    detail: panelHttpFailureMessage(err, 'WhatsApp bağlantısı oluşturulamadı.'),
                    life: 6000
                });
            }

            return of(null);
        })
    );
}

/** Liste satırının "WhatsApp'tan hatırlat" simge düğmesi (ADR-026 satır eylemi). */
@Component({
    selector: 'app-whatsapp-remind-action',
    standalone: true,
    imports: [AppRowActionButtonComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<app-row-action-button action="whatsapp" [loading]="busy()" [disabled]="disabled()" [testId]="testId()" (pressed)="remind()" />`
})
export class WhatsAppRemindActionComponent {
    private readonly api = inject(WhatsAppReminderService);
    private readonly messages = inject(MessageService, { optional: true });

    readonly clientId = input.required<string>();
    readonly targetType = input.required<WhatsAppReminderTarget>();
    readonly targetId = input.required<string>();
    readonly petName = input('');
    readonly disabled = input(false);
    readonly testId = input('whatsapp-remind');
    readonly sent = output<WhatsAppReminderSentDto>();

    readonly busy = signal(false);

    remind(): void {
        if (this.busy()) {
            return;
        }

        this.busy.set(true);
        remindViaWhatsApp(this.api, this.messages, { clientId: this.clientId(), targetType: this.targetType(), targetId: this.targetId() }, this.petName()).subscribe(
            (sent) => {
                this.busy.set(false);

                if (sent) {
                    this.sent.emit(sent);
                }
            }
        );
    }
}
