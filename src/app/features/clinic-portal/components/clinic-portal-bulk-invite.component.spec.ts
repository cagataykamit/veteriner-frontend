import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { BulkPortalInvitePreviewVm } from '@/app/entities/owner-portal/models/owner-portal.model';
import { ClinicPortalInvitesService } from '@/app/entities/owner-portal/services/owner-portal.service';
import { ClinicPortalBulkInviteComponent } from './clinic-portal-bulk-invite.component';

const preview = (over: Partial<BulkPortalInvitePreviewVm> = {}): BulkPortalInvitePreviewVm => ({
    clinicId: 'k1',
    eligibleCount: 3,
    skipped: { emailMissing: 4, kvkkDeclined: 1, previouslyInvited: 0 },
    maxPerRequest: 200,
    ...over
});

describe('ClinicPortalBulkInviteComponent (2026-12-03)', () => {
    let fixture: ComponentFixture<ClinicPortalBulkInviteComponent>;
    let cmp: ClinicPortalBulkInviteComponent;
    let service: { bulkPreview: ReturnType<typeof vi.fn>; sendBulk: ReturnType<typeof vi.fn> };

    const el = () => fixture.nativeElement as HTMLElement;

    const render = async (canWrite = true) => {
        TestBed.configureTestingModule({
            imports: [ClinicPortalBulkInviteComponent],
            providers: [{ provide: ClinicPortalInvitesService, useValue: service }]
        });
        fixture = TestBed.createComponent(ClinicPortalBulkInviteComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('clinicId', 'k1');
        fixture.componentRef.setInput('canWrite', canWrite);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(() => {
        service = { bulkPreview: vi.fn(() => of(preview())), sendBulk: vi.fn() };
    });

    afterEach(() => fixture?.destroy());

    it('düğme uygun müşteri sayısını söyler', async () => {
        await render();

        expect(service.bulkPreview).toHaveBeenCalledWith('k1');
        expect(el().querySelector('[data-testid="portal-bulk-invite-open"]')?.textContent).toContain('E-postası olan 3 müşteriye portal daveti gönder');
    });

    it('onay özeti yalnız atlanan grupları sayar', async () => {
        service.bulkPreview.mockReturnValue(of(preview({ skipped: { emailMissing: 4, kvkkDeclined: 1, previouslyInvited: 17 } })));
        await render();

        const rows = cmp.skippedRows(cmp.preview()!).map((r) => `${r.label}: ${r.count}`);

        expect(rows).toEqual(['Daha önce davet edilmiş: 17', 'KVKK açık rızasını reddetmiş: 1', 'E-postası yok: 4']);
        expect(cmp.sendCount(cmp.preview()!)).toBe(3);
    });

    it('üst sınırı aşan sayıda bu seferde gidecek sayı sınırla kalır', async () => {
        service.bulkPreview.mockReturnValue(of(preview({ eligibleCount: 260 })));
        await render();

        expect(cmp.sendCount(cmp.preview()!)).toBe(200);
    });

    it('uygun müşteri yoksa düğme yerine açıklama çıkar', async () => {
        service.bulkPreview.mockReturnValue(of(preview({ eligibleCount: 0 })));
        await render();

        expect(el().querySelector('[data-testid="portal-bulk-invite-open"]')).toBeNull();
        expect(el().querySelector('[data-testid="portal-bulk-invite-none"]')).not.toBeNull();
    });

    it('gönderince sonucu söyler, sayıyı yeniler ve sayfaya haber verir', async () => {
        service.sendBulk.mockReturnValue(of({ clinicId: 'k1', sentCount: 200, remainingCount: 60, skipped: preview().skipped }));
        await render();
        const sent = vi.fn();

        cmp.sent.subscribe(sent);
        cmp.dialogOpen.set(true);
        cmp.send();

        expect(service.sendBulk).toHaveBeenCalledWith('k1');
        expect(cmp.message()?.text).toBe('200 müşteriye portal daveti gönderildi. Kalan 60 müşteri için düğmeye yeniden basın.');
        expect(cmp.dialogOpen()).toBe(false);
        expect(sent).toHaveBeenCalled();
        expect(service.bulkPreview).toHaveBeenCalledTimes(2);
    });

    it('gönderim hatasını gösterir', async () => {
        service.sendBulk.mockReturnValue(throwError(() => new Error('Çok fazla istek.')));
        await render();
        cmp.send();

        expect(cmp.message()).toEqual({ severity: 'error', text: 'Çok fazla istek.' });
    });

    it('salt okunur kiracıda gönderilmez', async () => {
        await render(false);
        cmp.send();

        expect(service.sendBulk).not.toHaveBeenCalled();
        expect((el().querySelector('[data-testid="portal-bulk-invite-open"]') as HTMLButtonElement).disabled).toBe(true);
    });
});
