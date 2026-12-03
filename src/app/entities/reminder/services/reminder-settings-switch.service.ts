import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { ReminderSettingsDto } from '@/app/entities/reminder/models/reminder-settings-api.model';

/**
 * Hatırlatma ayarını Ayarlar dışındaki ekranlardan okuma ve yerinde açma (aşı kaydı sonrası uyarı). Okuma `Reminders.Read`, açma
 * `Reminders.Manage`. Ayarın kendisi kiracı geneldir; açarken yalnız ilgili anahtar değişir, diğer değerler kayıttaki gibi kalır.
 */
@Injectable({ providedIn: 'root' })
export class ReminderSettingsSwitchService {
    private readonly api = inject(ApiClient);

    get(): Observable<ReminderSettingsDto> {
        return this.api.get<ReminderSettingsDto>(ApiEndpoints.reminders.settings());
    }

    enableVaccinationReminders(current: ReminderSettingsDto): Observable<ReminderSettingsDto> {
        const { appointmentRemindersEnabled, appointmentReminderHoursBefore, vaccinationReminderDaysBefore, emailChannelEnabled } = current;

        return this.api.put<ReminderSettingsDto>(ApiEndpoints.reminders.settings(), {
            appointmentRemindersEnabled,
            appointmentReminderHoursBefore,
            vaccinationRemindersEnabled: true,
            vaccinationReminderDaysBefore,
            emailChannelEnabled
        });
    }
}
