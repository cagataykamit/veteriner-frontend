import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import {
    DEFAULT_TENANT_ACCOUNT_FILTER,
    type TenantAccountDetailDto,
    type TenantAccountListDto,
    type TenantAccountListItemDto,
    type TenantAccountRegistrationDto,
    type TenantDeletionRequestDto
} from '@/app/features/tenant-accounts/models/tenant-account.model';
import { TenantAccountsService } from '@/app/features/tenant-accounts/services/tenant-accounts.service';
import { TenantAccountDetailPageComponent } from './tenant-account-detail-page.component';
import { TenantAccountsListPageComponent } from './tenant-accounts-list-page.component';

const request = (patch: Partial<TenantDeletionRequestDto> = {}): TenantDeletionRequestDto => ({
    id: 'r1',
    tenantId: 't1',
    tenantName: 'Pati Kliniği',
    status: 'PendingApproval',
    reason: 'Sözleşme feshi sonrası',
    requestedAtUtc: '2026-12-01T09:00:00Z',
    requestedByName: 'Kurucu Yönetici',
    tenantClosedAtUtc: '2026-10-20T09:00:00Z',
    approval: null,
    approvalRule: { canApprove: false, blocker: 'ApprovalTooEarly', earliestAtUtc: '2026-12-08T09:00:00Z' },
    cancellation: null,
    backup: null,
    completion: null,
    executeCommand: null,
    ...patch
});

const registration = (patch: Partial<TenantAccountRegistrationDto> = {}): TenantAccountRegistrationDto => ({
    accountState: 'Complimentary',
    planCode: 'Premium',
    trialStartsAtUtc: '2025-12-01T09:00:00Z',
    trialEndsAtUtc: '2025-12-15T09:00:00Z',
    firstPaidCollectionAtUtc: null,
    owner: { name: 'Ayşe Yılmaz', email: 'ayse@example.com' },
    phone: null,
    city: 'İzmir',
    taxIdentityMasked: '12*******90',
    hasTaxIdentity: true,
    discountCode: 'ILK10',
    exampleClinic: { loadedAtUtc: '2025-12-01T09:00:03Z', present: false },
    activation: { firstActionAtUtc: '2025-12-01T09:04:00Z', firstActionKind: 'ClientCreated', activated: true, quick: true, converted: false },
    ...patch
});

const detail = (patch: Partial<TenantAccountDetailDto> = {}): TenantAccountDetailDto => ({
    id: 't1',
    name: 'Pati Kliniği',
    status: 'Closed',
    createdAtUtc: '2025-12-01T09:00:00Z',
    closure: { closedAtUtc: '2026-10-20T09:00:00Z', closedByName: 'Kurucu Yönetici', reason: 'Sözleşme feshi' },
    lastActivityAtUtc: null,
    memberCount: 3,
    clinicCount: 1,
    deletionEligibility: { canRequest: true, blockers: [], earliestRequestAtUtc: null },
    openRequest: null,
    history: [],
    registration: registration(),
    isInternal: false,
    ...patch
});

function mockService(): MockedObject<TenantAccountsService> {
    return {
        list: vi.fn(),
        exportCsv: vi.fn(),
        taxIdentity: vi.fn(),
        setInternal: vi.fn(),
        deleted: vi.fn(),
        detail: vi.fn(),
        close: vi.fn(),
        reopen: vi.fn(),
        requestDeletion: vi.fn(),
        approveDeletion: vi.fn(),
        cancelDeletion: vi.fn()
    } as unknown as MockedObject<TenantAccountsService>;
}

