import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type {
    WhatsAppReminderListDto,
    WhatsAppReminderListQuery,
    WhatsAppReminderSendBody,
    WhatsAppReminderSendResultDto
} from '@/app/entities/whatsapp-reminder/models/whatsapp-reminder.model';
import { navigatePendingTab, openPendingTab, WHATSAPP_REMINDER_PROBLEM_MESSAGES } from '@/app/entities/whatsapp-reminder/utils/whatsapp-reminder.utils';
import { toUserError } from '@/app/shared/utils/api-error.utils';

/**
 * WhatsApp'tan tek tıkla hatırlatma (Veteriner `docs/WHATSAPP_REMINDERS_API_CONTRACT.md`). Sistem göndermez: hazır metinli
 * `wa.me` bağlantısı açılır, personel kendi WhatsApp'ından gönderir; "gönderildi" (kim, ne zaman) sunucuda kaydedilir.
 * Gönderilebilirlik kuralı backend'dedir (`blocked`).
 */
@Injectable({ providedIn: 'root' })
export class WhatsAppReminderService {
    private readonly api = inject(ApiClient);

    /** `Clients.Read`; bölümler randevu/aşı okuma iznine göre gelir. Tarih verilmezse sunucu varsayılanı: yarın, bugünden 7 gün. */
    list(query: WhatsAppReminderListQuery = {}): Observable<WhatsAppReminderListDto> {
        let params = new HttpParams();

        if (query.clinicId) {
            params = params.set('clinicId', query.clinicId);
        }

        if (query.appointmentDate) {
            params = params.set('appointmentDate', query.appointmentDate);
        }

        if (query.vaccinationsFrom) {
            params = params.set('vaccinationsFrom', query.vaccinationsFrom);
        }

        if (query.vaccinationDays) {
            params = params.set('vaccinationDays', query.vaccinationDays);
        }

        if (query.overdueScope) {
            params = params.set('overdueScope', query.overdueScope);
        }

        return this.api.get<WhatsAppReminderListDto>(ApiEndpoints.reminders.whatsapp(), params).pipe(toUserError('Hatırlatma listesi yüklenemedi.'));
    }

    /**
     * Tıklamayla çağrılır: sekmeyi hemen açar, bağlantı gelince WhatsApp'a yönlendirir; ret olursa sekmeyi kapatır.
     * Hata, kullanıcıya gösterilecek Türkçe metinli `Error`'dır.
     */
    sendAndOpen(body: WhatsAppReminderSendBody): Observable<WhatsAppReminderSendResultDto> {
        const tab = openPendingTab();

        return this.api.post<WhatsAppReminderSendResultDto>(ApiEndpoints.reminders.whatsappSends(), body).pipe(
            toUserError('WhatsApp bağlantısı oluşturulamadı.', WHATSAPP_REMINDER_PROBLEM_MESSAGES),
            tap({
                next: (result) => navigatePendingTab(tab, result.url),
                error: () => tab?.close()
            })
        );
    }
}
