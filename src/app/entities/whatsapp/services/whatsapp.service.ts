import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type {
    WhatsAppConnectionDto,
    WhatsAppCredentialsRequest,
    WhatsAppMessageDto,
    WhatsAppMessagesPageDto,
    WhatsAppMessageStatus,
    WhatsAppSettingsRequest,
    WhatsAppTemplateStatusDto,
    WhatsAppTestTemplate
} from '@/app/entities/whatsapp/models/whatsapp.model';

/**
 * WhatsApp (Meta Cloud API) uçları (`WHATSAPP_API_CONTRACT.md`, ADR-057). HTTP hataları bileşende `panelHttpFailureMessage` ile
 * ayrıştırılsın diye ham iletilir; Meta hatalarının Türkçe metni sunucudan gelir.
 */
@Injectable({ providedIn: 'root' })
export class WhatsAppService {
    private readonly api = inject(ApiClient);

    getConnection(clinicId: string): Observable<WhatsAppConnectionDto> {
        return this.api.get<WhatsAppConnectionDto>(ApiEndpoints.clinics.whatsAppConnection(clinicId));
    }

    connect(clinicId: string, body: WhatsAppCredentialsRequest): Observable<WhatsAppConnectionDto> {
        return this.api.post<WhatsAppConnectionDto>(ApiEndpoints.clinics.whatsAppConnectionCredentials(clinicId), body);
    }

    verify(clinicId: string): Observable<WhatsAppConnectionDto> {
        return this.api.post<WhatsAppConnectionDto>(ApiEndpoints.clinics.whatsAppConnectionVerify(clinicId), {});
    }

    disconnect(clinicId: string): Observable<void> {
        return this.api.delete<void>(ApiEndpoints.clinics.whatsAppConnection(clinicId));
    }

    updateSettings(clinicId: string, body: WhatsAppSettingsRequest): Observable<WhatsAppConnectionDto> {
        return this.api.put<WhatsAppConnectionDto>(ApiEndpoints.clinics.whatsAppSettings(clinicId), body);
    }

    getTemplates(clinicId: string): Observable<WhatsAppTemplateStatusDto[]> {
        return this.api.get<WhatsAppTemplateStatusDto[]>(ApiEndpoints.clinics.whatsAppTemplates(clinicId));
    }

    submitTemplates(clinicId: string): Observable<WhatsAppTemplateStatusDto[]> {
        return this.api.post<WhatsAppTemplateStatusDto[]>(ApiEndpoints.clinics.whatsAppTemplatesSubmit(clinicId), {});
    }

    sendTest(clinicId: string, recipientPhone: string, template: WhatsAppTestTemplate): Observable<WhatsAppMessageDto> {
        return this.api.post<WhatsAppMessageDto>(ApiEndpoints.clinics.whatsAppTestMessage(clinicId), { recipientPhone, template });
    }

    getMessages(clinicId: string, page: number, pageSize: number, status: WhatsAppMessageStatus | null): Observable<WhatsAppMessagesPageDto> {
        let params = new HttpParams().set('page', page).set('pageSize', pageSize);

        if (status) {
            params = params.set('status', status);
        }

        return this.api.get<WhatsAppMessagesPageDto>(ApiEndpoints.clinics.whatsAppMessages(clinicId), params);
    }
}
