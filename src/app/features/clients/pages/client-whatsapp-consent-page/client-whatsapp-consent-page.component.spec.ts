import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { CLIENT_WHATSAPP_CONSENT_DECLARATION, type ClientWhatsAppConsentListItemDto } from '@/app/entities/client/models/client-whatsapp-consent.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { ClientWhatsAppConsentPageComponent } from './client-whatsapp-consent-page.component';

/** ADR-057 K7: WhatsApp izni toplu işaretleme — seçilebilirlik, beyan zorunluluğu, sonuç ve filtre. Örnekler kurgusaldır. */
describe('ClientWhatsAppConsentPageComponent', () => {
    let fixture: ComponentFixture<ClientWhatsAppConsentPageComponent>;
    let clients: MockedObject<ClientsService>;

    const row = (id: string, overrides: Partial<ClientWhatsAppConsentListItemDto> = {}): ClientWhatsAppConsentListItemDto => ({
        id,
        fullName: `Deneme ${id}`,
        phone: '905320000000',
        hasMobilePhone: true,
        preferredContactChannel: 'None',
        remindersOptedOut: false,
        whatsAppRemindersAllowed: false,
        whatsAppConsentChangedAtUtc: null,
        whatsAppConsentSource: null,
        ...overrides
    });

    const rows = [
        row('a', { preferredContactChannel: 'WhatsApp' }),
        row('b', { hasMobilePhone: false, phone: null }),
        row('c', { remindersOptedOut: true }),
        row('d', { whatsAppRemindersAllowed: true, whatsAppConsentChangedAtUtc: '2026-12-01T09:00:00Z', whatsAppConsentSource: 'Portal' })
    ];

    const el = (testId: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;

    async function create(canUpdate = true): Promise<void> {
        clients = {
            getWhatsAppConsentList: vi.fn().mockReturnValue(of({ items: rows, page: 1, pageSize: 50, totalItems: rows.length, totalPages: 1 })),
            grantWhatsAppConsent: vi.fn().mockReturnValue(of({ requested: 2, changed: 2, skipped: 0 }))
        } as unknown as MockedObject<ClientsService>;
        await TestBed.configureTestingModule({
            imports: [ClientWhatsAppConsentPageComponent],
            providers: [
                provideRouter([]),
                MessageService,
                { provide: ClientsService, useValue: clients },
                { provide: AuthService, useValue: { hasOperationClaim: () => canUpdate } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(ClientWhatsAppConsentPageComponent);
        fixture.detectChanges();
    }

    it('ilk açılışta izni olmayanları ister; tercihi WhatsApp olan işaretli gösterilir, otomatik seçilmez', async () => {
        await create();

        expect(clients.getWhatsAppConsentList).toHaveBeenCalledWith(expect.objectContaining({ page: 1, allowed: false, preferredWhatsAppOnly: false }));
        expect(el('wa-consent-row-a')!.textContent).toContain('Tercihi WhatsApp');
        expect(fixture.componentInstance.selectedCount()).toBe(0);
        expect(el('wa-consent-row-b')!.textContent).toContain('Geçerli cep telefonu yok');
        expect(el('wa-consent-row-d')!.textContent).toContain('hasta sahibi, portal');
    });

    it('"Hatırlatma istemiyor" ve zaten izinli müşteri seçilemez; sayfa seçimi yalnız seçilebilenleri alır', async () => {
        await create();
        const page = fixture.componentInstance;

        expect(page.isSelectable(rows[2])).toBe(false);
        expect(page.isSelectable(rows[3])).toBe(false);

        page.togglePage(true);
        expect([...page.selected()]).toEqual(['a', 'b']);
        expect(page.pageFullySelected()).toBe(true);
    });

    it('beyan onaylanmadan işaretlenmez; onayla seçilen kimlikler gönderilir ve liste yenilenir', async () => {
        await create();
        const page = fixture.componentInstance;

        page.togglePage(true);
        fixture.detectChanges();
        el('wa-consent-mark')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(document.body.textContent).toContain(CLIENT_WHATSAPP_CONSENT_DECLARATION);
        const confirm = document.querySelector('[data-testid="wa-consent-confirm"]') as HTMLButtonElement;

        expect(confirm.disabled).toBe(true);

        page.declarationAccepted.set(true);
        fixture.detectChanges();
        expect(confirm.disabled).toBe(false);
        page.submit();

        expect(clients.grantWhatsAppConsent).toHaveBeenCalledWith(['a', 'b']);
        expect(page.selectedCount()).toBe(0);
        expect(clients.getWhatsAppConsentList).toHaveBeenCalledTimes(2);
    });

    it('sunucu reddederse Türkçe neden pencerede kalır', async () => {
        await create();
        const page = fixture.componentInstance;

        clients.grantWhatsAppConsent.mockReturnValue(
            throwError(() => new HttpErrorResponse({ status: 400, error: { detail: 'İşaretlemek için müşterilerden izin alındığını beyan etmelisiniz.' } }))
        );

        page.togglePage(true);
        page.openConfirm();
        page.declarationAccepted.set(true);
        page.submit();

        expect(page.submitError()).toContain('beyan etmelisiniz');
        expect(page.selectedCount()).toBe(2);
    });

    it('filtre değişince ilk sayfadan yeniden ister', async () => {
        await create();
        const page = fixture.componentInstance;

        page.setFilter('all');
        expect(clients.getWhatsAppConsentList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, allowed: null }));
        page.setPreferredOnly(true);
        expect(clients.getWhatsAppConsentList).toHaveBeenLastCalledWith(expect.objectContaining({ preferredWhatsAppOnly: true }));
    });

    it('güncelleme yetkisi yoksa yalnız liste görünür, işaretleme yok', async () => {
        await create(false);

        expect(el('wa-consent-actions')).toBeNull();
        expect(el('wa-consent-list')).not.toBeNull();
    });
});
