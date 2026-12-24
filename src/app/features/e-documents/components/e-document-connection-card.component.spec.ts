import type { MockedObject } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { EDocumentConnectionDto } from '@/app/entities/e-document/models/e-document.model';
import { EDocumentsService } from '@/app/entities/e-document/services/e-documents.service';
import { EDocumentConnectionCardComponent } from './e-document-connection-card.component';

const notConnected: EDocumentConnectionDto = {
    clinicId: 'k1',
    provider: null,
    providerName: null,
    environment: null,
    status: 'NotConnected',
    accountId: null,
    accountName: null,
    connectedAtUtc: null,
    lastVerifiedAtUtc: null,
    lastVerificationOk: null,
    lastVerificationMessage: null,
    availableProviders: [
        { provider: 'anahtarli', providerName: 'Anahtarlı Entegratör', configured: true, connectionMethod: 'Credentials' },
        { provider: 'diger', providerName: 'Diğer Entegratör', configured: false, connectionMethod: 'Credentials' }
    ]
};

const connectedWithKey: EDocumentConnectionDto = {
    ...notConnected,
    status: 'Connected',
    provider: 'anahtarli',
    providerName: 'Anahtarlı Entegratör',
    environment: 'Test',
    accountId: '1234567801',
    accountName: 'Test Kurum',
    lastVerifiedAtUtc: '2026-11-12T00:00:00Z',
    lastVerificationOk: true,
    lastVerificationMessage: 'Bağlantı çalışıyor.'
};

describe('EDocumentConnectionCardComponent', () => {
    let service: MockedObject<EDocumentsService>;

    const render = (dto: EDocumentConnectionDto) => {
        service = {
            getConnection: vi.fn().mockReturnValue(of(dto)),
            connectWithCredentials: vi.fn().mockReturnValue(of(connectedWithKey)),
            verify: vi.fn(),
            disconnect: vi.fn().mockReturnValue(of(undefined))
        } as unknown as MockedObject<EDocumentsService>;
        TestBed.configureTestingModule({
            imports: [EDocumentConnectionCardComponent],
            providers: [
                MessageService,
                { provide: EDocumentsService, useValue: service },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        const fixture = TestBed.createComponent(EDocumentConnectionCardComponent);

        fixture.componentRef.setInput('clinicId', 'k1');
        fixture.detectChanges();

        return fixture;
    };

    it('bağlı değilken entegratör seçilir (yapılandırılmamış kapalı) ve API anahtarı istenir', () => {
        const fixture = render(notConnected);
        const el = fixture.nativeElement as HTMLElement;

        expect(fixture.componentInstance.providerOptions()).toEqual([
            { value: 'anahtarli', label: 'Anahtarlı Entegratör', disabled: false },
            { value: 'diger', label: 'Diğer Entegratör (yapılandırılmadı)', disabled: true }
        ]);
        expect(fixture.componentInstance.chosenProvider()?.provider).toBe('anahtarli');
        expect(el.querySelector('input[type="password"]')).not.toBeNull();
        expect(fixture.componentInstance.statusText()).toBe('Bağlı değil');
    });

    it('bağlanınca anahtar sunucuya gider ve alan temizlenir', () => {
        const fixture = render(notConnected);
        const card = fixture.componentInstance;
        const el = fixture.nativeElement as HTMLElement;

        card.apiKey = '  gizli-anahtar  ';
        card.connectWithKey('anahtarli');
        fixture.detectChanges();

        expect(service.connectWithCredentials).toHaveBeenCalledWith('k1', 'anahtarli', 'gizli-anahtar');
        expect(card.apiKey).toBe('');
        expect(card.statusText()).toBe('Bağlı');
        expect(el.querySelector('input[type="password"]')).toBeNull();
        expect(el.querySelector('[data-testid="edoc-change-key"]')).not.toBeNull();
    });

    it('anahtarla bağlıyken "Anahtarı değiştir" alanı açar', () => {
        const fixture = render(connectedWithKey);

        fixture.componentInstance.keyFormOpen.set(true);
        fixture.detectChanges();

        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="edoc-key-form"]')).not.toBeNull();
    });

    it('bağlı ve sınaması başarısızsa "Sorunlu" gösterir', () => {
        const fixture = render({ ...notConnected, status: 'Connected', provider: 'anahtarli', providerName: 'Anahtarlı Entegratör', environment: 'Test', accountName: 'Klinik', lastVerifiedAtUtc: '2026-11-11T00:00:00Z', lastVerificationOk: false, lastVerificationMessage: 'Yetki yok' });

        expect(fixture.componentInstance.statusText()).toBe('Sorunlu');
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="edoc-verify"]')).not.toBeNull();
    });
});
