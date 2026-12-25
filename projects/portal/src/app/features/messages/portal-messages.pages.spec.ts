import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { PortalPetsApi } from '@portal/app/features/pets/portal-pets.api';
import { createSessionStub, LINK_MERKEZ, page, PET_BONCUK, PET_PAMUK } from '@portal/app/testing/portal-fixtures';
import { PortalConversationComponent } from './portal-conversation.component';
import { PortalMessageNewComponent } from './portal-message-new.component';
import { PortalMessagesApi, PortalMessagingStatus } from './portal-messages.api';
import { PortalMessagesComponent } from './portal-messages.component';
import { conversation, detail, entry, messagingStatus } from './portal-messages.fixtures';

const httpError = (code: string) => new HttpErrorResponse({ status: 409, error: { code, status: 409 } });

describe('Portal mesaj sayfaları (ADR-060)', () => {
    const params = new BehaviorSubject(convertToParamMap({ conversationId: 'k1' }));
    let api: Record<'status' | 'conversations' | 'conversation' | 'markRead' | 'send' | 'file', ReturnType<typeof vi.fn>>;

    beforeEach(() => {
        params.next(convertToParamMap({ conversationId: 'k1' }));
        api = {
            status: vi.fn(() => of(messagingStatus())),
            conversations: vi.fn(() => of(page([conversation('k1', { hasUnread: true }), conversation('k2', { petId: null, petName: null, status: 'Closed' })]))),
            conversation: vi.fn(() => of(detail(conversation('k1'), [entry(1), entry(2, { kind: 'ClinicMessage', text: 'Bekleriz', authorName: 'Elif Kaya', authorTitle: 'Sekreter' })]))),
            markRead: vi.fn(() => of(undefined)),
            send: vi.fn(),
            file: vi.fn(() => of(new Blob(['x'])))
        };
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: PortalSessionService, useValue: createSessionStub([LINK_MERKEZ]) },
                { provide: PortalMessagesApi, useValue: api },
                { provide: PortalPetsApi, useValue: { pets: () => of([PET_PAMUK, PET_BONCUK]) } },
                { provide: ActivatedRoute, useValue: { paramMap: params, snapshot: { queryParamMap: convertToParamMap({ petId: 'pet-1' }) } } }
            ]
        });
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    });

    const status = (overrides: Partial<PortalMessagingStatus>) => api.status.mockReturnValue(of(messagingStatus(overrides)));

    const open = <T>(component: Type<T>): { fixture: ComponentFixture<T>; el: HTMLElement } => {
        const fixture = TestBed.createComponent(component);

        fixture.detectChanges();
        fixture.detectChanges();

        return { fixture, el: fixture.nativeElement as HTMLElement };
    };

    const find = (el: HTMLElement, testId: string) => el.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

    const type = (el: HTMLElement, text: string) => {
        const field = el.querySelector<HTMLTextAreaElement>('[data-testid="message-input"]')!;

        field.value = text;
        field.dispatchEvent(new Event('input'));
    };

    describe('liste', () => {
        it('yazışmalar satır satır; okunmamış ve kapanmış ekran okuyucuya da söylenir', () => {
            const { el } = open(PortalMessagesComponent);
            const rows = el.querySelectorAll('[data-testid="messages-row"]');

            expect(rows.length).toBe(2);
            expect(rows[0].textContent).toContain('Yeni yanıt');
            expect(rows[1].textContent).toContain('Genel konu');
            expect(rows[1].textContent).toContain('Kapandı');
            expect(rows[0].getAttribute('href')).toBe('/messages/k1');
        });

        it('hiç yazışma yoksa ilk mesaj çağrısı ve acil uyarısı durur', () => {
            api.conversations.mockReturnValue(of(page([])));
            const { el } = open(PortalMessagesComponent);

            expect(find(el, 'messages-first')).not.toBeNull();
            expect(el.textContent).toContain('Acil durumda yazmayın, arayın.');
            expect(find(el, 'emergency-call')?.getAttribute('href')).toContain('tel:');
        });

        it('klinik mesajlaşmayı kapattıysa eski yazışmalar durur, "Yeni mesaj" yoktur', () => {
            status({ canWrite: false });
            const { el } = open(PortalMessagesComponent);

            expect(find(el, 'messages-disabled')).not.toBeNull();
            expect(find(el, 'messages-new')).toBeNull();
            expect(el.querySelectorAll('[data-testid="messages-row"]').length).toBe(2);
        });
    });

    describe('yazışma', () => {
        it('klinik yanıtında ad ve görev görünür; açılınca okundu bilgisi bir kez gider', () => {
            const { fixture, el } = open(PortalConversationComponent);

            expect(el.textContent).toContain('Elif Kaya · Sekreter');
            expect(api.markRead).toHaveBeenCalledWith(LINK_MERKEZ.linkId, 'k1', 2);
            fixture.componentInstance.load();
            expect(api.markRead).toHaveBeenCalledTimes(1);
        });

        it('mesaj gönderilince kutu boşalır; başarısızsa yazı ve istek anahtarı kalır', () => {
            const { fixture, el } = open(PortalConversationComponent);
            const page = fixture.componentInstance;

            type(el, 'Teşekkürler');
            const requestId = page.draft.requestId;

            api.send.mockReturnValueOnce(throwError(() => httpError('Messaging.ConcurrencyConflict')));
            page.send();
            fixture.detectChanges();
            expect(page.draft.text()).toBe('Teşekkürler');
            expect(el.textContent).toContain('yeniden gönderin');

            api.send.mockReturnValueOnce(of(detail(conversation('k1'), [entry(1), entry(2), entry(3, { text: 'Teşekkürler' })])));
            page.send();
            expect(api.send).toHaveBeenLastCalledWith(LINK_MERKEZ.linkId, { conversationId: 'k1' }, requestId, 'Teşekkürler', []);
            expect(page.draft.isEmpty()).toBe(true);
            expect(page.entries().length).toBe(3);
        });

        it('7 günü geçmiş yazışmaya yazılınca sunucunun açtığı yeni yazışmaya geçilir', () => {
            const { fixture, el } = open(PortalConversationComponent);

            type(el, 'Merhaba');
            api.send.mockReturnValue(of(detail(conversation('k9'), [entry(1)])));
            fixture.componentInstance.send();

            expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/messages', 'k9'], { replaceUrl: true });
        });

        it('mesai notu, randevu kartı ve kapanış satırı çizilir', () => {
            api.conversation.mockReturnValue(
                of(
                    detail(conversation('k1', { status: 'Closed' }), [
                        entry(1, { createdAtUtc: '2026-12-24T19:00:00Z' }),
                        entry(2, { kind: 'AfterHoursNotice', createdAtUtc: '2026-12-24T19:00:00Z', eventAtUtc: '2026-12-25T06:00:00Z' }),
                        entry(3, { kind: 'AppointmentCreated', eventAtUtc: '2026-12-28T13:30:00Z' })
                    ])
                )
            );
            const { el } = open(PortalConversationComponent);

            expect(find(el, 'message-after-hours')?.textContent).toContain('sabah 09:00’dan sonra yanıtlanır. Acilse arayın.');
            expect(find(el, 'message-appointment')?.textContent).toContain('16:30');
            expect(find(el, 'conversation-closed')?.textContent).toContain('Yazarsanız yeniden açılır.');
        });

        it('mesajlaşma kapalıyken yazışma okunur ama yazma kutusu yoktur', () => {
            status({ canWrite: false });
            const { el } = open(PortalConversationComponent);

            expect(el.querySelectorAll('[data-testid="message"]').length).toBe(2);
            expect(find(el, 'message-input')).toBeNull();
            expect(find(el, 'conversation-disabled')).not.toBeNull();
        });
    });

    describe('yeni mesaj', () => {
        it('vefat eden hayvan seçenekte yoktur; bağlantıdaki hayvan seçili gelir ve mesaj ona gider', () => {
            const { fixture, el } = open(PortalMessageNewComponent);

            expect(el.textContent).toContain('Pamuk');
            expect(el.textContent).not.toContain('Boncuk');
            expect(fixture.componentInstance.topic()).toBe('pet-1');

            type(el, 'İlacı ne zaman vermeliyim?');
            api.send.mockReturnValue(of(detail(conversation('k5'), [entry(1)])));
            fixture.componentInstance.send();
            expect(api.send.mock.calls[0][1]).toEqual({ petId: 'pet-1' });
            expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/messages', 'k5'], { replaceUrl: true });
        });

        it('konu seçilmeden gönderilmez; genel konu hayvansız gider', () => {
            const { fixture, el } = open(PortalMessageNewComponent);
            const page = fixture.componentInstance;

            page.topic.set(null);
            type(el, 'Çalışma saatiniz?');
            page.send();
            fixture.detectChanges();
            expect(api.send).not.toHaveBeenCalled();
            expect(el.textContent).toContain('Hayvanınızı ya da “Genel konu”yu seçin.');

            api.send.mockReturnValue(throwError(() => httpError('Messaging.Disabled')));
            page.topic.set('general');
            page.send();
            fixture.detectChanges();
            expect(api.send.mock.calls[0][1]).toEqual({ petId: null });
            expect(el.textContent).toContain('portaldan mesaj almıyor');
        });
    });
});