describe('Klinik hesabı ayrıntısı (ADR-058)', () => {
    let service: MockedObject<TenantAccountsService>;
    let fixture: ComponentFixture<TenantAccountDetailPageComponent>;
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const byId = (id: string): HTMLElement | null => document.querySelector(`[data-testid="${id}"]`);

    const create = async (d: TenantAccountDetailDto): Promise<void> => {
        service.detail.mockReturnValue(of(d));
        TestBed.configureTestingModule({
            imports: [TenantAccountDetailPageComponent],
            providers: [provideRouter([]), { provide: TenantAccountsService, useValue: service }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 't1' }) } } }]
        });
        fixture = TestBed.createComponent(TenantAccountDetailPageComponent);
        await fixture.whenStable();
    };

    const type = async (testId: string, value: string): Promise<void> => {
        const input = byId(testId) as HTMLInputElement | HTMLTextAreaElement;

        input.value = value;
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
    };

    beforeEach(() => {
        service = mockService();
    });

    it('kayıt bilgilerini maskeli numarayla gösterir; numara yalnız "Göster" ile okunur', async () => {
        await create(detail());
        service.taxIdentity.mockReturnValue(of('1234567890'));

        const card = el().querySelector('[data-testid="ta-registration"]') as HTMLElement;

        expect(card.textContent).toContain('ayse@example.com');
        expect(card.querySelector('[data-testid="ta-account-state"]')?.textContent).toContain('Ücretsiz');
        expect(card.querySelector('[data-testid="ta-first-collection"]')?.textContent).toContain('Yok');
        expect(card.querySelector('[data-testid="ta-activation"]')?.textContent).toContain('Müşteri ekleme');
        expect(card.querySelector('[data-testid="ta-activation"]')?.textContent).toContain('ilk 10 dakikada');
        expect(card.textContent).toContain('temizlendi');
        expect(card.querySelector('[data-testid="ta-tax-identity"]')?.textContent).toContain('12*******90');
        expect(service.taxIdentity).not.toHaveBeenCalled();

        (card.querySelector('[data-testid="ta-tax-reveal"]') as HTMLButtonElement).click();
        await fixture.whenStable();

        expect(service.taxIdentity).toHaveBeenCalledWith('t1');
        expect(card.querySelector('[data-testid="ta-tax-identity"]')?.textContent).toContain('1234567890');
        expect(card.querySelector('[data-testid="ta-tax-reveal"]')).toBeNull();
        expect(card.textContent).toContain('denetim kaydına yazıldı');
    });

    it('iç hesap anahtarı işareti sunucuya yazar ve açıklamayı gösterir', async () => {
        await create(detail());
        service.setInternal.mockReturnValue(of(detail({ isInternal: true })));
        expect(el().querySelector('[data-testid="ta-internal-note"]')).toBeNull();

        fixture.componentInstance.setInternal(true);
        await fixture.whenStable();

        expect(service.setInternal).toHaveBeenCalledWith('t1', true);
        expect(el().querySelector('[data-testid="ta-internal-note"]')?.textContent).toContain('deneme ölçümlerine');
    });

    it('açık hesapta yalnız kapatma düğmesi görünür; kapatma adı birebir yazılmadan gönderilmez', async () => {
        await create(detail({ status: 'Active', closure: null, deletionEligibility: { canRequest: false, blockers: ['NotClosed'], earliestRequestAtUtc: null } }));
        service.close.mockReturnValue(of(detail()));

        expect(el().querySelector('[data-testid="ta-request"]')).toBeNull();
        expect(el().querySelector('[data-testid="ta-conditions"]')).toBeNull();

        (el().querySelector('[data-testid="ta-close"]') as HTMLButtonElement).click();
        await fixture.whenStable();
        await type('tenant-action-reason', 'Sözleşme feshi, e-posta');
        await type('tenant-action-confirm', 'pati kliniği');
        expect((byId('tenant-action-submit') as HTMLButtonElement).disabled).toBe(true);

        await type('tenant-action-confirm', 'Pati Kliniği');
        (byId('tenant-action-submit') as HTMLButtonElement).click();
        await fixture.whenStable();

        expect(service.close).toHaveBeenCalledWith('t1', 'Pati Kliniği', 'Sözleşme feshi, e-posta');
        expect(el().querySelector('[data-testid="ta-status"]')?.textContent).toContain('Kapalı');
    });

    it('kapalı hesapta koşulları olumlu dille listeler; 30 gün dolmadıysa talep düğmesi pasif kalır', async () => {
        await create(
            detail({
                lastActivityAtUtc: '2026-11-28T10:00:00Z',
                deletionEligibility: { canRequest: false, blockers: ['ClosedTooRecently', 'RecentActivity'], earliestRequestAtUtc: '2026-12-20T09:00:00Z' }
            })
        );

        expect((el().querySelector('[data-testid="ta-request"]') as HTMLButtonElement).disabled).toBe(true);
        expect(el().querySelector('[data-testid="ta-condition-NotClosed"]')?.textContent).toContain('Hesap kapalı.');
        expect(el().querySelector('[data-testid="ta-condition-ClosedTooRecently"]')?.textContent).toContain('en erken 20.12.2026');
        expect(el().querySelector('[data-testid="ta-condition-RecentActivity"]')?.textContent).toContain('Son 30 günde kullanım var');
        expect(el().querySelector('[data-testid="ta-condition-RequestAlreadyOpen"]')?.textContent).toContain('Açık silme talebi yok.');
    });

    it('silme talebi penceresi geri alınamaz uyarısını gösterir ve adı ister', async () => {
        await create(detail());
        service.requestDeletion.mockReturnValue(of(detail({ openRequest: request(), deletionEligibility: { canRequest: false, blockers: ['RequestAlreadyOpen'], earliestRequestAtUtc: null } })));

        (el().querySelector('[data-testid="ta-request"]') as HTMLButtonElement).click();
        await fixture.whenStable();

        expect(byId('tenant-action-warning')?.textContent).toContain('geri alınamaz');
        await type('tenant-action-reason', 'Sözleşme feshi sonrası');
        await type('tenant-action-confirm', 'Pati Kliniği');
        (byId('tenant-action-submit') as HTMLButtonElement).click();
        await fixture.whenStable();

        expect(service.requestDeletion).toHaveBeenCalledWith('t1', 'Pati Kliniği', 'Sözleşme feshi sonrası');
        expect(el().querySelector('[data-testid="ta-approval-rule"]')?.textContent).toContain('Tek platform yöneticisi olduğunuz için');
        expect((el().querySelector('[data-testid="ta-approve"]') as HTMLButtonElement).disabled).toBe(true);
    });

    it('onaylı talepte sunucu komutunu gösterir; sunucu hatası pencerede kalır', async () => {
        await create(
            detail({
                openRequest: request({
                    status: 'Approved',
                    approvalRule: null,
                    approval: { approvedAtUtc: '2026-12-02T09:00:00Z', approvedByName: 'İkinci Yönetici', mode: 'SecondAdmin', expiresAtUtc: '2027-01-01T09:00:00Z', isExpired: false },
                    executeCommand: 'purge-tenant --request r1 --confirm "Pati Kliniği" --by kurucu@example.com'
                })
            })
        );
        service.cancelDeletion.mockReturnValue(throwError(() => new Error('Talep zaten iptal edilmiş ya da tamamlanmış.')));

        expect(el().querySelector('[data-testid="ta-command"]')?.textContent).toContain('purge-tenant --request r1');
        expect(el().querySelector('[data-testid="ta-open-request"]')?.textContent).toContain('ikinci yönetici onayı');

        (el().querySelector('[data-testid="ta-cancel"]') as HTMLButtonElement).click();
        await fixture.whenStable();
        await type('tenant-action-reason', 'Klinik vazgeçti, devam');
        (byId('tenant-action-submit') as HTMLButtonElement).click();
        await fixture.whenStable();

        expect(byId('tenant-action-error')?.textContent).toContain('zaten iptal edilmiş');
    });
});

