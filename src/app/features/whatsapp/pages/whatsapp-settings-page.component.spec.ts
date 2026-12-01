import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { WhatsAppService } from '@/app/entities/whatsapp/services/whatsapp.service';
import { connectedWhatsApp, notConnectedWhatsApp, whatsAppTemplates } from '@/app/features/whatsapp/whatsapp-test-data';
import { WhatsAppSettingsPageComponent } from './whatsapp-settings-page.component';

describe('WhatsAppSettingsPageComponent (ADR-057)', () => {
    const render = (dto = notConnectedWhatsApp) => {
        const service = {
            getConnection: vi.fn().mockReturnValue(of(dto)),
            getTemplates: vi.fn().mockReturnValue(of(whatsAppTemplates)),
            getMessages: vi.fn().mockReturnValue(of({ items: [], totalCount: 0, page: 1, pageSize: 20 }))
        } as unknown as MockedObject<WhatsAppService>;

        TestBed.configureTestingModule({
            imports: [WhatsAppSettingsPageComponent],
            providers: [
                provideRouter([]),
                { provide: WhatsAppService, useValue: service },
                { provide: AuthService, useValue: { getClinicId: () => 'k1' } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        const fixture = TestBed.createComponent(WhatsAppSettingsPageComponent);

        fixture.detectChanges();

        return fixture;
    };

    const has = (fixture: { nativeElement: HTMLElement }, testId: string) => !!fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

    it('bağlı değilken yalnız hesap kartı ve açık kurulum rehberi (ayrı numara uyarısıyla) görünür', () => {
        const fixture = render();

        expect(has(fixture, 'whatsapp-connection')).toBe(true);
        expect(has(fixture, 'whatsapp-sending')).toBe(false);
        expect(has(fixture, 'whatsapp-messages')).toBe(false);
        expect(has(fixture, 'whatsapp-separate-number')).toBe(true);
    });

    it('bağlıyken gönderim, deneme ve geçmiş kartları görünür; rehber kapalı başlar', () => {
        const fixture = render(connectedWhatsApp);

        expect(has(fixture, 'whatsapp-sending')).toBe(true);
        expect(has(fixture, 'whatsapp-test-message')).toBe(true);
        expect(has(fixture, 'whatsapp-messages')).toBe(true);
        expect(has(fixture, 'whatsapp-separate-number')).toBe(false);
    });
});
