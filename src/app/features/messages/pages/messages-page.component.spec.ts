import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ClientSearchService } from '@/app/entities/client/services/client-search.service';
import type { ConversationDetail, ConversationEntry, ConversationListItem, MessagingSummary } from '@/app/entities/messaging/models/messaging.model';
import { MessagingError, MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { MessagingSummaryState } from '@/app/entities/messaging/services/messaging-summary.state';
import { NotificationService } from '@/app/entities/notification/notification.service';
import { PetCardDataService } from '@/app/entities/patient/services/pet-card-data.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { MessagesPageComponent } from './messages-page.component';

const item = (id: string, extra: Partial<ConversationListItem> = {}): ConversationListItem => ({
    id,
    status: 'Open',
    turn: 'Clinic',
    clientId: 'c1',
    clientName: 'Deneme Müşteri',
    petId: null,
    petName: null,
    speciesName: null,
    assignedUserId: null,
    assignedName: null,
    assignedIsVeterinarian: false,
    awaitingSinceUtc: new Date(Date.now() - 38 * 60_000).toISOString(),
    lastMessageAtUtc: new Date().toISOString(),
    lastMessageText: `Mesaj ${id}`,
    lastMessageFromOwner: true,
    lastMessageAttachmentCount: 0,
    messageCount: 1,
    closedAtUtc: null,
    ...extra
});

const entry = (sequence: number, extra: Partial<ConversationEntry> = {}): ConversationEntry => ({
    id: `e${sequence}`,
    sequence,
    kind: 'OwnerMessage',
    createdAtUtc: new Date().toISOString(),
    text: `Metin ${sequence}`,
    authorName: null,
    authorTitle: null,
    targetName: null,
    relatedId: null,
    eventAtUtc: null,
    files: [],
    ...extra
});

const detail = (conversation: ConversationListItem, entries = [entry(1)], extra: Partial<ConversationDetail> = {}): ConversationDetail => ({
    conversation,
    clientPhone: null,
    petBreed: null,
    petBirthDate: null,
    ownerLastReadSequence: 0,
    lastSequence: entries.at(-1)!.sequence,
    canWrite: true,
    writeBlockedReason: null,
    ownerLastSeenAtUtc: null,
    entries,
    hasEarlier: false,
    ...extra
});

const SUMMARY: MessagingSummary = { isEnabled: true, awaitingClinicCount: 1, awaitingOwnerCount: 1, mineCount: 0, veterinarianCount: 0, withoutPetCount: 2, closedTodayCount: 0, oldestAwaitingSinceUtc: null };

describe('MessagesPageComponent', () => {
    let fixture: ComponentFixture<MessagesPageComponent>;
    let service: Record<'conversations' | 'conversation' | 'reply' | 'close' | 'reopen' | 'settings' | 'assignees', ReturnType<typeof vi.fn>>;
    const refresh = vi.fn();
    const refreshUnreadCount = vi.fn(() => of(0));
    const params = new BehaviorSubject(convertToParamMap({}));

    const create = async (items: ConversationListItem[], options: { query?: Record<string, string>; enabled?: boolean; readOnly?: boolean; closedTotal?: number; canChangeSettings?: boolean } = {}) => {
        refresh.mockClear();
        refreshUnreadCount.mockClear();
        params.next(convertToParamMap(options.query ?? {}));
        service = {
            conversations: vi.fn((q: { status: string }) => of(q.status === 'Closed' ? { items: [], total: options.closedTotal ?? 0 } : { items, total: items.length })),
            conversation: vi.fn((id: string) => of(detail(item(id)))),
            reply: vi.fn(),
            close: vi.fn(),
            reopen: vi.fn(),
            assignees: vi.fn(() => of([{ userId: 'u1', name: 'Elif Kaya', title: 'Sekreter', isVeterinarian: false }])),
            settings: vi.fn(() => of({ clinicId: 'k1', isEnabled: options.enabled ?? true, afterHoursNoticeEnabled: true, isPortalOpen: true, updatedAtUtc: null }))
        };
        TestBed.configureTestingModule({
            imports: [MessagesPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { queryParamMap: params } },
                { provide: MessagingService, useValue: service },
                { provide: MessagingSummaryState, useValue: { summary: signal({ ...SUMMARY, isEnabled: options.enabled ?? true }), refresh } },
                { provide: NotificationService, useValue: { refreshUnreadCount } },
                { provide: AuthService, useValue: { getClinicId: () => 'k1', getUserId: () => 'u1', hasOperationClaim: (claim: string) => claim !== CLINICS_UPDATE_CLAIM || (options.canChangeSettings ?? true) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: signal(options.readOnly ?? false) } },
                { provide: PetsService, useValue: { getPetSummary: () => throwError(() => new Error('x')), getPets: () => of({ items: [] }) } },
                { provide: ClientSearchService, useValue: { search: () => of([]) } },
                { provide: ClientsService, useValue: {} },
                { provide: PetCardDataService, useValue: { openItems: () => of(null), ownerBalance: () => of(null) } }
            ]
        });
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(MessagesPageComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    const find = (testId: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

    it('konuşmaları "Sıra bizde" ve "Sıra hasta sahibinde" diye ayırır; uzun bekleyenin süresi görünür', async () => {
        const root = await create([item('a'), item('b', { turn: 'Owner', awaitingSinceUtc: null, lastMessageFromOwner: false })]);

        expect(root.textContent).toContain('Sıra bizde');
        expect(root.textContent).toContain('Sıra hasta sahibinde');
        expect(root.querySelectorAll('[data-testid="messages-row"]').length).toBe(2);
        expect(root.querySelector('.row--long')?.textContent).toContain('38 dk');
    });

    it('hiç yazışma yoksa açıklama ve ayar anahtarları gelir; kapanmış yazışma varsa liste kalır', async () => {
        await create([], { enabled: false });
        expect(find('messages-empty')?.textContent).toContain('Mesajlaşma kapalı');
        expect(find('messaging-enabled')).not.toBeNull();

        TestBed.resetTestingModule();
        await create([], { closedTotal: 3 });
        expect(find('messages-empty')).toBeNull();
        expect(find('messages-show-closed')).not.toBeNull();
    });

    it('klinik ayarı yetkisi olmayana anahtar çıkmaz, ayar da istenmez', async () => {
        await create([], { canChangeSettings: false });

        expect(find('messages-empty')?.textContent).toContain('Henüz yazışma yok');
        expect(find('messaging-enabled')).toBeNull();
        expect(service.settings).not.toHaveBeenCalled();
    });

    it('gönderilen yanıt yazışmaya eklenir, kutu boşalır, liste ve sayılar yenilenir', async () => {
        await create([item('a')], { query: { conversation: 'a' } });

        const page = fixture.componentInstance;
        const draft = { requestId: 'r1', text: 'Bekleriz', files: [] };

        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Elif Kaya olarak yazıyorsunuz');

        service.reply.mockReturnValue(of(detail(item('a', { turn: 'Owner', awaitingSinceUtc: null }), [entry(1), entry(2, { kind: 'ClinicMessage', text: 'Bekleriz', authorName: 'Elif Kaya' })])));
        page.send(draft);
        fixture.detectChanges();

        expect(service.reply).toHaveBeenCalledWith('a', draft);
        expect(page.entries().length).toBe(2);
        expect(page.draft().text).toBe('');
        expect(find('conversation-state')?.textContent).toContain('Hasta sahibi bekleniyor');
        expect(service.conversations).toHaveBeenCalledTimes(2);
        expect(refresh).toHaveBeenCalledTimes(2);
        expect(refreshUnreadCount).toHaveBeenCalledTimes(1);
    });

    it('gönderim başarısızsa yazı ve istek anahtarı kalır; taslak başka konuşmaya karışmaz', async () => {
        await create([item('a'), item('b')], { query: { conversation: 'a' } });

        const page = fixture.componentInstance;

        service.reply.mockReturnValue(throwError(() => new MessagingError('Mesaj gönderilemedi.', null)));
        page.send({ requestId: 'r1', text: 'Bekleriz', files: [] });
        fixture.detectChanges();
        expect(page.draft()).toEqual({ requestId: 'r1', text: 'Bekleriz', files: [] });
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Mesaj gönderilemedi.');

        params.next(convertToParamMap({ conversation: 'b' }));
        fixture.detectChanges();
        expect(page.draft().text).toBe('');
        expect(page.sendError()).toBeNull();

        params.next(convertToParamMap({ conversation: 'a' }));
        expect(page.draft().text).toBe('Bekleriz');
    });

    it('kapatma onay sormaz, görülen son kaydı gönderir ve geri alınabilir', async () => {
        await create([item('a')], { query: { conversation: 'a' } });
        service.close.mockReturnValue(of(detail(item('a', { status: 'Closed' }), [entry(1), entry(2, { kind: 'Closed' })])));
        find('conversation-close')!.click();
        fixture.detectChanges();

        expect(service.close).toHaveBeenCalledWith('a', 1);
        expect(find('conversation-closed')?.textContent).toContain('Konuşma kapatıldı');

        service.reopen.mockReturnValue(of(detail(item('a'))));
        find('conversation-reopen')!.click();
        expect(service.reopen).toHaveBeenCalledWith('a');
    });

    it('kapatırken yeni mesaj geldiyse yazışma tazelenir ve neden kapanmadığı yazar', async () => {
        await create([item('a')], { query: { conversation: 'a' } });
        service.close.mockReturnValue(throwError(() => new MessagingError('Bu sırada yeni mesaj geldi.', 'Messaging.NewMessageArrived')));
        service.conversation.mockReturnValue(of(detail(item('a'), [entry(1), entry(2)])));
        find('conversation-close')!.click();
        fixture.detectChanges();

        expect(find('conversation-action-error')?.textContent).toContain('yeni mesaj geldi');
        expect(fixture.componentInstance.entries().length).toBe(2);
    });

    it('salt okunur işletmede yazma kutusu, eylemler ve "Yeni mesaj" yoktur', async () => {
        const root = await create([item('a')], { query: { conversation: 'a' }, readOnly: true });

        expect(find('conversation')).not.toBeNull();
        expect(root.querySelector('[data-testid="message-composer"]')).toBeNull();
        expect(find('conversation-close')).toBeNull();
        expect(find('messages-new')).toBeNull();
    });
});
