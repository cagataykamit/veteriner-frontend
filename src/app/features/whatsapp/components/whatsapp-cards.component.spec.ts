import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { WhatsAppService } from '@/app/entities/whatsapp/services/whatsapp.service';
import { connectedWhatsApp, notConnectedWhatsApp, whatsAppMessage, whatsAppTemplates } from '@/app/features/whatsapp/whatsapp-test-data';
import { WhatsAppConnectionCardComponent } from './whatsapp-connection-card.component';
import { WhatsAppMessagesCardComponent } from './whatsapp-messages-card.component';
import { WhatsAppSendingCardComponent } from './whatsapp-sending-card.component';
import { WhatsAppTestMessageCardComponent } from './whatsapp-test-message-card.component';

describe('WhatsApp ayar kartları (ADR-057)', () => {
    let service: MockedObject<WhatsAppService>;

    const setup = () => {
        service = {
            getConnection: vi.fn().mockReturnValue(of(connectedWhatsApp)),
            connect: vi.fn().mockReturnValue(of(connectedWhatsApp)),
            verify: vi.fn().mockReturnValue(of(connectedWhatsApp)),
            disconnect: vi.fn().mockReturnValue(of(undefined)),
            updateSettings: vi.fn().mockReturnValue(of({ ...connectedWhatsApp, sendingEnabled: true, canSendReminders: true })),
            getTemplates: vi.fn().mockReturnValue(of(whatsAppTemplates)),
            submitTemplates: vi.fn().mockReturnValue(of(whatsAppTemplates.map((t) => ({ ...t, status: 'PENDING' })))),
            sendTest: vi.fn().mockReturnValue(of(whatsAppMessage)),
            getMessages: vi.fn().mockReturnValue(of({ items: [whatsAppMessage], totalCount: 1, page: 1, pageSize: 20 }))
        } as unknown as MockedObject<WhatsAppService>;
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                MessageService,
                { provide: WhatsAppService, useValue: service },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
    };

    const el = (fixture: { nativeElement: HTMLElement }, testId: string) => fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;

    describe('bağlantı kartı', () => {
        const render = (dto = notConnectedWhatsApp) => {
            setup();
            const fixture = TestBed.createComponent(WhatsAppConnectionCardComponent);

            fixture.componentRef.setInput('clinicId', 'k1');
            fixture.componentRef.setInput('connection', dto);
            fixture.detectChanges();

            return fixture;
        };

        it('bağlı değilken dört alanlı form ve webhook değerleri görünür; gizli alanlar parola türünde', () => {
            const fixture = render();
            const form = el(fixture, 'whatsapp-credentials-form')!;

            expect(form).toBeTruthy();
            expect((form.querySelector('#waAccessToken') as HTMLInputElement).type).toBe('password');
            expect((form.querySelector('#waAppSecret') as HTMLInputElement).type).toBe('password');
            expect(el(fixture, 'whatsapp-webhook-pending')!.textContent).toContain('hesap bağlanınca');
            expect(el(fixture, 'whatsapp-webhook')!.textContent).not.toContain('webhooks/');
        });

        it('dört alan dolunca bağlanır, gizli alanlar temizlenir ve yeni durum yayınlanır', () => {
            const fixture = render();
            const card = fixture.componentInstance;
            const emitted = vi.fn();

            card.connectionChange.subscribe(emitted);
            expect(card.canSubmit()).toBe(false);
            card.phoneNumberId = ' 100200300400 ';
            card.businessAccountId = '500600700800';
            card.accessToken = 'EAAG-gizli';
            card.appSecret = 'uygulama-gizli';

            card.connect();

            expect(service.connect).toHaveBeenCalledWith('k1', {
                phoneNumberId: '100200300400',
                businessAccountId: '500600700800',
                accessToken: 'EAAG-gizli',
                appSecret: 'uygulama-gizli'
            });
            expect(card.accessToken).toBe('');
            expect(card.appSecret).toBe('');
            expect(emitted).toHaveBeenCalledWith(connectedWhatsApp);
        });

        it('bağlıyken ayrıntı ve maskeli belirteç görünür; belirteç yenilemede gizli anahtar istenmez', () => {
            const fixture = render(connectedWhatsApp);

            expect(el(fixture, 'whatsapp-connection-details')!.textContent).toContain('••••1234');
            expect(el(fixture, 'whatsapp-webhook')!.textContent).toContain('https://api.ornek.test/api/whatsapp/webhooks/abc123');
            expect(el(fixture, 'whatsapp-webhook')!.textContent).toContain('dogrulama-belirteci');
            expect(el(fixture, 'whatsapp-webhook-status')!.textContent).toContain('henüz adresi doğrulamadı');
            expect(el(fixture, 'whatsapp-connection-details')!.textContent).toContain('Yüksek');
            expect(el(fixture, 'whatsapp-credentials-form')).toBeNull();

            fixture.componentInstance.openForm();
            fixture.componentInstance.accessToken = 'yeni';
            expect(fixture.componentInstance.phoneNumberId).toBe('100200300400');
            expect(fixture.componentInstance.canSubmit()).toBe(true);
        });

        it('hesap engeli Türkçe nedeniyle gösterilir', () => {
            const fixture = render({ ...connectedWhatsApp, sendingBlockedReason: 'Meta ödeme sorunu: WhatsApp hesabınıza geçerli bir ödeme yöntemi ekleyin.' });

            expect(el(fixture, 'whatsapp-blocked')!.textContent).toContain('ödeme yöntemi');
        });

        it('sunucu hatası kartta gösterilir', () => {
            const fixture = render();

            service.connect.mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 400, error: { detail: 'Meta erişim belirteci geçersiz.', extensions: { code: 'WhatsApp.Validation' } } }))
            );
            Object.assign(fixture.componentInstance, { phoneNumberId: '1', businessAccountId: '2', accessToken: 'x', appSecret: 'y' });
            fixture.componentInstance.connect();
            fixture.detectChanges();

            expect(fixture.componentInstance.actionError()).toBeTruthy();
        });
    });

    describe('gönderim kartı', () => {
        const render = (dto = connectedWhatsApp) => {
            setup();
            const fixture = TestBed.createComponent(WhatsAppSendingCardComponent);

            fixture.componentRef.setInput('clinicId', 'k1');
            fixture.componentRef.setInput('connection', dto);
            fixture.detectChanges();

            return fixture;
        };

        it('gönderim klinik beyanı istemeden kaydedilir; izin müşteri başınadır', () => {
            const fixture = render();
            const card = fixture.componentInstance;

            card.sendingEnabled.set(true);
            fixture.detectChanges();
            card.save();

            expect(service.updateSettings).toHaveBeenCalledWith('k1', expect.objectContaining({ sendingEnabled: true }));
            expect(service.updateSettings.mock.calls[0][1]).not.toHaveProperty('optInDeclarationAccepted');
        });

        it('izinli müşteri yoksa uyarır ve toplu işaretleme ekranına götürür', () => {
            const none = render();
            const text = el(none, 'whatsapp-consent-count')!;

            expect(text.textContent).toContain('Henüz WhatsApp izni olan müşteri yok');
            expect(text.querySelector('a')!.getAttribute('href')).toBe('/panel/clients/whatsapp-consent');
        });

        it('izinli müşteri sayısını yazar', () => {
            const fixture = render({ ...connectedWhatsApp, consentedClientCount: 12 });

            expect(el(fixture, 'whatsapp-consent-count')!.textContent).toContain('12 müşteride WhatsApp izni var');
        });

        it('şablon durumları gösterilir; eksik şablon varsa Meta\'ya gönderme düğmesi çıkar', () => {
            const fixture = render();

            expect(el(fixture, 'whatsapp-template-AppointmentReminder')!.textContent).toContain('Onaylandı');
            expect(el(fixture, 'whatsapp-template-VaccinationReminder')!.textContent).toContain("Meta'da yok");

            el(fixture, 'whatsapp-templates-submit')!.click();
            fixture.detectChanges();

            expect(service.submitTemplates).toHaveBeenCalledWith('k1');
            expect(el(fixture, 'whatsapp-templates-submit')).toBeNull();
        });

        it('klinik telefonu yoksa uyarı çıkar', () => {
            const fixture = render({ ...connectedWhatsApp, clinicPhoneMissing: true });

            expect(el(fixture, 'whatsapp-clinic-phone-missing')!.textContent).toContain('telefonu');
        });
    });

    describe('deneme iletisi', () => {
        it('seçilen iletiyle gönderir; başarısız deneme de geçmişi yeniletir', () => {
            setup();
            const fixture = TestBed.createComponent(WhatsAppTestMessageCardComponent);
            const attempted = vi.fn();

            fixture.componentRef.setInput('clinicId', 'k1');
            fixture.componentInstance.attempted.subscribe(attempted);
            fixture.detectChanges();
            fixture.componentInstance.phone = '0532 111 22 33';
            fixture.componentInstance.template = 'AppointmentReminder';

            fixture.componentInstance.send();
            expect(service.sendTest).toHaveBeenCalledWith('k1', '0532 111 22 33', 'AppointmentReminder');

            service.sendTest.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 502, error: { detail: 'Alıcı test numarasının izinli listesinde değil.' } })));
            fixture.componentInstance.send();
            fixture.detectChanges();

            expect(attempted).toHaveBeenCalledTimes(2);
            expect(el(fixture, 'whatsapp-test-error')).toBeTruthy();
        });
    });

    describe('gönderim geçmişi', () => {
        it('satırı Türkçe durum ve biçimli numarayla gösterir; filtre sunucuya gider', () => {
            setup();
            const fixture = TestBed.createComponent(WhatsAppMessagesCardComponent);

            fixture.componentRef.setInput('clinicId', 'k1');
            fixture.detectChanges();
            const table = el(fixture, 'whatsapp-messages-table')!;

            expect(table.textContent).toContain('Teslim edildi');
            expect(table.textContent).toContain('+90 532 111 22 33');
            expect(table.textContent).toContain('Pamuk');

            fixture.componentInstance.onStatus('Failed');
            expect(service.getMessages).toHaveBeenLastCalledWith('k1', 1, 20, 'Failed');
            expect(fixture.componentInstance.phone('')).toBe('—');
        });
    });
});
