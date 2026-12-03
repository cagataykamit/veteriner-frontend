import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, type Observable, of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ClinicsService } from '@/app/entities/clinic/services/clinics.service';
import type { OnlineBookingSettingsVm } from '@/app/entities/online-booking/models/online-booking.model';
import { AppointmentReasonsService, OnlineBookingService } from '@/app/entities/online-booking/services/online-booking.service';
import { onlineBookingGapLine, onlineBookingReadiness, type OnlineBookingGapLine } from '@/app/entities/online-booking/utils/online-booking-readiness.utils';

/**
 * Online randevuyu sonucunun göründüğü yerde (site sihirbazı, Talepler) açıp kapatma: pencere ve onay yok, geri almak aynı
 * anahtardır. Kurulum kontrolü açmayı engellemez; açıldıktan sonra tek satır olarak gösterilir. Görünümü her köprü kendi yerinde
 * çizer, kural burada ve `online-booking-readiness` içinde yaşar.
 */
@Injectable({ providedIn: 'root' })
export class OnlineBookingSwitchService {
    private readonly service = inject(OnlineBookingService);
    private readonly reasons = inject(AppointmentReasonsService);
    private readonly clinics = inject(ClinicsService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);

    /** Açıp kapatma `Clinics.Update` ister ve salt okunur kiracıda kapalıdır; engel yoksa `null`. Sinyal okur, `computed` içinde izlenir. */
    blockedReason(): string | null {
        if (this.ro.mutationBlocked()) return 'Abonelik durumu nedeniyle ayarlar salt okunur.';

        return this.auth.hasOperationClaim(CLINICS_UPDATE_CLAIM) ? null : 'Online randevuyu yalnız klinik yönetim yetkisi olan kullanıcı açar.';
    }

    /** Yalnız açık/kapalı değişir; açılırken en yakın müsait saatler kapalı gelir (klinik isterse işaretler), kapanırken olduğu gibi kalır. */
    setEnabled(clinicId: string, current: OnlineBookingSettingsVm, on: boolean): Observable<OnlineBookingSettingsVm> {
        return this.service.saveSettings(clinicId, {
            isEnabled: on,
            minLeadMinutes: current.minLeadMinutes,
            maxAdvanceDays: current.maxAdvanceDays,
            showNextAvailableSlots: on ? false : current.showNextAvailableSlots
        });
    }

    /** Açıldıktan sonra gösterilecek tek eksik (ayar sayfasıyla aynı kural); okunamayan madde atlanır, hiçbiri okunamazsa satır yok. */
    gapLine(clinicId: string): Observable<OnlineBookingGapLine | null> {
        return forkJoin({
            reasons: this.reasons.list(clinicId).pipe(catchError(() => of(null))),
            hours: this.clinics.getWorkingHours(clinicId).pipe(catchError(() => of(null))),
            phone: this.clinics.getClinicById(clinicId).pipe(
                map((clinic) => clinic.phone ?? null),
                catchError(() => of(undefined))
            )
        }).pipe(
            map(({ reasons, hours, phone }) => {
                // Nedenler okunamadıysa "neden yok" denmez.
                const items = onlineBookingReadiness({ reasons: reasons ?? [], workingHours: hours, clinicPhone: phone }).filter((i) => reasons || i.key !== 'reasons');

                return onlineBookingGapLine(items);
            })
        );
    }
}
