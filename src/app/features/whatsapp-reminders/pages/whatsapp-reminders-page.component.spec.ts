import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { WhatsAppReminderItemDto, WhatsAppReminderListDto } from '@/app/entities/whatsapp-reminder/models/whatsapp-reminder.model';
import { WhatsAppReminderService } from '@/app/entities/whatsapp-reminder/services/whatsapp-reminder.service';
import { WhatsAppRemindersPageComponent } from './whatsapp-reminders-page.component';

const item = (over: Partial<WhatsAppReminderItemDto> = {}): WhatsAppReminderItemDto => ({
    targetType: 'Appointment',
    targetId: 'a1',
    atUtc: '2026-12-02T07:00:00Z',
    isOverdue: false,
    clientId: 'cl1',
    clientName: 'Ayşe Yılmaz',
    petId: 'p1',
    petName: 'Pamuk',
    title: null,
    appointmentType: 'Checkup',
    blocked: null,
    lastSent: null,
    ...over
});

const list = (over: Partial<WhatsAppReminderListDto> = {}): WhatsAppReminderListDto => ({
    appointmentDate: '2026-12-02',
    vaccinationsFrom: '2026-12-01',
    vaccinationsTo: '2026-12-07',
    appointments: [item()],
    vaccinations: [item({ targetType: 'Vaccination', targetId: 'v1', title: 'Kuduz', appointmentType: null, atUtc: '2026-12-04T09:00:00Z' })],
    truncated: false,
    ...over
});

