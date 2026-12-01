import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import type { Mock } from 'vitest';
import type { OpenItemVisitKind, OpenItemVisitVm, OpenItemVisitsVm } from '@/app/entities/visit/models/visit-vm.model';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { chargeLinkParams, TodayOpenVisitsChipComponent, unchargedPeriodQuery } from './today-open-visits-chip.component';

type ListData = Omit<OpenItemVisitsVm, 'page' | 'pageSize'> & Partial<Pick<OpenItemVisitsVm, 'page' | 'pageSize'>>;

const row = (over: Partial<OpenItemVisitVm> = {}): OpenItemVisitVm => ({
    visitId: 'v1',
    arrivedAtUtc: '2026-10-08T07:30:00Z',
    careStatus: 'InProgress',
    petId: 'p1',
    petName: 'Pamuk',
    clientId: 'cl1',
    clientName: 'Ali Veli',
    responsibleVeterinarianName: 'Dr. Ayşe',
    latestExaminationId: 'ex1',
    chargeableWorkCount: null,
    ...over
});

describe('TodayOpenVisitsChipComponent', () => {
    let getOpenItemVisits: Mock;

    async function render(kind: OpenItemVisitKind, data: ListData, inputs: Record<string, boolean> = {}) {
        getOpenItemVisits = vi.fn().mockReturnValue(of({ page: 1, pageSize: 50, ...data }));
        await TestBed.configureTestingModule({
            imports: [TodayOpenVisitsChipComponent],
            providers: [provideRouter([]), { provide: VisitsService, useValue: { getOpenItemVisits } }]
        }).compileComponents();
        const fixture = TestBed.createComponent(TodayOpenVisitsChipComponent);

        fixture.componentRef.setInput('kind', kind);
        fixture.componentRef.setInput('label', 'Çip');
        fixture.componentRef.setInput('value', '1');
        Object.entries(inputs).forEach(([k, v]) => fixture.componentRef.setInput(k, v));
        fixture.detectChanges();
        // Panel içeriği gövdeye eklenir: açılışı doğrudan tetikleyip çizilen şablonu oku.
        fixture.componentInstance.onShow();
        fixture.detectChanges();

        return { fixture, c: fixture.componentInstance };
    }

    it('ücret ekleme adresi ziyareti ve en son muayeneyi taşır; muayene yoksa yalnız ziyaret', () => {
        expect(chargeLinkParams(row())).toEqual({ clientId: 'cl1', petId: 'p1', visitId: 'v1', examinationId: 'ex1' });
        expect(chargeLinkParams(row({ latestExaminationId: null }))).toEqual({ clientId: 'cl1', petId: 'p1', visitId: 'v1' });
    });

    it('açılışta türüne göre listeyi yükler; satır ayrıntısı tarih, hekim ve işlem sayısıdır', async () => {
        const { c } = await render('Uncharged', { kind: 'Uncharged', totalCount: 1, items: [row({ chargeableWorkCount: 2 })] });

        expect(getOpenItemVisits).toHaveBeenCalledWith('Uncharged', { page: 1, pageSize: 50 });
        expect(c.data()?.items.length).toBe(1);
        expect(c.detail(row({ chargeableWorkCount: 2 }))).toBe('08.10.2026 10:30 · Dr. Ayşe · 2 işlem');
        expect(c.heading()).toBe('Ücret kaydı olmayan gelişler');
    });

    it('açık geliş satırı durumunu gösterir; her açılış yeniden yükler', async () => {
        const { c } = await render('Incomplete', { kind: 'Incomplete', totalCount: 1, items: [row()] });

        expect(c.detail(row({ careStatus: 'Waiting', responsibleVeterinarianName: null }))).toBe('08.10.2026 10:30 · Sırada');
        c.onShow();
        expect(getOpenItemVisits).toHaveBeenCalledTimes(2);
    });

    it('çipe tıklanınca panel açılır; satır eylemi yetkiye ve duruma göre: Tamamla (devam ediyor), Düzelt (bekliyor)', async () => {
        const { fixture } = await render('Incomplete', { kind: 'Incomplete', totalCount: 3, items: [row({ visitId: 'a' }), row({ visitId: 'b', careStatus: 'Waiting' })] }, { canCompleteVisit: true, canCorrectVisit: false });
        const completed: string[] = [];

        fixture.componentInstance.complete.subscribe((r) => completed.push(r.visitId));
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="open-items-chip-Incomplete"]')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const panel = document.body.querySelector('[data-testid="open-items-panel-Incomplete"]')!;

        expect(panel.querySelectorAll('[data-testid="open-items-row"]').length).toBe(2);
        expect(panel.querySelectorAll('[data-testid="open-items-complete"]').length).toBe(1);
        expect(panel.querySelector('[data-testid="open-items-correct"]')).toBeNull(); // Visits.Correct yok
        expect(panel.textContent).toContain('3 gelişten 2 tanesi gösteriliyor.');
        panel.querySelector<HTMLButtonElement>('[data-testid="open-items-complete"]')!.click();
        expect(completed).toEqual(['a']);
    });

    it('ücret yok satırı ücret ekleme sayfasına bağlanır; yetki yoksa eylem yok', async () => {
        const { fixture } = await render('Uncharged', { kind: 'Uncharged', totalCount: 1, items: [row()] }, { canAddCharge: true });

        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="open-items-chip-Uncharged"]')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const link = document.body.querySelector('[data-testid="open-items-panel-Uncharged"] a[data-testid="open-items-add-charge"]');

        expect(link?.getAttribute('href')).toBe('/panel/charges/new?clientId=cl1&petId=p1&visitId=v1&examinationId=ex1');
    });

    it('ücret yok listesinde tamamlanmış gelişe "Ücretsiz" düğmesi; açık gelişte yok', async () => {
        const { fixture } = await render(
            'Uncharged',
            { kind: 'Uncharged', totalCount: 2, items: [row({ visitId: 'done', careStatus: 'Completed' }), row({ visitId: 'open', careStatus: 'InProgress' })] },
            { canCompleteVisit: true }
        );
        const marked: string[] = [];

        fixture.componentInstance.markNoCharge.subscribe((r) => marked.push(r.visitId));
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="open-items-chip-Uncharged"]')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const buttons = document.body.querySelectorAll<HTMLButtonElement>('[data-testid="open-items-panel-Uncharged"] [data-testid="open-items-mark-no-charge"]');

        expect(buttons.length).toBe(1);
        buttons[0].click();
        expect(marked).toEqual(['done']);
    });

    it('dönem tarihleri: son 30 gün tarih göndermez (sayaçla aynı), tüm tarihler yalnız bitiş gönderir', () => {
        expect(unchargedPeriodQuery('last30', '2026-11-30')).toEqual({});
        expect(unchargedPeriodQuery('last90', '2026-11-30')).toEqual({ fromDate: '2026-09-02', toDate: '2026-11-30' });
        expect(unchargedPeriodQuery('last365', '2026-11-30')).toEqual({ fromDate: '2025-12-01', toDate: '2026-11-30' });
        expect(unchargedPeriodQuery('all', '2026-11-30')).toEqual({ toDate: '2026-11-30' });
    });

    it('ücret yok listesinde dönem değişince ilk sayfa yeniden yüklenir; "Daha fazla göster" sonraki sayfayı ekler', async () => {
        const { c } = await render('Uncharged', { kind: 'Uncharged', totalCount: 3, items: [row({ visitId: 'a' }), row({ visitId: 'b' })], pageSize: 2 });

        c.setPeriod('all');
        const [, options] = getOpenItemVisits.mock.calls.at(-1)!;

        expect(options).toEqual(expect.objectContaining({ page: 1, pageSize: 50, toDate: expect.any(String) }));
        expect(options.fromDate).toBeUndefined();

        getOpenItemVisits.mockReturnValue(of({ kind: 'Uncharged', totalCount: 3, items: [row({ visitId: 'c' })], page: 2, pageSize: 2 }));
        c.loadMore();

        expect(getOpenItemVisits.mock.calls.at(-1)![1]).toEqual(expect.objectContaining({ page: 2 }));
        expect(c.data()?.items.map((r) => r.visitId)).toEqual(['a', 'b', 'c']);
        c.loadMore();
        expect(getOpenItemVisits).toHaveBeenCalledTimes(3); // hepsi yüklendi, yeni istek yok
    });

    it('açık geliş listesi tarih göndermez', async () => {
        await render('Incomplete', { kind: 'Incomplete', totalCount: 0, items: [] });

        expect(getOpenItemVisits).toHaveBeenCalledWith('Incomplete', { page: 1, pageSize: 50 });
    });

    it('yükleme hatası mesaj olarak gösterilir', async () => {
        const { c } = await render('Incomplete', { kind: 'Incomplete', totalCount: 0, items: [] });

        getOpenItemVisits.mockReturnValue(throwError(() => new Error('Sunucuya ulaşılamadı.')));
        c.onShow();

        expect(c.error()).toBe('Sunucuya ulaşılamadı.');
        expect(c.data()).toBeNull();
        expect(c.loading()).toBe(false);
    });
});