describe('Klinik hesapları listesi (§9)', () => {
    const DAY = 24 * 60 * 60 * 1000;

    const item = (patch: Partial<TenantAccountListItemDto> = {}): TenantAccountListItemDto => ({
        id: 't2',
        name: 'Işık Veteriner',
        status: 'Active',
        createdAtUtc: '2026-11-20T09:00:00Z',
        closedAtUtc: null,
        deletionRequestableAtUtc: null,
        openDeletionStatus: null,
        accountState: 'Trial',
        isInternal: false,
        planCode: 'Pro',
        trialEndsAtUtc: '2026-12-04T09:00:00Z',
        owner: { name: 'Ayşe Yılmaz', email: 'ayse@example.com' },
        phone: '0232 000 00 00',
        city: 'İzmir',
        discountCode: 'ILK10',
        exampleClinicLoaded: true,
        lastActivityAtUtc: '2026-12-01T10:00:00Z',
        ...patch
    });

    const page = (items: TenantAccountListItemDto[], counts = { open: 2, closed: 1 }): TenantAccountListDto => ({
        items,
        page: 1,
        pageSize: 200,
        totalItems: items.length,
        totalPages: 1,
        counts
    });

    const create = async (service: MockedObject<TenantAccountsService>, query: Record<string, string> = {}) => {
        const navigate = vi.fn().mockResolvedValue(true);

        TestBed.configureTestingModule({
            imports: [TenantAccountsListPageComponent],
            providers: [provideRouter([]), { provide: TenantAccountsService, useValue: service }, { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }]
        });
        TestBed.inject(Router).navigate = navigate;
        const fixture = TestBed.createComponent(TenantAccountsListPageComponent);

        await fixture.whenStable();

        return { fixture, navigate, el: fixture.nativeElement as HTMLElement };
    };

    it('açık hesapları varsayılan gösterir; sayılar, abonelik durumu, iç hesap rozeti ve silinenler görünür', async () => {
        const service = mockService();

        service.list.mockReturnValue(of(page([item(), item({ id: 't3', name: 'Vetinity Tanıtım', accountState: 'Complimentary', planCode: 'Premium', isInternal: true })])));
        service.deleted.mockReturnValue(
            of({ items: [request({ id: 'r9', tenantName: 'Eski Klinik', status: 'Completed', backup: { takenAtUtc: '2026-11-23T09:35:00Z', directory: '/yedek/eski' } })], page: 1, pageSize: 200, totalItems: 1, totalPages: 1 })
        );
        const { el } = await create(service);

        expect(service.list).toHaveBeenCalledWith(DEFAULT_TENANT_ACCOUNT_FILTER);
        const scope = el.querySelector('[data-testid="ta-scope"]')?.textContent ?? '';

        expect(scope).toContain('Açık 2');
        expect(scope).toContain('Kapalı 1');
        expect(scope).toContain('Tümü 3');

        const rows = Array.from(el.querySelectorAll('[data-testid="ta-row"]'));

        expect(rows[0].textContent).toContain('Ayşe Yılmaz');
        expect(rows[0].querySelector('[data-testid="ta-row-state"]')?.textContent).toContain('Denemede');
        expect(rows[0].textContent).toContain('Kod ILK10');
        expect(rows[0].querySelector('[data-testid="ta-row-internal"]')).toBeNull();
        expect(rows[1].querySelector('[data-testid="ta-row-state"]')?.textContent).toContain('Ücretsiz');
        expect(rows[1].querySelector('[data-testid="ta-row-internal"]')?.textContent).toContain('İç hesap');
        expect(el.querySelector('[data-testid="ta-deleted"]')?.textContent).toContain('/yedek/eski');
    });

    it('filtreyi adres çubuğundan okur; kapalı görünümde kapanış ve silme talebine kalan gün yazar', async () => {
        const service = mockService();

        service.deleted.mockReturnValue(of({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 }));
        service.list.mockReturnValue(
            of(
                page([
                    item({
                        id: 't1',
                        name: 'ADE Endüstriyel',
                        status: 'Closed',
                        closedAtUtc: '2026-12-02T09:00:00Z',
                        deletionRequestableAtUtc: new Date(Date.now() + 12 * DAY - 60_000).toISOString(),
                        openDeletionStatus: 'PendingApproval'
                    })
                ])
            )
        );
        const { el } = await create(service, { status: 'Closed', state: 'Paid', internal: 'exclude', search: 'ade' });

        expect(service.list).toHaveBeenCalledWith({ status: 'Closed', state: 'Paid', excludeInternal: true, search: 'ade' });
        const row = el.querySelector('[data-testid="ta-row"]') as HTMLElement;

        expect(row.textContent).toContain('02.12.2026');
        expect(row.querySelector('[data-testid="ta-row-deletion-days"]')?.textContent).toContain('12 gün kaldı');
        expect(row.querySelector('[data-testid="ta-row-deletion"]')?.textContent).toContain('Silme onay bekliyor');
    });

    it('filtre değişince listeyi yeniden okur ve seçimi adres çubuğuna yazar; varsayılanlar adresten silinir', async () => {
        const service = mockService();

        service.deleted.mockReturnValue(of({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 }));
        service.list.mockReturnValue(of(page([item()])));
        const { fixture, navigate } = await create(service);
        const page$ = fixture.componentInstance;

        page$.setScope('Closed');
        expect(service.list).toHaveBeenLastCalledWith({ ...DEFAULT_TENANT_ACCOUNT_FILTER, status: 'Closed' });
        expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { status: 'Closed', state: null, internal: null, search: null }, replaceUrl: true }));

        page$.setState('Paid');
        page$.setExcludeInternal(true);
        page$.searchInput = ' ayşe ';
        page$.applySearch();
        expect(service.list).toHaveBeenLastCalledWith({ status: 'Closed', state: 'Paid', excludeInternal: true, search: 'ayşe' });
        expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { status: 'Closed', state: 'Paid', internal: 'exclude', search: 'ayşe' } }));

        page$.resetFilters();
        expect(service.list).toHaveBeenLastCalledWith({ ...DEFAULT_TENANT_ACCOUNT_FILTER, status: 'Closed' });
        page$.setScope('Open');
        expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: { status: null, state: null, internal: null, search: null } }));
    });

    it('CSV ekrandaki filtreyle indirilir', async () => {
        const service = mockService();

        service.deleted.mockReturnValue(of({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 }));
        service.list.mockReturnValue(of(page([item()])));
        service.exportCsv.mockReturnValue(throwError(() => new Error('CSV indirilemedi.')));
        const { fixture, el } = await create(service, { status: 'All' });

        (el.querySelector('[data-testid="ta-export"]') as HTMLButtonElement).click();
        await fixture.whenStable();

        expect(service.exportCsv).toHaveBeenCalledWith({ ...DEFAULT_TENANT_ACCOUNT_FILTER, status: 'All' });
        expect(el.textContent).toContain('CSV indirilemedi.');
    });
});
