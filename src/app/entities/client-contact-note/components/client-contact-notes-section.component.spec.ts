import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { ClientContactNoteVm } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { ClientContactNotesService } from '@/app/entities/client-contact-note/services/client-contact-notes.service';
import type { ClientConversation, ConversationListItem } from '@/app/entities/messaging/models/messaging.model';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { provideRouter } from '@angular/router';
import { ClientContactNotesSectionComponent } from './client-contact-notes-section.component';

const vm = (id: string, contactedAtUtc: string, extra: Partial<ClientContactNoteVm> = {}): ClientContactNoteVm => ({
    id,
    contactedAtUtc,
    channel: 'Phone',
    text: 'Not ' + id,
    petId: null,
    petName: null,
    followUpOn: null,
    followUpDoneAtUtc: null,
    followUpDoneByName: null,
    createdByName: 'Elif K.',
    edited: false,
    canEdit: true,
    ...extra
});

describe('ClientContactNotesSectionComponent', () => {
    let fixture: ComponentFixture<ClientContactNotesSectionComponent>;
    let service: { list: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn>; completeFollowUp: ReturnType<typeof vi.fn> };

    const clientConversations = vi.fn();
    const conversation = (id: string, lastMessageAtUtc: string, extra: Partial<ConversationListItem> = {}): ClientConversation => ({
        conversation: { id, status: 'Open', turn: 'Clinic', clientId: 'c1', clientName: 'Deneme Müşteri', petId: 'p1', petName: 'Pamuk', awaitingSinceUtc: null, lastMessageAtUtc, messageCount: 5, ...extra } as ConversationListItem,
        replierNames: ['Elif Kaya', 'Ece Tuna'],
        recentMessages: []
    });

    const create = (notes: ClientContactNoteVm[], canWrite: boolean) => {
        service = { list: vi.fn(() => of(notes)), create: vi.fn(), update: vi.fn(), delete: vi.fn(() => of(undefined)), completeFollowUp: vi.fn() };
        TestBed.configureTestingModule({
            imports: [ClientContactNotesSectionComponent],
            providers: [provideRouter([]), { provide: ClientContactNotesService, useValue: service }, { provide: MessagingService, useValue: { clientConversations } }]
        });
        fixture = TestBed.createComponent(ClientContactNotesSectionComponent);
        fixture.componentRef.setInput('clientId', 'c1');
        fixture.componentRef.setInput('pets', [{ id: 'p1', name: 'Pamuk' }]);
        fixture.componentRef.setInput('canWrite', canWrite);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    const el = () => fixture.nativeElement as HTMLElement;

    const rerender = () => {
        fixture.detectChanges();

        return el();
    };

    it('müşterinin notlarını ister, satırları ve tekrar ara fişini gösterir', () => {
        const root = create([vm('a', '2026-12-10T08:00:00Z', { followUpOn: '2026-12-31', petName: 'Pamuk' }), vm('b', '2026-11-12T08:00:00Z', { channel: 'WhatsApp' })], true);

        expect(service.list).toHaveBeenCalledWith('c1');
        expect(root.querySelectorAll('[data-testid="contact-note-row"]').length).toBe(2);
        expect(root.textContent).toContain('WhatsApp');
        expect(root.querySelector('[data-testid="contact-note-follow-up"]')?.textContent).toContain('Tekrar ara');
        expect(root.querySelector('[data-testid="contact-note-composer"]')).not.toBeNull();
    });

    it('portal yazışması notlarla aynı sırada durur, filtreyle ayrılır; izin yoksa istenmez', () => {
        clientConversations.mockReset().mockReturnValue(of({ items: [conversation('k1', '2026-12-10T10:00:00Z'), conversation('k2', '2026-11-01T10:00:00Z', { status: 'Closed' })], total: 2 }));
        create([vm('a', '2026-12-10T08:00:00Z')], true);
        expect(clientConversations).not.toHaveBeenCalled();

        fixture.componentRef.setInput('showConversations', true);
        fixture.componentRef.setInput('canMessage', true);
        const root = rerender();

        expect(fixture.componentInstance.rows().map((r) => r.id)).toEqual(['k1', 'a', 'k2']);
        expect(root.querySelectorAll('[data-testid="contact-conversation-row"]').length).toBe(2);
        expect(root.textContent).toContain('Yanıtlayanlar: Elif Kaya, Ece Tuna');
        expect(root.querySelector('[data-testid="contact-conversation-open"]')?.getAttribute('href')).toContain('conversation=k1');
        expect(root.querySelector('[data-testid="contact-notes-message"]')?.getAttribute('href')).toContain('clientId=c1');

        fixture.componentInstance.filter.set('Portal');
        expect(rerender().querySelectorAll('[data-testid="contact-note-row"]').length).toBe(0);
    });

    it('tekrar aranacaklar filtresi yalnız günü olan notları bırakır', () => {
        create([vm('a', '2026-12-10T08:00:00Z', { followUpOn: '2026-12-31' }), vm('b', '2026-11-12T08:00:00Z')], true);
        fixture.componentInstance.filter.set('FollowUp');

        expect(rerender().querySelectorAll('[data-testid="contact-note-row"]').length).toBe(1);
    });

    it('yazma izni yoksa form ve düzenle/sil yok', () => {
        const root = create([vm('a', '2026-12-10T08:00:00Z')], false);

        expect(root.querySelector('[data-testid="contact-note-composer"]')).toBeNull();
        expect(root.querySelector('[data-testid="contact-note-edit"]')).toBeNull();
    });

    it('başkasının notunda (canEdit=false) düzenle/sil gösterilmez', () => {
        const root = create([vm('a', '2026-12-10T08:00:00Z', { canEdit: false })], true);

        expect(root.querySelector('[data-testid="contact-note-edit"]')).toBeNull();
        expect(root.querySelector('[data-testid="contact-note-delete"]')).toBeNull();
    });

    it('yeni not kanal, metin, hasta ve tekrar ara günüyle gönderilir; listeye eklenir', () => {
        create([vm('a', '2026-12-01T08:00:00Z')], true);
        const saved = vm('n', '2026-12-10T08:00:00Z', { text: 'Yarın gelecek' });

        service.create.mockReturnValue(of(saved));
        const c = fixture.componentInstance;

        c.patch({ channel: 'WhatsApp', text: '  Yarın gelecek ', petId: 'p1', followUp: { kind: 'date' }, followUpDate: '2026-12-11' });
        c.save();

        expect(service.create).toHaveBeenCalledWith('c1', { channel: 'WhatsApp', text: 'Yarın gelecek', contactedAtUtc: null, petId: 'p1', followUpOn: '2026-12-11' });
        expect(c.notes().map((n) => n.id)).toEqual(['n', 'a']);
        expect(c.form().text).toBe('');
    });

    it('boş metin kaydedilemez; elle tarih seçilip gün girilmezse de', () => {
        create([], true);
        const c = fixture.componentInstance;

        expect(c.canSave()).toBe(false);
        c.patch({ text: 'x', followUp: { kind: 'date' } });
        expect(c.canSave()).toBe(false);
        c.patch({ followUpDate: '2026-12-20' });
        expect(c.canSave()).toBe(true);
    });

    it('düzenleme mevcut değerleri forma alır, PUT ile kaydeder ve satırı günceller', () => {
        create([vm('a', '2026-12-10T08:00:00Z', { followUpOn: '2026-12-12' })], true);
        const c = fixture.componentInstance;

        c.startEdit(c.notes()[0]);
        expect(c.form().followUpDate).toBe('2026-12-12');
        expect(c.form().contactedAtLocal).toBe('2026-12-10T11:00');

        service.update.mockReturnValue(of(vm('a', '2026-12-10T08:00:00Z', { text: 'Düzeltildi', edited: true })));
        c.patch({ text: 'Düzeltildi' });
        c.save();

        expect(service.update).toHaveBeenCalledWith('c1', 'a', expect.objectContaining({ text: 'Düzeltildi', followUpOn: '2026-12-12', contactedAtUtc: '2026-12-10T08:00:00.000Z' }));
        expect(c.notes()[0].text).toBe('Düzeltildi');
        expect(c.editingId()).toBeNull();
    });

    it('kaydetme hatası formda gösterilir, yazılan metin kaybolmaz', () => {
        create([], true);
        const c = fixture.componentInstance;

        service.create.mockReturnValue(throwError(() => new Error('Peşin müşteriye görüşme notu yazılamaz.')));
        c.patch({ text: 'Aradım' });
        c.save();

        expect(rerender().querySelector('[data-testid="contact-note-form-error"]')?.textContent).toContain('Peşin müşteriye');
        expect(c.form().text).toBe('Aradım');
    });

    it('silme onaydan sonra notu listeden kaldırır', () => {
        create([vm('a', '2026-12-10T08:00:00Z'), vm('b', '2026-12-09T08:00:00Z')], true);
        (el().querySelector('[data-testid="contact-note-delete"]') as HTMLButtonElement).click();
        (rerender().querySelector('[data-testid="contact-note-delete-confirm"]') as HTMLButtonElement).click();

        expect(service.delete).toHaveBeenCalledWith('c1', 'a');
        expect(fixture.componentInstance.notes().map((n) => n.id)).toEqual(['b']);
    });

    it('"Arandı" başkasının notunda da çalışır, satır kapatılmış görünür ve filtreden düşer', () => {
        create([vm('a', '2026-12-10T08:00:00Z', { followUpOn: '2026-12-10', canEdit: false }), vm('b', '2026-12-09T08:00:00Z', { followUpOn: '2026-12-31' })], true);
        const closed = vm('a', '2026-12-10T08:00:00Z', { followUpOn: '2026-12-10', followUpDoneAtUtc: '2026-12-10T09:00:00Z', followUpDoneByName: 'Sekreter Ayşe', canEdit: false });

        service.completeFollowUp.mockReturnValue(of({ note: closed, resultNote: null }));
        (el().querySelector('[data-testid="contact-note-mark-called"]') as HTMLButtonElement).click();

        expect(service.completeFollowUp).toHaveBeenCalledWith('c1', 'a');
        const root = rerender();

        expect(root.querySelector('[data-testid="contact-note-follow-up-done"]')?.textContent).toContain('Arandı');
        expect(root.querySelectorAll('[data-testid="contact-note-mark-called"]').length).toBe(1);
        fixture.componentInstance.filter.set('FollowUp');
        expect(rerender().querySelectorAll('[data-testid="contact-note-row"]').length).toBe(1);
    });

    it('yazma izni yoksa "Arandı" düğmesi yok', () => {
        const root = create([vm('a', '2026-12-10T08:00:00Z', { followUpOn: '2026-12-10' })], false);

        expect(root.querySelector('[data-testid="contact-note-mark-called"]')).toBeNull();
    });
});