describe('WhatsAppRemindersPageComponent (Randevular > Hatırlatmalar)', () => {
    let fixture: ComponentFixture<WhatsAppRemindersPageComponent>;
    let el: HTMLElement;
    let api: { list: ReturnType<typeof vi.fn>; sendAndOpen: ReturnType<typeof vi.fn> };
    let readOnly: boolean;

    async function create(data: WhatsAppReminderListDto): Promise<void> {
        api.list.mockReturnValue(of(data));
        await TestBed.configureTestingModule({
            imports: [WhatsAppRemindersPageComponent],
            providers: [
                provideRouter([]),
                { provide: WhatsAppReminderService, useValue: api },
                { provide: AuthService, useValue: { getClinicId: () => 'c1', hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => readOnly } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(WhatsAppRemindersPageComponent);
        el = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    const rows = () => Array.from(el.querySelectorAll<HTMLElement>('[data-testid="wa-row"]'));
    const sendButton = (row: HTMLElement) => row.querySelector<HTMLButtonElement>('[data-testid="wa-send"]')!;

    beforeEach(() => {
        readOnly = false;
        api = { list: vi.fn(), sendAndOpen: vi.fn() };
    });

    it('ilk açılışta sunucu varsayılanını (yarın, 7 gün, son 1 ay gecikmiş) ister ve iki bölümü gösterir', async () => {
        await create(list());

        expect(api.list).toHaveBeenCalledWith({ clinicId: 'c1', appointmentDate: null, vaccinationDays: 7, overdueScope: 'Recent' });
        expect(el.querySelector('[data-testid="wa-appointments"]')!.textContent).toContain('Randevular');
        expect(el.querySelector('[data-testid="wa-vaccinations"]')!.textContent).toContain('Kuduz aşısı');
        expect(rows()).toHaveLength(2);
        expect(rows()[0].textContent).toContain('Pamuk');
        expect(rows()[0].textContent).toContain('Ayşe Yılmaz');
        expect(sendButton(rows()[0]).textContent).toContain("WhatsApp'tan gönder");
    });

    it('telefonu olmayan ve hatırlatma istemeyen müşteride düğme pasif, neden olumlu dille yazılır', async () => {
        await create(list({ appointments: [item({ blocked: 'PhoneMissing' }), item({ targetId: 'a2', blocked: 'RemindersOptedOut' })], vaccinations: [] }));

        const [noPhone, optedOut] = rows();
        expect(sendButton(noPhone).disabled).toBe(true);
        expect(noPhone.querySelector('[data-testid="wa-blocked"]')!.textContent).toContain('Cep telefonu eklenince gönderilebilir');
        expect(sendButton(optedOut).disabled).toBe(true);
        expect(optedOut.querySelector('[data-testid="wa-blocked"]')!.textContent).toContain('Müşteri hatırlatma almamayı seçti');
        expect(el.querySelector('[data-testid="wa-appointments"]')!.textContent).toContain('2 gönderilemez');
    });

    it('otomatik gönderilen satırda "Otomatik gönderildi · saat · durum" yazar ve elle gönderim kapalıdır; başarısızsa açık kalır (ADR-057)', async () => {
        await create(
            list({
                appointments: [
                    item({ blocked: 'AutoSent', autoSent: { atUtc: '2026-12-01T07:00:00Z', status: 'Delivered', errorMessage: null } }),
                    item({ targetId: 'a2', blocked: null, autoSent: { atUtc: '2026-12-01T07:00:00Z', status: 'Failed', errorMessage: 'Alıcı WhatsApp kullanmıyor.' } }),
                    item({ targetId: 'a3', blocked: 'AutoSent', autoSent: { atUtc: '2026-12-01T07:00:00Z', status: 'Pending', errorMessage: null } })
                ],
                vaccinations: []
            })
        );


        const [delivered, failed, pending] = rows();
        expect(delivered.querySelector('[data-testid="wa-auto-sent"]')!.textContent).toContain('Otomatik gönderildi · 01.12.2026 10:00 · teslim edildi');
        expect(sendButton(delivered).disabled).toBe(true);
        expect(delivered.querySelector('[data-testid="wa-blocked"]')).toBeNull();
        expect(failed.querySelector('[data-testid="wa-auto-sent"]')!.textContent).toContain('Otomatik gönderilemedi · 01.12.2026 10:00 · Alıcı WhatsApp kullanmıyor.');
        expect(sendButton(failed).disabled).toBe(false);
        expect(pending.querySelector('[data-testid="wa-auto-sent"]')!.textContent).toContain('Otomatik gönderim sırada');
        expect(sendButton(pending).disabled).toBe(true);
        expect(el.querySelector('[data-testid="wa-appointments"]')!.textContent).toContain('2 otomatik');
        expect(el.querySelector('[data-testid="wa-appointments"]')!.textContent).not.toContain('gönderilemez');
    });

    it('önceden gönderilmiş satırda kim ve ne zaman yazar, düğme "Yeniden gönder" olur', async () => {
        await create(list({ appointments: [item({ lastSent: { sentAtUtc: '2026-12-01T11:05:00Z', sentByName: 'Sekreter Ayşe' } })], vaccinations: [] }));

        expect(rows()[0].querySelector('[data-testid="wa-sent"]')!.textContent).toContain('Gönderildi · Sekreter Ayşe · 01.12.2026 14:05');
        expect(sendButton(rows()[0]).textContent).toContain('Yeniden gönder');
    });

    it('gönderince WhatsApp açılır ve satır "gönderildi" olur', async () => {
        await create(list({ vaccinations: [] }));
        api.sendAndOpen.mockReturnValue(of({ url: 'https://wa.me/905321234567?text=x', text: 'x', phoneE164: '+905321234567', sent: { sentAtUtc: '2026-12-01T12:00:00Z', sentByName: 'Ben' } }));

        sendButton(rows()[0]).click();
        fixture.detectChanges();

        expect(api.sendAndOpen).toHaveBeenCalledWith({ clientId: 'cl1', targetType: 'Appointment', targetId: 'a1' });
        expect(rows()[0].querySelector('[data-testid="wa-sent"]')!.textContent).toContain('Ben');
    });

    it('sunucu reddederse liste yeniden okunur', async () => {
        await create(list({ vaccinations: [] }));
        api.sendAndOpen.mockReturnValue(throwError(() => new Error('Müşteri hatırlatma almamayı seçti')));

        sendButton(rows()[0]).click();
        fixture.detectChanges();

        expect(api.list).toHaveBeenCalledTimes(2);
    });

    it('"Tümü" filtresi eski gecikmiş aşıları da ister; "Gösterme" kapsamı göndermez', async () => {
        await create(list());

        fixture.componentInstance.onOverdueChange('All');
        expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ overdueScope: 'All', appointmentDate: '2026-12-02' }));

        fixture.componentInstance.onOverdueChange('None');
        expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ overdueScope: null }));
    });

    it('gecikmiş aşı satırı işaretlenir', async () => {
        await create(list({ appointments: [], vaccinations: [item({ targetType: 'Vaccination', targetId: 'v9', title: 'Karma', isOverdue: true, appointmentType: null })] }));

        expect(rows()[0].textContent).toContain('Gecikmiş');
    });

    it('izin olmayan bölüm çizilmez; salt okunur kiracıda gönderim kapalıdır', async () => {
        readOnly = true;
        await create(list({ vaccinations: null }));

        expect(el.querySelector('[data-testid="wa-vaccinations"]')).toBeNull();
        expect(sendButton(rows()[0]).disabled).toBe(true);
    });
});
