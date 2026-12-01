import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PortalApiClient } from '@portal/app/core/api/portal-api.client';
import { PORTAL_ENDPOINTS } from '@portal/app/core/api/portal-endpoints';
import { PortalPage, portalPageParams } from '@portal/app/core/api/portal-page';

/** `upcoming`: istek anı ve sonrası, artan; `past`: son 12 ay, azalan (sözleşme §6.4). */
export type PortalAppointmentScope = 'upcoming' | 'past';

export type PortalAppointmentStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'NoShow';

export type PortalAppointmentType = 'Examination' | 'Vaccination' | 'Checkup' | 'Surgery' | 'Grooming' | 'Consultation' | 'Other';

export interface PortalAppointment {
    readonly appointmentId: string;
    readonly petId: string;
    readonly petName: string;
    readonly clinicId: string;
    readonly clinicName: string;
    readonly scheduledAtUtc: string;
    readonly durationMinutes: number;
    readonly appointmentType: PortalAppointmentType;
    readonly status: PortalAppointmentStatus;
    /** Takvime ekle (TIER-020): yalnız planlı ve saati gelmemiş randevuda dolu. */
    readonly googleCalendarUrl?: string | null;
}

@Injectable({ providedIn: 'root' })
export class PortalAppointmentsApi {
    private readonly api = inject(PortalApiClient);

    /** `includeOlder`: geçmişte 12 ay sınırını kaldırır ("Daha eskileri göster", sözleşme §6.4). */
    appointments(linkId: string, scope: PortalAppointmentScope, page: number, pageSize?: number, includeOlder = false): Observable<PortalPage<PortalAppointment>> {
        const params = portalPageParams(page, pageSize).set('scope', scope);

        return this.api.get<PortalPage<PortalAppointment>>(PORTAL_ENDPOINTS.appointments(linkId), includeOlder ? params.set('includeOlder', 'true') : params);
    }

    /** Randevunun .ics dosyası (planlı ve saati gelmemiş randevu; değilse 404). */
    calendar(linkId: string, appointmentId: string): Observable<Blob> {
        return this.api.getBlob(PORTAL_ENDPOINTS.appointmentCalendar(linkId, appointmentId));
    }
}
