import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { AccountantPackagePageComponent } from './accountant-package-page.component';

describe('AccountantPackagePageComponent', () => {
    const create = (exportAccountantPackage = vi.fn()) => {
        TestBed.configureTestingModule({
            imports: [AccountantPackagePageComponent],
            providers: [
                provideRouter([]),
                { provide: ExpensesService, useValue: { exportAccountantPackage } },
                { provide: AuthService, useValue: { getClinicId: () => 'c1', hasOperationClaim: () => true } }
            ]
        });
        const fixture = TestBed.createComponent(AccountantPackagePageComponent);

        fixture.detectChanges();

        return { fixture, cmp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, exportAccountantPackage };
    };

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-07T10:00:00Z'));
    });

    afterEach(() => vi.useRealTimers());

    it('varsayılan dönem geçen ay; dosyadaki beş sayfa anlatılır', () => {
        const { cmp, el } = create();

        expect(cmp.from()).toBe('2026-11-01');
        expect(cmp.to()).toBe('2026-11-30');
        expect(Array.from(el.querySelectorAll('[data-testid="accountant-package-sheets"] li .font-medium')).map((n) => n.textContent?.trim())).toEqual([
            'Özet',
            'e-Belgeler',
            'Tahsilatlar',
            'Giderler',
            'Kasa ve Banka'
        ]);
        expect(el.textContent).toContain('resmî defter');
    });

    it('seçilen dönemi aktif klinikle indirir ve sunucunun dosya adını kullanır', () => {
        const exportAccountantPackage = vi
            .fn()
            .mockReturnValue(
                of(new HttpResponse({ body: new Blob(['x']), headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename=muhasebeci-dokumu-20261201-20261207.xlsx' }) }))
            );
        const { cmp, el, fixture } = create(exportAccountantPackage);
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
        const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        cmp.setRange({ from: '2026-12-01', to: '2026-12-07' });
        cmp.download();
        fixture.detectChanges();

        expect(exportAccountantPackage).toHaveBeenCalledWith('2026-12-01', '2026-12-07', 'c1');
        expect(anchorClick).toHaveBeenCalledTimes(1);
        expect(el.querySelector('[data-testid="accountant-package-done"]')?.textContent).toContain('dökümü indirildi');
    });

    it('sunucu hatasını ekranda gösterir', () => {
        const exportAccountantPackage = vi
            .fn()
            .mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { title: 'Hata', detail: 'Dışa aktarma en fazla 50000 satır destekler; filtreyi daraltın.' } })));
        const { cmp, el, fixture } = create(exportAccountantPackage);

        cmp.download();
        fixture.detectChanges();

        expect(cmp.downloading()).toBe(false);
        expect(el.querySelector('[role="alert"]')?.textContent).toBeTruthy();
    });
});
