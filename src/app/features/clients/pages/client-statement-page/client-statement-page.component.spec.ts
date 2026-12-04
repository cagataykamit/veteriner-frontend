import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import type { ClientStatementDto } from '@/app/entities/client/models/client-statement-api.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { ClientStatementPageComponent } from './client-statement-page.component';

const statement = (over: Partial<ClientStatementDto> = {}): ClientStatementDto => ({
    clientId: 'c1',
    clientName: 'Deneme Müşteri',
    clinicId: null,
    currency: 'TRY',
    from: '2026-01-01',
    to: '2026-12-04',
    openingBalance: 150,
    debitTotal: 1250,
    creditTotal: 400,
    closingBalance: 1000,
    lines: [
        { referenceId: 'ch1', kind: 'Charge', occurredAtUtc: '2026-11-12T08:30:00Z', description: 'Muayene', petName: 'Pamuk', debit: 1250, credit: 0, balance: 1400, isImported: false },
        { referenceId: 'p1', kind: 'Payment', occurredAtUtc: '2026-11-13T08:30:00Z', description: 'Tahsilat (Nakit)', petName: null, debit: 0, credit: 400, balance: 1000, isImported: false }
    ],
    legacyEntries: { count: 0, debitTotal: 0, creditTotal: 0, firstOccurredOn: null, lastOccurredOn: null },
    ...over
});

describe('ClientStatementPageComponent', () => {
    let fixture: ComponentFixture<ClientStatementPageComponent>;
    let service: Record<string, Mock>;

    const el = () => fixture.nativeElement as HTMLElement;
    const text = (testId: string) => el().querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
    const button = (testId: string) => el().querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement;

    const create = () => {
        TestBed.configureTestingModule({
            imports: [ClientStatementPageComponent],
            providers: [provideRouter([]), MessageService, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'c1' }) } } }, { provide: ClientsService, useValue: service }]
        });
        fixture = TestBed.createComponent(ClientStatementPageComponent);
        fixture.detectChanges();
    };

    beforeEach(() => {
        service = {
            getStatement: vi.fn().mockReturnValue(of(statement())),
            getClientById: vi.fn().mockReturnValue(of({ id: 'c1', fullName: 'Deneme Müşteri', phone: '905550000000', email: 'deneme@example.com' })),
            exportStatementPdf: vi.fn().mockReturnValue(of({ blob: new Blob(['%PDF-']), fileName: 'hesap-ekstresi.pdf' })),
            sendStatementEmail: vi.fn().mockReturnValue(of({ sentAtUtc: '2026-12-04T10:00:00Z', maskedEmail: 'd***@example.com' })),
            getWhatsAppLink: vi.fn().mockReturnValue(of({ phoneE164: '+905550000000', url: 'https://wa.me/905550000000?text=x', text: 'x' }))
        };
    });

    it('bu yıl dönemiyle yükler; özet, açılış satırı ve yürüyen bakiye', () => {
        create();

        const [, period] = service['getStatement'].mock.calls[0] as [string, { from: string; to: string }];

        expect(service['getStatement'].mock.calls[0][0]).toBe('c1');
        expect(period.from).toMatch(/^\d{4}-01-01$/);
        expect(text('statement-period')).toBe('01.01.2026 – 04.12.2026');
        expect(text('statement-closing')).toBe(`${formatMoney(1000)} borç`);
        const rows = Array.from(el().querySelectorAll('[data-testid="statement-table"] tbody tr'));

        expect(rows.length).toBe(3);
        expect(rows[0].textContent).toContain('Açılış bakiyesi');
        expect(rows[1].textContent).toContain('Ücret');
        expect(rows[1].textContent).toContain('Pamuk');
        expect(rows[2].textContent).toContain(`${formatMoney(1000)} borç`);
        expect(el().querySelector('[data-testid="statement-legacy-note"]')).toBeNull();
    });

    it('tüm hareketler: başlangıç boş gider; eski program notu gösterilir', () => {
        service['getStatement'].mockReturnValue(of(statement({ from: null, legacyEntries: { count: 2, debitTotal: 500, creditTotal: 100, firstOccurredOn: '2024-01-05', lastOccurredOn: '2025-06-01' } })));
        create();

        fixture.componentInstance.selectPreset('all');
        fixture.detectChanges();

        expect(service['getStatement'].mock.calls[1][1].from).toBeNull();
        expect(text('statement-period')).toContain('İlk hareketten');
        expect(text('statement-legacy-note')).toContain('Eski programdan aktarılan 2 hesap hareketi');
    });

    it('PDF ve e-posta ekrandaki dönemle gider; e-posta onaydan sonra', () => {
        create();
        const confirmation = fixture.debugElement.injector.get(ConfirmationService);
        const confirm = vi.spyOn(confirmation, 'confirm').mockImplementation((c) => {
            c.accept?.();

            return confirmation;
        });

        fixture.componentInstance.confirmEmail();

        expect(confirm.mock.calls[0][0].message).toContain('deneme@example.com');
        expect(service['sendStatementEmail']).toHaveBeenCalledWith('c1', { from: '2026-01-01', to: '2026-12-04' });

        const createObjectURL = vi.fn().mockReturnValue('blob:x');
        const revokeObjectURL = vi.fn();

        vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
        button('statement-pdf').click();

        expect(service['exportStatementPdf']).toHaveBeenCalledWith('c1', { from: '2026-01-01', to: '2026-12-04' });
        vi.unstubAllGlobals();
    });

    it('WhatsApp bakiye özeti bağlantısını açar', () => {
        const open = vi.spyOn(window, 'open').mockReturnValue(null);

        create();
        button('statement-whatsapp').click();

        expect(service['getWhatsAppLink']).toHaveBeenCalledWith('c1', 'BalanceSummary');
        expect(open).toHaveBeenCalledWith('https://wa.me/905550000000?text=x', '_blank', 'noopener');
    });

    it('e-postası olmayan müşteride gönderim kapalı; hata mesajı gösterilir', () => {
        service['getClientById'].mockReturnValue(of({ id: 'c1', fullName: 'Deneme Müşteri', phone: '', email: '' }));
        service['getStatement'].mockReturnValue(throwError(() => new Error('Dönemde çok fazla hareket var; tarih aralığını daraltın.')));
        create();

        expect(button('statement-email').disabled).toBe(true);
        expect(button('statement-whatsapp').disabled).toBe(true);
        expect(text('statement-error')).toContain('daraltın');
    });
});
