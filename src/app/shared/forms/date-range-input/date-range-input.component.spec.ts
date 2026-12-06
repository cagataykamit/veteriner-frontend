import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { PRIMENG_TR } from '@/app/core/i18n/primeng-tr';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { DateRangeInputComponent } from './date-range-input.component';
import type { DateRange, DateRangePresetKey } from './date-range-presets';

@Component({
    standalone: true,
    imports: [DateRangeInputComponent, FilterFieldComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-filter-field label="Tarih aralığı" labelFor="dr" [active]="!!from() || !!to()" width="range">
            <app-date-range-input inputId="dr" [(from)]="from" [(to)]="to" [limit]="limit()" [presets]="presets()" (rangeChange)="changes.push($event)" />
        </app-filter-field>
    `
})
class HostComponent {
    readonly from = signal('');
    readonly to = signal('');
    readonly limit = signal<'none' | 'past' | 'planned'>('past');
    readonly presets = signal<readonly DateRangePresetKey[]>(['today', 'yesterday', 'last7', 'thisMonth', 'thisYear']);
    readonly changes: DateRange[] = [];
    readonly field = viewChild.required(FilterFieldComponent);
}

/** Uygulama gibi (zoneless + OnPush) ve gerçek fare/klavye olaylarıyla; "bugün" 6 Aralık 2026 (İstanbul öğlen). */
describe('DateRangeInputComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    const host = () => fixture.componentInstance;
    const root = () => fixture.nativeElement as HTMLElement;
    const field = () => root().querySelector('[data-testid="date-range-input"]') as HTMLButtonElement;
    const panel = () => document.querySelector('[data-testid="date-range-panel"]') as HTMLElement | null;
    const day = (ymd: string) => panel()!.querySelector(`[data-day="${ymd}"]`) as HTMLElement;
    const preset = (label: string) => [...panel()!.querySelectorAll('.date-range-presets button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement;
    const footer = () => panel()!.querySelector('[data-testid="date-range-footer"]')!.textContent!.replace(/\s+/g, ' ').trim();

    const open = async () => {
        await userEvent.click(field());
        await expect.poll(() => !!panel() && !!panel()!.querySelector('[data-day]')).toBe(true);
    };

    const closed = async () => {
        await expect.poll(() => field().getAttribute('aria-expanded')).toBe('false');
        await expect.poll(() => panel()).toBeNull();
    };

    beforeEach(async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-06T09:00:00Z'));
        await TestBed.configureTestingModule({ imports: [HostComponent], providers: [providePrimeNG({ translation: PRIMENG_TR })] }).compileComponents();
        fixture = TestBed.createComponent(HostComponent);
        document.body.appendChild(fixture.nativeElement);
        fixture.autoDetectChanges();
        await fixture.whenStable();
    });
    afterEach(() => {
        fixture.destroy();
        vi.useRealTimers();
    });

    it('boş alan "Tüm tarihler" yazar, × yok; değer okunur yazılır ve × ile temizlenir', async () => {
        expect(field().textContent).toContain('Tüm tarihler');
        expect(root().querySelector('[data-testid="date-range-input-clear"]')).toBeNull();

        host().from.set('2026-12-01');
        host().to.set('2026-12-15');
        await fixture.whenStable();
        expect(field().textContent).toContain('1–15 Aralık 2026');

        await userEvent.click(root().querySelector('[data-testid="date-range-input-clear"]') as HTMLElement);
        await expect.poll(() => host().from()).toBe('');
        expect(host().to()).toBe('');
        expect(host().changes).toEqual([{ from: '', to: '' }]);
    });

    it('tek uçlu değer (eski bağlantı) okunur gösterilir', async () => {
        host().from.set('2026-01-01');
        await fixture.whenStable();
        expect(field().textContent).toContain('1 Ocak 2026 ve sonrası');
    });

    it('hazır dönem hemen uygular ve paneli kapatır; "Bu ay" geçmişe dönük ekranda bugünle biter', async () => {
        await open();
        expect([...panel()!.querySelectorAll('.date-range-presets button')].map((b) => b.textContent?.trim())).toEqual(['Bugün', 'Dün', 'Son 7 gün', 'Bu ay', 'Bu yıl', 'Özel tarih aralığı']);

        await userEvent.click(preset('Bu ay'));
        await closed();
        expect(host().changes).toEqual([{ from: '2026-12-01', to: '2026-12-06' }]);
        expect(field().textContent).toContain('1–6 Aralık 2026');
    });

    it('seçili aralığın dönemi basılı görünür; alt satır aralığı ve gün sayısını yazar', async () => {
        host().from.set('2026-11-30');
        host().to.set('2026-12-06');
        await fixture.whenStable();
        await open();
        expect(preset('Son 7 gün').getAttribute('aria-pressed')).toBe('true');
        expect(footer()).toBe('30 Kasım – 6 Aralık 2026 · 7 gün');
        expect(day('2026-11-30').classList).toContain('date-range-day-edge');
        expect(day('2026-12-02').classList).toContain('date-range-day-in');
    });

    it('takvimde iki tık aralık seçer; ikinci tıktan önce alt satır bitişi ister', async () => {
        await open();
        await userEvent.click(day('2026-11-10'));
        await expect.poll(footer).toBe('Başlangıç 10 Kasım 2026 · şimdi bitiş gününe basın');
        expect(preset('Özel tarih aralığı').getAttribute('aria-pressed')).toBe('true');

        await userEvent.click(day('2026-11-20'));
        await closed();
        expect(host().changes).toEqual([{ from: '2026-11-10', to: '2026-11-20' }]);
    });

    it('bitiş başlangıçtan önceyse uçlar yer değiştirir', async () => {
        await open();
        await userEvent.click(day('2026-11-20'));
        await userEvent.click(day('2026-11-10'));
        await closed();
        expect(host().changes).toEqual([{ from: '2026-11-10', to: '2026-11-20' }]);
    });

    it('tek güne tıklanıp panel kapatılırsa (Esc) o gün seçilir', async () => {
        await open();
        await userEvent.click(day('2026-11-18'));
        await userEvent.keyboard('{Escape}');
        await closed();
        expect(host().changes).toEqual([{ from: '2026-11-18', to: '2026-11-18' }]);
    });

    it('geçmişe dönük ekranda gelecek günler pasif, tıklama seçmez; bugün sağdaki ayda', async () => {
        await open();
        expect(day('2026-12-07').classList).toContain('date-range-day-disabled');
        expect(day('2026-12-06').classList).toContain('date-range-day-today');
        expect(day('2026-11-01')).not.toBeNull();

        // Pasif gün fareyle tıklanamaz (`pointer-events: none`); doğrudan tıklama da seçmez.
        day('2026-12-07').click();
        await fixture.whenStable();
        expect(footer()).toBe('Hazır bir dönem seçin ya da takvimde başlangıç gününe basın.');
    });

    it('ileriye bakan ekran (randevular) kendi dönemlerini verir; gelecek günler seçilebilir', async () => {
        host().limit.set('planned');
        host().presets.set(['today', 'tomorrow', 'next7']);
        await fixture.whenStable();
        await open();
        expect(day('2026-12-07').classList).not.toContain('date-range-day-disabled');

        await userEvent.click(preset('Önümüzdeki 7 gün'));
        await closed();
        expect(host().changes).toEqual([{ from: '2026-12-06', to: '2026-12-12' }]);
    });

    it('filtre alanı özeti okunur aralığı yazar', async () => {
        host().from.set('2026-12-01');
        host().to.set('2026-12-15');
        await fixture.whenStable();
        expect(host().field().summaryText()).toBe('Tarih aralığı: 1–15 Aralık 2026');

        host().from.set('');
        host().to.set('');
        await fixture.whenStable();
        expect(host().field().summaryText()).toBe('Tarih aralığı');
    });
});
