import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { PORTAL_CLINIC_CLOSED_MESSAGE, PORTAL_SERVICE_UNAVAILABLE_MESSAGE } from '@portal/app/core/errors/portal-errors';
import { createSessionStub, LINK_MERKEZ, LINK_SAHIL } from '@portal/app/testing/portal-fixtures';
import type { PortalLink } from '@portal/app/core/auth/portal-auth.models';
import { PORTAL_BACK_LINK } from '@portal/app/core/navigation/portal-back-link';
import { of } from 'rxjs';
import { PortalMessagesApi, PortalMessagingStatus } from '@portal/app/features/messages/portal-messages.api';
import { messagingStatus } from '@portal/app/features/messages/portal-messages.fixtures';
import { PortalShell } from './portal-shell.component';

@Component({ selector: 'portal-test-page', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, template: '<p data-testid="page">sayfa</p>' })
class TestPage {}

describe('PortalShell (klinik portalı kapalı)', () => {
    let messaging: PortalMessagingStatus;
    const statusOf = vi.fn(() => of(messaging));

    beforeEach(() => {
        messaging = messagingStatus({ canWrite: false, hasConversations: false });
        statusOf.mockClear();
    });

    async function open(links: readonly PortalLink[], path: string): Promise<HTMLElement> {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    {
                        path: '',
                        component: PortalShell,
                        children: [
                            { path: '', component: TestPage },
                            { path: 'pets', component: TestPage },
                            { path: 'account', component: TestPage },
                            { path: 'account/delete', component: TestPage, data: { [PORTAL_BACK_LINK]: '/account' } },
                            { path: 'account/data-requests', component: TestPage }
                        ]
                    }
                ]),
                { provide: PortalSessionService, useValue: createSessionStub(links) },
                { provide: PortalMessagesApi, useValue: { status: statusOf } }
            ]
        });
        const harness = await RouterTestingHarness.create();

        await harness.navigateByUrl(path);
        harness.detectChanges();

        return harness.fixture.nativeElement as HTMLElement;
    }

    const closed: PortalLink = { ...LINK_MERKEZ, isClinicPortalEnabled: false };

    it('alt sayfada başlığın solunda "Geri" üst sayfaya döner; ana sekmede yok (PO-04)', async () => {
        const sub = await open([LINK_MERKEZ], '/account/delete');

        expect(sub.querySelector('[data-testid=header-back]')?.getAttribute('href')).toBe('/account');

        TestBed.resetTestingModule();
        const tab = await open([LINK_MERKEZ], '/pets');

        expect(tab.querySelector('[data-testid=header-back]')).toBeNull();
    });

    it('Mesajlar simgesi klinik mesajlaşmayı açtıysa ya da eski yazışma varsa görünür; yeni yanıt sayısı etikettedir (ADR-060)', async () => {
        const icon = (el: HTMLElement) => el.querySelector('[data-testid=header-messages]');

        expect(icon(await open([LINK_MERKEZ], '/pets'))).toBeNull();

        TestBed.resetTestingModule();
        messaging = messagingStatus({ canWrite: false, hasConversations: true });
        expect(icon(await open([LINK_MERKEZ], '/pets'))?.getAttribute('aria-label')).toBe('Mesajlar');

        TestBed.resetTestingModule();
        messaging = messagingStatus({ unreadConversationCount: 2 });
        expect(icon(await open([LINK_MERKEZ, LINK_SAHIL], '/pets'))?.getAttribute('aria-label')).toBe('Mesajlar, 2 yeni yanıt');
    });

    it('portalı kapalı klinikte mesaj durumu sorulmaz', async () => {
        await open([closed], '/account');
        expect(statusOf).not.toHaveBeenCalled();
    });

    it('açık klinikte sayfa içeriği görünür', async () => {
        const el = await open([LINK_MERKEZ], '/pets');

        expect(el.querySelector('[data-testid=page]')).not.toBeNull();
        expect(el.querySelector('[data-testid=clinic-portal-closed]')).toBeNull();
    });

    it('kapalı klinikte bağ kapsamlı sayfanın yerine durum notu çıkar', async () => {
        const el = await open([closed, LINK_SAHIL], '/pets');

        expect(el.querySelector('[data-testid=page]')).toBeNull();
        expect(el.querySelector('[data-testid=clinic-portal-closed]')?.textContent).toContain(PORTAL_CLINIC_CLOSED_MESSAGE);
        expect(el.textContent).toContain('Başka klinik seç');
    });

    it('kapalı klinikte hesap sayfaları açık kalır', async () => {
        const el = await open([closed], '/account');

        expect(el.querySelector('[data-testid=page]')).not.toBeNull();
        expect(el.querySelector('[data-testid=clinic-portal-closed]')).toBeNull();
    });

    describe('paketinde portal hizmeti olmayan klinik (§12.1)', () => {
        const unavailable: PortalLink = { ...LINK_MERKEZ, isPortalServiceAvailable: false };

        it('okuma sayfasının yerine sade not çıkar; paket adı yazılmaz', async () => {
            const el = await open([unavailable], '/pets');
            const notice = el.querySelector('[data-testid=portal-service-unavailable]')?.textContent ?? '';

            expect(el.querySelector('[data-testid=page]')).toBeNull();
            expect(notice).toContain(PORTAL_SERVICE_UNAVAILABLE_MESSAGE);
            expect(notice).not.toMatch(/Temel|Profesyonel|Kurumsal|paket/i);
        });

        it('veri talebi, hesap ve hesap silme sayfaları açık kalır', async () => {
            for (const path of ['/account', '/account/data-requests', '/account/delete']) {
                TestBed.resetTestingModule();
                const el = await open([unavailable], path);

                expect(el.querySelector('[data-testid=page]'), path).not.toBeNull();
                expect(el.querySelector('[data-testid=portal-service-unavailable]'), path).toBeNull();
            }
        });
    });
});