import { HttpErrorResponse, HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { WhatsAppReminderService } from './whatsapp-reminder.service';
import { whatsAppReminderBlockLabel, whatsAppReminderSentText } from '@/app/entities/whatsapp-reminder/utils/whatsapp-reminder.utils';

describe('WhatsAppReminderService', () => {
    let api: { get: ReturnType<typeof vi.fn>; post: ReturnType<typeof vi.fn> };
    let tab: { closed: boolean; opener: unknown; location: { href: string }; close: ReturnType<typeof vi.fn> };
    let openSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        api = { get: vi.fn(), post: vi.fn() };
        tab = { closed: false, opener: {}, location: { href: '' }, close: vi.fn() };
        openSpy = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
        TestBed.configureTestingModule({ providers: [{ provide: ApiClient, useValue: api }] });
    });

    afterEach(() => openSpy.mockRestore());

    it('liste yalnız dolu filtreleri gönderir', async () => {
        api.get.mockReturnValue(of({}));
        await firstValueFrom(TestBed.inject(WhatsAppReminderService).list({ clinicId: 'c1', appointmentDate: null, vaccinationDays: 14, overdueScope: 'All' }));

        const [url, params] = api.get.mock.calls[0] as [string, HttpParams];
        expect(url).toBe('/api/v1/reminders/whatsapp');
        expect(params.keys()).toEqual(['clinicId', 'vaccinationDays', 'overdueScope']);
        expect(params.get('overdueScope')).toBe('All');
    });

    it('gönderimde sekme tıklama anında açılır, bağlantı gelince WhatsApp\'a gider; kaynak sayfaya erişim kapatılır', async () => {
        api.post.mockReturnValue(of({ url: 'https://wa.me/905321234567?text=x', text: 'x', phoneE164: '+905321234567', sent: { sentAtUtc: 'x', sentByName: 'Ben' } }));
        const body = { clientId: 'cl1', targetType: 'Appointment' as const, targetId: 'a1' };

        const result$ = TestBed.inject(WhatsAppReminderService).sendAndOpen(body);
        expect(openSpy).toHaveBeenCalledWith('', '_blank');
        expect(tab.opener).toBeNull();

        await firstValueFrom(result$);
        expect(api.post).toHaveBeenCalledWith('/api/v1/reminders/whatsapp/sends', body);
        expect(tab.location.href).toBe('https://wa.me/905321234567?text=x');
    });

    it('ret olursa sekme kapanır ve hata olumlu dilli metindir', async () => {
        api.post.mockReturnValue(
            throwError(() => new HttpErrorResponse({ status: 400, error: { status: 400, code: 'Clients.RemindersOptedOut', detail: 'Müşteri hatırlatma istemiyor.' } }))
        );

        await expect(firstValueFrom(TestBed.inject(WhatsAppReminderService).sendAndOpen({ clientId: 'cl1', targetType: 'Vaccination', targetId: 'v1' }))).rejects.toThrow(
            'Müşteri hatırlatma almamayı seçti'
        );
        expect(tab.close).toHaveBeenCalled();
    });

    it('engel ve gönderim metinleri', () => {
        expect(whatsAppReminderBlockLabel('PhoneMissing')).toBe('Cep telefonu eklenince gönderilebilir');
        expect(whatsAppReminderBlockLabel(null)).toBeNull();
        expect(whatsAppReminderSentText({ sentAtUtc: '2026-12-01T11:05:00Z', sentByName: 'Ayşe' })).toBe('Gönderildi · Ayşe · 01.12.2026 14:05');
        expect(whatsAppReminderSentText(null)).toBeNull();
    });
});
