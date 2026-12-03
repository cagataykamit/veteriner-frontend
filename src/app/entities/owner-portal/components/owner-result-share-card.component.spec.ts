import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { OwnerResultShareVm } from '@/app/entities/owner-portal/models/owner-portal.model';
import { OwnerResultShareService } from '@/app/entities/owner-portal/services/owner-portal.service';
import { OwnerResultShareCardComponent } from './owner-result-share-card.component';

const state = (over: Partial<OwnerResultShareVm> = {}): OwnerResultShareVm => ({
    isShared: false,
    ownerNote: null,
    sharedAtUtc: null,
    canShare: true,
    shareBlockedCode: null,
    ownerPortalLinked: true,
    ...over
});

const SHARED = state({ isShared: true, ownerNote: 'Kontrole gelin.', sharedAtUtc: '2026-12-03T09:00:00Z' });

describe('OwnerResultShareCardComponent (PORTAL-012)', () => {
    let fixture: ComponentFixture<OwnerResultShareCardComponent>;
    let service: { get: ReturnType<typeof vi.fn>; share: ReturnType<typeof vi.fn>; unshare: ReturnType<typeof vi.fn> };
    let blocked: boolean;
    let el: HTMLElement;

    async function create(initial: OwnerResultShareVm, opts: { canUpdate?: boolean; status?: string; kind?: 'lab' | 'imaging' } = {}): Promise<void> {
        service.get.mockReturnValue(of(initial));
        await TestBed.configureTestingModule({
            imports: [OwnerResultShareCardComponent],
            providers: [
                { provide: OwnerResultShareService, useValue: service },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => blocked } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(OwnerResultShareCardComponent);
        fixture.componentRef.setInput('kind', opts.kind ?? 'lab');
        fixture.componentRef.setInput('resultId', 'l1');
        fixture.componentRef.setInput('status', opts.status ?? 'Resulted');
        fixture.componentRef.setInput('canUpdate', opts.canUpdate ?? true);
        el = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    const text = (id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() ?? null;

    beforeEach(() => {
        blocked = false;
        service = { get: vi.fn(), share: vi.fn().mockReturnValue(of(SHARED)), unshare: vi.fn().mockReturnValue(of(state())) };
    });

    it('varsayılan kapalı; kapsam metni yorum ve iç notun paylaşılmadığını söyler', async () => {
        await create(state());

        expect(service.get).toHaveBeenCalledWith('lab', 'l1');
        expect(fixture.componentInstance.toggle()).toBe(false);
        expect(fixture.componentInstance.toggleDisabled()).toBe(false);
        expect(el.textContent).toContain('Paylaşılmadı');
        expect(el.textContent).toContain('Hekim yorumu ve iç notlar paylaşılmaz');
        expect(el.querySelector('[data-testid="owner-share-note"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="owner-share-save-note"]')).toBeNull();
    });

    it('anahtar açılınca not ile paylaşır, onay penceresi olmadan sonucu yerinde yazar', async () => {
        await create(state());
        fixture.componentInstance.note.set('  Kontrole gelin.  ');

        fixture.componentInstance.onToggle(true);
        fixture.detectChanges();

        expect(service.share).toHaveBeenCalledWith('lab', 'l1', '  Kontrole gelin.  ');
        expect(fixture.componentInstance.toggle()).toBe(true);
        expect(el.textContent).toContain('Portalda görünüyor');
        expect(text('owner-share-notice')).toContain('Paylaşıldı');
        expect(text('owner-share-date')).toContain('Paylaşıldı:');
    });

    it('paylaşılmışken not değişince "Notu kaydet" açılır ve aynı uçla kaydeder', async () => {
        await create(SHARED);
        const save = () => el.querySelector('[data-testid="owner-share-save-note"]');

        expect(fixture.componentInstance.noteDirty()).toBe(false);
        fixture.componentInstance.note.set('Kontrole gelin. Aç gelin.');
        fixture.detectChanges();
        expect(fixture.componentInstance.noteDirty()).toBe(true);
        expect(save()).not.toBeNull();

        fixture.componentInstance.saveNote();

        expect(service.share).toHaveBeenCalledWith('lab', 'l1', 'Kontrole gelin. Aç gelin.');
    });

    it('anahtar kapatılınca paylaşımı kaldırır', async () => {
        await create(SHARED);

        fixture.componentInstance.onToggle(false);
        fixture.detectChanges();

        expect(service.unshare).toHaveBeenCalledWith('lab', 'l1');
        expect(fixture.componentInstance.toggle()).toBe(false);
        expect(text('owner-share-notice')).toContain('portalda artık görünmüyor');
    });

    it('sonuçlanmamış kayıtta anahtar kilitli ve neden yazılı', async () => {
        await create(state({ canShare: false, shareBlockedCode: 'OwnerResultShares.NotFinal' }), { status: 'Requested' });

        expect(fixture.componentInstance.toggleDisabled()).toBe(true);
        expect(text('owner-share-blocked')).toBe('Sonuç girilince paylaşılabilir.');
        expect(el.querySelector('[data-testid="owner-share-note"]')).toBeNull();
    });

    it('paket portalı içermiyorsa anahtar kilitli', async () => {
        await create(state({ canShare: false, shareBlockedCode: 'Subscriptions.FeatureNotInPlan' }), { kind: 'imaging', status: 'Active' });

        expect(fixture.componentInstance.toggleDisabled()).toBe(true);
        expect(text('owner-share-blocked')).toBe('Hasta sahibi portalı paketinizde yok.');
        expect(el.textContent).toContain('Açıklama ve klinik not paylaşılmaz');
    });

    it('paylaşıldıktan sonra iptal edilen kayıtta yalnız kaldırma açık', async () => {
        await create(state({ ...SHARED, canShare: false, shareBlockedCode: 'OwnerResultShares.NotFinal' }), { status: 'Cancelled' });

        expect(fixture.componentInstance.toggleDisabled()).toBe(false);
        expect(text('owner-share-blocked')).toContain('Paylaşımı kaldırabilirsiniz');
        expect(el.querySelector('[data-testid="owner-share-note"]')).toBeNull();
        expect(text('owner-share-note-text')).toBe('Kontrole gelin.');
    });

    it('salt okunur kiracıda açılamaz ama paylaşılmış kayıt kaldırılabilir', async () => {
        blocked = true;
        await create(state());
        expect(fixture.componentInstance.toggleDisabled()).toBe(true);
        expect(text('owner-share-blocked')).toContain('salt okunur');

        TestBed.resetTestingModule();
        await create(SHARED);
        expect(fixture.componentInstance.toggleDisabled()).toBe(false);
    });

    it('güncelleme izni yoksa anahtar kilitli', async () => {
        await create(state(), { canUpdate: false });

        expect(fixture.componentInstance.toggleDisabled()).toBe(true);
        expect(el.querySelector('[data-testid="owner-share-note"]')).toBeNull();
    });

    it('portal bağı yoksa bildirim gitmeyeceği yazılır', async () => {
        await create(state({ ownerPortalLinked: false }));

        expect(text('owner-share-unlinked')).toContain('Bildirim gitmez');
    });

    it('hata olursa anahtar sunucudaki değere döner ve hata yerinde yazılır', async () => {
        await create(state());
        service.share.mockReturnValue(throwError(() => new Error('Hasta sahibi portalı paketinizde yok.')));

        fixture.componentInstance.onToggle(true);
        fixture.detectChanges();

        expect(fixture.componentInstance.toggle()).toBe(false);
        expect(text('owner-share-notice')).toBe('Hasta sahibi portalı paketinizde yok.');
        expect(el.querySelector('[data-testid="owner-share-notice"]')?.getAttribute('role')).toBe('alert');
    });

    it('sonucun durumu değişince paylaşım durumu yeniden okunur', async () => {
        await create(state(), { status: 'Requested' });
        service.get.mockClear();

        fixture.componentRef.setInput('status', 'Resulted');
        fixture.detectChanges();

        expect(service.get).toHaveBeenCalledWith('lab', 'l1');
    });
});
