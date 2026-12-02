import { TestBed } from '@angular/core/testing';
import type { VaccinationCalendarItemVm } from '@/app/entities/vaccination/models/vaccination-calendar.model';
import { AppointmentCalendarGridComponent, type DayBoardVaccines } from './appointment-calendar-grid.component';

const vaccine = (key: string, state: VaccinationCalendarItemVm['state'] = 'DueToday'): VaccinationCalendarItemVm => ({
    key,
    vaccinationId: key,
    kind: state === 'Completed' ? 'Applied' : 'NextDue',
    state,
    dateKey: '2026-11-02',
    atUtc: null,
    petId: null,
    petName: `Hasta ${key}`,
    clientId: null,
    clientName: 'Sahip',
    vaccineDefinitionId: null,
    vaccineName: 'Kedi Lösemisi (FeLV)',
    notes: null,
    timeSpecified: false
});

describe('AppointmentCalendarGridComponent', () => {
    const setup = (vaccines: DayBoardVaccines) => {
        const fixture = TestBed.createComponent(AppointmentCalendarGridComponent);

        fixture.componentRef.setInput('dateKey', '2026-11-02');
        fixture.componentRef.setInput('columns', []);
        fixture.componentRef.setInput('vaccines', vaccines);
        fixture.componentRef.setInput('start', 9 * 60);
        fixture.componentRef.setInput('end', 18 * 60);
        fixture.detectChanges();

        return { fixture, el: fixture.nativeElement as HTMLElement };
    };

    it('saatsiz aşılar basmadan görünür: başlığın altındaki "Saatsiz" satırında, çoksa "+N" ile açılır; renk ve tıklama korunur', () => {
        const untimed = [vaccine('u0', 'Overdue'), ...Array.from({ length: 8 }, (_, i) => vaccine(`u${i + 1}`))];
        const { fixture, el } = setup({ timed: [], untimed, afterHours: [], applied: [], waiting: 9 });
        const picked: string[] = [];

        fixture.componentInstance.vaccinePick.subscribe((p) => picked.push(p.item.key));

        const row = el.querySelector<HTMLElement>('[data-testid="calendar-untimed-row"]')!;
        const cards = () => Array.from(row.querySelectorAll<HTMLButtonElement>('[data-testid^="calendar-vaccine-u"]'));

        expect(row.textContent).toContain('Saatsiz');
        // Kapalıyken satır alçak kalır: üç kart ve kalanların sayısı.
        expect(cards().length).toBe(3);
        expect(row.querySelector('[data-testid="calendar-untimed-more"]')?.textContent).toContain('+6 saatsiz aşı daha');
        // Gecikmiş kırmızı, bekleyen nötr; durum sınıfı sabit sınıfları silmez.
        expect(cards()[0].className).toContain('border-l-red-600');
        expect(cards()[1].className).not.toContain('border-l-red-600');
        expect(cards().every((c) => c.classList.contains('border-l-[3px]') && c.classList.contains('shrink-0'))).toBe(true);

        cards()[0].click();
        expect(picked).toEqual(['u0']);

        row.querySelector<HTMLButtonElement>('[data-testid="calendar-untimed-more"]')!.click();
        fixture.detectChanges();

        expect(cards().length).toBe(9);
        // Açıkken satır kendi içinde kayar; sabit başlık takvimi örtmez.
        expect(cards()[0].parentElement!.classList).toContain('overflow-y-auto');
        // Başlıkta saatsiz listesi yok; uygulanan da yoksa bağlantı çizilmez.
        expect(el.querySelector('[data-testid="calendar-vaccine-list-toggle"]')).toBeNull();
    });

    it('dört saatsiz aşı "+N" olmadan; mesai dışı saatli aşı satırda saatiyle', () => {
        const late = { ...vaccine('late'), timeSpecified: true, atUtc: '2026-11-02T17:30:00Z' };
        const { el } = setup({ timed: [], untimed: [vaccine('u0'), vaccine('u1'), vaccine('u2')], afterHours: [late], applied: [], waiting: 4 });
        const row = el.querySelector<HTMLElement>('[data-testid="calendar-untimed-row"]')!;

        expect(row.querySelectorAll('[data-testid^="calendar-vaccine-"]').length).toBe(4);
        expect(row.querySelector('[data-testid="calendar-untimed-more"]')).toBeNull();
        // 17:30Z = 20:30 İstanbul.
        expect(row.querySelector('[data-testid="calendar-vaccine-late"]')?.textContent).toContain('20:30');
    });

    it('saatsiz aşı yoksa "Saatsiz" satırı çizilmez', () => {
        const { el } = setup({ timed: [], untimed: [], afterHours: [], applied: [], waiting: 0 });

        expect(el.querySelector('[data-testid="calendar-untimed-row"]')).toBeNull();
    });

    it('uygulanan liste satırları büzülmez, liste kendi içinde kayar (uzun listede yazı kesilmesin)', () => {
        const applied = Array.from({ length: 4 }, (_, i) => vaccine(`a${i}`, 'Completed'));
        const { fixture, el } = setup({ timed: [], untimed: [vaccine('u0')], afterHours: [], applied, waiting: 1 });

        const toggle = el.querySelector<HTMLButtonElement>('[data-testid="calendar-vaccine-list-toggle"]')!;

        expect(toggle.textContent).toContain('Uygulananlar');
        toggle.click();
        fixture.detectChanges();

        const list = el.querySelector<HTMLElement>('[data-testid="calendar-vaccine-list"]')!;
        const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-testid^="calendar-vaccine-list-item-"]'));

        expect(list.classList).toContain('overflow-y-auto');
        expect(list.textContent).toContain('Uygulandı · 4');
        expect(list.textContent).not.toContain('Saatsiz');
        expect(rows.length).toBe(4);
        // `truncate` overflow'u gizler, flex öğesinin min-height:auto'su 0 olur; shrink-0 olmadan satırlar max-height'e sığmak için ezilir.
        expect(rows.every((r) => r.classList.contains('shrink-0') && r.classList.contains('truncate'))).toBe(true);
        // Durum rengi sınıfı ([class] bağlaması) sabit sınıfları silmemeli.
        expect(rows.every((r) => r.classList.contains('border-l-[3px]'))).toBe(true);
    });
});
