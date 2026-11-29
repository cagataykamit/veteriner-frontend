import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ClientOpenBalanceNoticeComponent } from './client-open-balance-notice.component';

describe('ClientOpenBalanceNoticeComponent (süreç denetimi 40)', () => {
    const render = (opts: { outstanding?: number; canRead?: boolean; fail?: boolean }) => {
        const getClientBalance = vi.fn(() =>
            opts.fail ? throwError(() => new Error('x')) : of({ clientId: 'c1', clientName: 'A', currency: 'TRY', chargedAmount: 0, allocatedAmount: 0, outstandingAmount: opts.outstanding ?? 0, creditBalance: 0, openCreditCount: 0, openCharges: [] })
        );

        TestBed.configureTestingModule({
            imports: [ClientOpenBalanceNoticeComponent],
            providers: [
                { provide: ClientsService, useValue: { getClientBalance } },
                { provide: AuthService, useValue: { hasOperationClaim: () => opts.canRead ?? true } }
            ]
        });
        const fixture = TestBed.createComponent(ClientOpenBalanceNoticeComponent);

        fixture.componentRef.setInput('clientId', 'c1');
        fixture.componentRef.setInput('hint', 'Taburcudan önce ödemeyi alabilirsiniz.');
        fixture.detectChanges();

        return { el: fixture.nativeElement as HTMLElement, getClientBalance };
    };

    it('açık borç varsa tutarı ve ipucunu gösterir', () => {
        const { el } = render({ outstanding: 360 });

        expect(el.textContent).toContain('Müşterinin');
        expect(el.textContent).toContain('360');
        expect(el.textContent).toContain('açık borcu var. Taburcudan önce ödemeyi alabilirsiniz.');
    });

    it('borç yoksa, yetki yoksa ya da yüklenemezse bir şey çizmez', () => {
        expect(render({ outstanding: 0 }).el.querySelector('[data-testid="client-open-balance-notice"]')).toBeNull();
        TestBed.resetTestingModule();

        const noClaim = render({ outstanding: 100, canRead: false });

        expect(noClaim.el.querySelector('[data-testid="client-open-balance-notice"]')).toBeNull();
        expect(noClaim.getClientBalance).not.toHaveBeenCalled();
        TestBed.resetTestingModule();

        expect(render({ fail: true }).el.querySelector('[data-testid="client-open-balance-notice"]')).toBeNull();
    });
});
