import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ClinicPortalInvitesService } from '@/app/entities/owner-portal/services/owner-portal.service';
import { ClientNewPageComponent } from './client-new-page.component';

describe('ClientNewPageComponent kaydedilmemiş değişiklik (O2)', () => {
    let fixture: ComponentFixture<ClientNewPageComponent>;
    let cmp: ClientNewPageComponent;
    let clients: { createClient: ReturnType<typeof vi.fn>; sendPortalInvite: ReturnType<typeof vi.fn> };
    let portalInvites: { availability: ReturnType<typeof vi.fn> };
    let router: Router;

    const el = () => fixture.nativeElement as HTMLElement;

    const type = (id: string, value: string) => {
        const input = el().querySelector(`#${id}`) as HTMLInputElement;

        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    };

    const render = (opts: { canInvite?: boolean; claims?: string[] } = {}) => {
        const claims = new Set(opts.claims ?? ['OwnerPortal.Manage']);

        clients = { createClient: vi.fn(), sendPortalInvite: vi.fn() };
        portalInvites = { availability: vi.fn(() => of({ clinicId: 'k1', canInvite: opts.canInvite ?? false, blockedCode: null })) };
        TestBed.configureTestingModule({
            imports: [ClientNewPageComponent],
            providers: [
                provideRouter([]),
                { provide: ClientsService, useValue: clients },
                { provide: AuthService, useValue: { getClinicId: () => 'k1', hasOperationClaim: (c: string) => claims.has(c) } },
                { provide: ClinicPortalInvitesService, useValue: portalInvites }
            ]
        });
        router = TestBed.inject(Router);
        vi.spyOn(router, 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(ClientNewPageComponent);
        cmp = fixture.componentInstance;
        fixture.detectChanges();
    };

    afterEach(() => fixture?.destroy());

    it('boş açılan form temizdir', () => {
        render();

        expect(cmp.hasUnsavedChanges()).toBe(false);
    });

    it('alana yazılınca kaydedilmemiş değişiklik var sayılır', () => {
        render();
        type('fullName', 'Ayşe Yılmaz');

        expect(cmp.hasUnsavedChanges()).toBe(true);
    });

    it('fatura bölümündeki değişiklik de sayılır', () => {
        render();
        cmp.invoicingForm.markAsDirty();

        expect(cmp.hasUnsavedChanges()).toBe(true);
    });

    it('kayıt başarılıysa yönlenmeden önce temiz sayılır', () => {
        render();
        clients.createClient.mockReturnValue(of({ id: 'c9' }));
        let dirtyAtNavigate: boolean | undefined;

        vi.mocked(router.navigate).mockImplementation(() => {
            dirtyAtNavigate = cmp.hasUnsavedChanges();

            return Promise.resolve(true);
        });
        type('fullName', 'Ayşe Yılmaz');
        type('phone', '0532 111 22 33');
        cmp.onSubmit();

        expect(router.navigate).toHaveBeenCalledWith(['/panel/clients', 'c9'], { queryParams: { saved: '1' } });
        expect(dirtyAtNavigate).toBe(false);
    });

    it('kayıt hatasında değişiklik korunur', () => {
        render();
        clients.createClient.mockReturnValue(throwError(() => new Error('Sunucu hatası')));
        type('fullName', 'Ayşe Yılmaz');
        type('phone', '0532 111 22 33');
        cmp.onSubmit();

        expect(router.navigate).not.toHaveBeenCalled();
        expect(cmp.hasUnsavedChanges()).toBe(true);
    });

    describe('portal daveti kutusu (2026-12-03)', () => {
        const box = () => el().querySelector('[data-testid="client-new-portal-invite"]');

        const fillRequired = () => {
            type('fullName', 'Deneme Sahibi');
            type('phone', '0532 000 00 00');
        };

        it('portal açıksa e-posta yazılınca işaretli kutu çıkar', () => {
            render({ canInvite: true });

            expect(box()).toBeNull();
            type('email', 'sahip@ornek.test');

            expect(box()).not.toBeNull();
            expect(cmp.portalInvite.value).toBe(true);
        });

        it('portal kapalıysa ya da plan içermiyorsa kutu çıkmaz', () => {
            render({ canInvite: false });
            type('email', 'sahip@ornek.test');

            expect(box()).toBeNull();
        });

        it('yalnız davet yetkisiyle (Sekreter, Veteriner; 2026-12-03) kutu çıkar', () => {
            render({ canInvite: true, claims: ['OwnerPortal.Invite'] });
            type('email', 'sahip@ornek.test');
            expect(box()).not.toBeNull();
        });

        it('portal davet yetkisi yoksa kutu çıkmaz, sunucuya sorulmaz', () => {
            render({ canInvite: true, claims: [] });
            type('email', 'sahip@ornek.test');
            expect(box()).toBeNull();
            expect(portalInvites.availability).not.toHaveBeenCalled();
        });

        it('kutu işaretliyse kayıttan sonra davet gönderir', () => {
            render({ canInvite: true });
            clients.createClient.mockReturnValue(of({ id: 'c9' }));
            clients.sendPortalInvite.mockReturnValue(of({ id: 'i1' }));
            fillRequired();
            type('email', 'sahip@ornek.test');
            cmp.onSubmit();

            expect(clients.sendPortalInvite).toHaveBeenCalledWith('c9');
            expect(router.navigate).toHaveBeenCalledWith(['/panel/clients', 'c9'], { queryParams: { saved: '1', portalInvite: 'sent' } });
        });

        it('davet başarısızsa müşteri kaydı kalır, sonuç karta taşınır', () => {
            render({ canInvite: true });
            clients.createClient.mockReturnValue(of({ id: 'c9' }));
            clients.sendPortalInvite.mockReturnValue(throwError(() => new Error('davet hatası')));
            fillRequired();
            type('email', 'sahip@ornek.test');
            cmp.onSubmit();

            expect(router.navigate).toHaveBeenCalledWith(['/panel/clients', 'c9'], { queryParams: { saved: '1', portalInvite: 'failed' } });
        });

        it('kutu kaldırılırsa davet gönderilmez', () => {
            render({ canInvite: true });
            clients.createClient.mockReturnValue(of({ id: 'c9' }));
            fillRequired();
            type('email', 'sahip@ornek.test');
            cmp.portalInvite.setValue(false);
            cmp.onSubmit();

            expect(clients.sendPortalInvite).not.toHaveBeenCalled();
            expect(router.navigate).toHaveBeenCalledWith(['/panel/clients', 'c9'], { queryParams: { saved: '1' } });
        });
    });
});
