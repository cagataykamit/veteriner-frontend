import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import type { DueFollowUpVm } from '@/app/entities/client-contact-note/models/client-contact-note.model';
import { ClientContactNotesService } from '@/app/entities/client-contact-note/services/client-contact-notes.service';
import { followUpYmd } from '@/app/entities/client-contact-note/utils/client-contact-note.utils';
import { TodayFollowUpsChipComponent } from './today-follow-ups-chip.component';

const row = (noteId: string, extra: Partial<DueFollowUpVm> = {}): DueFollowUpVm => ({
    noteId,
    clientId: 'c-' + noteId,
    clientName: 'Ayşe Yılmaz',
    clientPhone: '0532 111 22 33',
    petName: 'Karamel',
    channel: 'Phone',
    text: 'Aradım, açmadı',
    followUpOn: '2026-12-10',
    createdByName: 'Dr. Ece Tuna',
    ...extra
});

describe('TodayFollowUpsChipComponent', () => {
    let fixture: ComponentFixture<TodayFollowUpsChipComponent>;
    let service: { listDueFollowUps: ReturnType<typeof vi.fn>; completeFollowUp: ReturnType<typeof vi.fn> };

    const create = (canMarkCalled = true) => {
        service = {
            listDueFollowUps: vi.fn(() => of({ totalCount: 2, page: 1, items: [row('n1'), row('n2', { clientPhone: null, petName: null })] })),
            completeFollowUp: vi.fn(() => of({ note: {}, resultNote: null }))
        };
        TestBed.configureTestingModule({
            imports: [TodayFollowUpsChipComponent],
            providers: [provideRouter([]), { provide: ClientContactNotesService, useValue: service }]
        });
        fixture = TestBed.createComponent(TodayFollowUpsChipComponent);
        fixture.componentRef.setInput('value', '2');
        fixture.componentRef.setInput('canMarkCalled', canMarkCalled);
        fixture.detectChanges();
        // Panel içeriği popover'da; mantık doğrudan bileşen üzerinden sınanır, satırlar açılıştan sonra yüklenir.
        fixture.componentInstance.onShow();
    };

    const c = () => fixture.componentInstance;

    it('açılışta listeyi ilk sayfadan yükler', () => {
        create();

        expect(service.listDueFollowUps).toHaveBeenCalledWith(1, 50);
        expect(
            c()
                .data()
                ?.items.map((r) => r.noteId)
        ).toEqual(['n1', 'n2']);
    });

    it('sonuçsuz "Arandı" yalnız kapatır; satır düşer, sayfa tazelenir', () => {
        create();
        const changed = vi.fn();

        c().changed.subscribe(changed);
        c().startClose(row('n1'));
        c().save(row('n1'));

        expect(service.completeFollowUp).toHaveBeenCalledWith('c-n1', 'n1', { channel: 'Phone', resultText: null, nextFollowUpOn: null });
        expect(
            c()
                .data()
                ?.items.map((r) => r.noteId)
        ).toEqual(['n2']);
        expect(c().data()?.totalCount).toBe(1);
        expect(c().closingId()).toBeNull();
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it('sonuç yazılınca yeni not ve "yine ara" günü gönderilir', () => {
        create();
        c().startClose(row('n1'));
        c().resultText.set('  Yine açmadı ');
        c().againDays.set(1);
        c().save(row('n1'));

        expect(service.completeFollowUp).toHaveBeenCalledWith('c-n1', 'n1', { channel: 'Phone', resultText: 'Yine açmadı', nextFollowUpOn: followUpYmd(1) });
    });

    it('sonuç silinirse seçilen "yine ara" günü gönderilmez', () => {
        create();
        c().startClose(row('n1'));
        c().againDays.set(3);
        c().save(row('n1'));

        expect(service.completeFollowUp).toHaveBeenCalledWith('c-n1', 'n1', { channel: 'Phone', resultText: null, nextFollowUpOn: null });
    });

    it('hata formda kalır, satır listeden düşmez', () => {
        create();
        service.completeFollowUp.mockReturnValue(throwError(() => new Error('Bu not az önce arandı olarak işaretlenmiş.')));
        c().startClose(row('n1'));
        c().save(row('n1'));

        expect(c().saveError()).toBe('Bu not az önce arandı olarak işaretlenmiş.');
        expect(c().data()?.items.length).toBe(2);
        expect(c().closingId()).toBe('n1');
    });

    it('çip sayıyı gösterir', () => {
        create(false);

        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="open-items-chip-follow-ups"]')?.textContent).toContain('Tekrar ara');
    });
});
