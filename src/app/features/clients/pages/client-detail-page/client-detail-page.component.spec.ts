import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { AppointmentListItemVm } from '@/app/entities/appointment/models/appointment-vm.model';
import type { ChargeSuggestionVm } from '@/app/entities/charge/models/charge-suggestion-vm.model';
import type { ClientBalanceVm } from '@/app/entities/client/models/client-balance-vm.model';
import type { ClientDetailVm, ClientPaymentSummaryVm } from '@/app/entities/client/models/client-vm.model';
import { ChargeDueDateService } from '@/app/entities/charge/services/charge-due-date.service';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { CardDocumentsService } from '@/app/entities/card-document/services/card-documents.service';
import { ClientContactNotesService } from '@/app/entities/client-contact-note/services/client-contact-notes.service';
import { ClientCreditsService } from '@/app/entities/client-credit/services/client-credits.service';
import { ImportedHistoryService } from '@/app/entities/imported-history/services/imported-history.service';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { MessagingSummaryState } from '@/app/entities/messaging/services/messaging-summary.state';
import type { PetListItemVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetCardDataService } from '@/app/entities/patient/services/pet-card-data.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import type { PetCardSection } from '@/app/entities/patient/utils/pet-card.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { RecentlyViewedService } from '@/app/entities/patient/services/recently-viewed.service';
import { RecordDeletionService } from '@/app/entities/record-deletion/services/record-deletion.service';
import { ClientPortalAccessPanelComponent } from '@/app/features/clients/components/client-portal-access-panel.component';
import { ClientDetailPageComponent } from './client-detail-page.component';

const client: ClientDetailVm = {
    id: 'c1',
    fullName: 'Ali Veli',
    phone: '05321234567',
    email: '—',
    address: '—',
    createdAtUtc: '2026-01-01T00:00:00Z',
    updatedAtUtc: null,
    preferredContactChannel: 'None',
    remindersOptedOut: false,
    kvkkConsent: { status: 'None', recordedOn: null, recordedByName: null, templateVersion: null, templateHash: null },
    invoicing: null,
    notes: null,
    deletedAtUtc: null,
    deletedByUserName: null,
    rowVersion: 'rv1'
};

const pet = (id: string, name: string, status: PetListItemVm['status'] = 'Active'): PetListItemVm => ({ id, clientId: 'c1', clientName: '', speciesId: 's1', name, speciesName: 'Kedi', breed: 'Tekir', colorName: '—', weight: '—', status });

const paymentSummary: ClientPaymentSummaryVm = {
    clientId: 'c1',
    clientName: 'Ali Veli',
    totalPaymentsCount: 0,
    totalPaidAmount: null,
    currencyTotals: [],
    lastPaymentAtUtc: null,
    recentPayments: []
};

const balance: ClientBalanceVm = {
    clientId: 'c1',
    clientName: 'Ali Veli',
    currency: 'TRY',
    chargedAmount: 300,
    allocatedAmount: 0,
    outstandingAmount: 300,
    creditBalance: 0,
    openCreditCount: 0,
    overdueAmount: 0,
    oldestOverdueDueDate: null,
    openCharges: [{ chargeId: 'ch1', petId: 'p1', petName: 'Pamuk', outstandingAmount: 300 } as ClientBalanceVm['openCharges'][number]]
};

describe('ClientDetailPageComponent (müşteri kartı)', () => {
    let fixture: ComponentFixture<ClientDetailPageComponent>;
    let claims: Set<string>;
    let pets: PetCardSection<PetListItemVm[]>;
    let pendingChargesSpy: Mock;
    let recordRecent: Mock;
    let cardClient: ClientDetailVm;
    let summary: ClientPaymentSummaryVm;

    const el = () => fixture.nativeElement as HTMLElement;

    const create = () => {
        TestBed.configureTestingModule({
            imports: [ClientDetailPageComponent],
            providers: [
                provideRouter([]),
                { provide: ChargeDueDateService, useValue: { setDueDate: vi.fn() } },
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'c1' })), snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c), getClinicId: () => 'k1', getUserId: () => 'u1' } },
                { provide: RecentlyViewedService, useValue: { record: recordRecent } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } },
                {
                    provide: ClientsService,
                    useValue: {
                        getClientById: () => of(cardClient),
                        getClientPaymentSummary: () => of(summary),
                        getPortalAccess: () => of({ clientId: 'c1', canInvite: true, inviteBlockedCode: null, links: [], invites: [] }),
                        getClientRecentSummary: () =>
                            of({
                                clientId: 'c1',
                                appointments: [{ id: 'a1', petId: 'p1', petName: 'Pamuk', scheduledAtUtc: '2099-01-01T09:00:00Z', status: 0, notes: null } as AppointmentListItemVm],
                                examinations: []
                            })
                    }
                },
                {
                    provide: PetCardDataService,
                    useValue: {
                        ownerBalance: () => of({ state: 'ok', data: balance }),
                        clientPets: () => of(pets),
                        clientPendingCharges: pendingChargesSpy
                    }
                },
                { provide: ClientCreditsService, useValue: { getCredits: () => of([]) } },
                { provide: CardDocumentsService, useValue: { list: () => of([]) } },
                { provide: ClientContactNotesService, useValue: { list: () => of([]) } },
                { provide: MessagingService, useValue: { clientConversations: () => of({ items: [], total: 0 }) } },
                { provide: MessagingSummaryState, useValue: { isEnabled: () => false } },
                { provide: ImportedHistoryService, useValue: { getClientAccountEntries: () => of({ items: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0, totals: { debit: 0, credit: 0 } }) } },
                { provide: VisitsService, useValue: { getVeterinarians: () => ({ subscribe: () => undefined }) } },
                { provide: PetsService, useValue: {} },
                { provide: RecordDeletionService, useValue: {} }
            ]
        });
        fixture = TestBed.createComponent(ClientDetailPageComponent);
        fixture.detectChanges();
    };

    beforeEach(() => {
        claims = new Set(['Clients.Update', 'Examinations.Create', 'Charges.Read', 'Charges.Create', 'Visits.Create', 'Appointments.Create']);
        pets = { state: 'ok', data: [pet('p1', 'Pamuk'), pet('p2', 'Karabaş')] };
        recordRecent = vi.fn().mockName('RecentlyViewedService.record');
        cardClient = client;
        summary = paymentSummary;
        pendingChargesSpy = vi
            .fn()
            .mockName('clientPendingCharges')
            .mockReturnValue(
                of({
                    state: 'ok',
                    data: { items: [{ id: 's1', petId: 'p2', petName: 'Karabaş', description: 'Serum', quantity: 2, suggestedUnitPrice: 50, currency: 'TRY' } as ChargeSuggestionVm], page: 1, pageSize: 200, totalItems: 1, totalPages: 1 }
                })
            );
    });

    it('tek sayfada iletişim ve hesap durumu, eylem çubuğu, para Yapılacakları, hayvanlar, ödeme özeti ve son kayıtlar; Düzenle ayrı', () => {
        create();

        expect(el().querySelector('a[href="/panel/clients/c1/edit"]')).not.toBeNull();
        expect(el().querySelector('[data-testid="patient-action-bar"]')?.textContent).toContain('Randevu al');
        expect(el().querySelector('[data-testid="client-phone"]')?.getAttribute('href')).toBe('tel:05321234567');
        expect(el().querySelector('[data-testid="account-balance"]')?.textContent).toContain('300');
        expect(el().querySelector('[data-testid="account-next-appointment"]')?.textContent).toContain('Pamuk');
        expect(el().querySelector('[data-testid="todo-pendingCharge"]')?.textContent).toContain('Karabaş: 1 işlem ücret bekliyor');
        expect(el().querySelector('[data-testid="todo-openBalance"]')).not.toBeNull();
        expect(el().querySelectorAll('[data-testid="client-pet-row"]').length).toBe(2);
        expect(el().querySelector('[data-testid="pet-outstanding"]')?.textContent).toContain('300');
        expect(el().querySelector('[data-testid="pet-pending"]')?.textContent).toContain('1 işlem');
        expect(el().textContent).toContain('Ödeme özeti');
        expect(el().querySelector('[data-testid="payment-count"]')?.textContent?.trim()).toBe('0');
        expect(el().querySelector('[data-testid="payment-total"]')?.textContent).toContain('₺0');
        expect(el().textContent).toContain('Son muayeneler');
        expect(el().textContent).not.toContain('Genel bilgiler');
        expect(pendingChargesSpy).toHaveBeenCalledTimes(1);
        expect(pendingChargesSpy).toHaveBeenCalledWith('c1');
        expect(el().querySelector('[data-testid="account-pending-charges"]')?.textContent).toContain('1 işlem');
        expect(el().querySelector('[data-testid="pending-amount"]')?.textContent).toContain('100');
        expect(recordRecent).toHaveBeenCalledWith({ kind: 'client', id: 'c1', title: 'Ali Veli', subtitle: '+90 532 123 45 67' });
    });

    it('KVKK: formu yazdır herkese; rıza işaretleme Clients.Update ile, yanıt (durum + rowVersion) karta birleşir', () => {
        create();
        expect(el().querySelector('[data-testid="kvkk-print-action"]')?.getAttribute('href')).toBe('/panel/clients/c1/kvkk-form');
        expect(el().querySelector('[data-testid="kvkk-disclosure-print-action"]')?.getAttribute('href')).toBe('/panel/clients/c1/kvkk-disclosure');
        expect(el().querySelector('[data-testid="client-data-export-action"]')?.getAttribute('href')).toBe('/panel/clients/c1/data-export');
        expect(el().querySelector('[data-testid="kvkk-mark-action"]')).not.toBeNull();

        const toasts = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add').mockReturnValue(undefined);

        fixture.componentInstance.onKvkkChanged({ kvkkConsent: { status: 'Declined', recordedOn: '2026-10-01', recordedByName: 'Ayşe', templateVersion: null, templateHash: null }, remindersOptedOut: true, rowVersion: 'rv2' });
        fixture.detectChanges();
        expect(fixture.componentInstance.client()?.rowVersion).toBe('rv2');
        expect(el().querySelector('[data-testid="client-kvkk-status"]')?.textContent).toContain('Ret');
        // ADR-025: Ret hatırlatmayı sunucuda kapatır; kart yanıttaki bayrağı gösterir ve kısa bildirim verir.
        expect(fixture.componentInstance.client()?.remindersOptedOut).toBe(true);
        expect(el().querySelector('[data-testid="client-reminders-opted-out"]')).not.toBeNull();
        expect(toasts).toHaveBeenCalledTimes(1);
        expect(toasts).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Ret işaretlendi; hatırlatmalar kapatıldı.' }));

        toasts.mockClear();
        fixture.componentInstance.onKvkkChanged({ kvkkConsent: { status: 'Accepted', recordedOn: '2026-10-02', recordedByName: 'Ayşe', templateVersion: null, templateHash: null }, remindersOptedOut: true, rowVersion: 'rv3' });
        fixture.detectChanges();
        expect(fixture.componentInstance.client()?.remindersOptedOut, 'Kabul bayrağı kendiliğinden kapatmaz').toBe(true);
        expect(toasts).not.toHaveBeenCalled();

        TestBed.resetTestingModule();
        claims = new Set(['Clients.Read']);
        create();
        expect(el().querySelector('[data-testid="kvkk-print-action"]')).not.toBeNull();
        expect(el().querySelector('[data-testid="kvkk-disclosure-print-action"]')).not.toBeNull();
        expect(el().querySelector('[data-testid="client-data-export-action"]'), 'veri kopyası Clients.Read ile').not.toBeNull();
        expect(el().querySelector('[data-testid="kvkk-mark-action"]')).toBeNull();
    });

    it('son ödemeler iki satırda (tarih ve tutar, altında hayvan ve ödeme türü); klinik adı yalnız farklı klinikler varsa görünür', () => {
        const payment = (id: string, clinicId: string, clinicName: string, petName: string | null) => ({ id, paidAtUtc: '2026-12-20T07:45:00Z', clinicId, clinicName, petId: null, petName, amount: 100, currency: 'TRY', method: 1, notes: null });
        const details = () => Array.from(el().querySelectorAll('[data-testid="recent-payment-detail"]')).map((d) => d.textContent?.replace(/\s+/g, ' ').trim());

        summary = { ...paymentSummary, totalPaymentsCount: 2, recentPayments: [payment('y1', 'k1', 'Merkez', 'Karamel'), payment('y2', 'k1', 'Merkez', null)] };
        create();
        expect(details()).toEqual(['Karamel · Kart', 'Kart']);
        expect(el().querySelector('[data-testid="recent-payments"] a[href="/panel/payments/y1"]')?.textContent).toContain('100');

        TestBed.resetTestingModule();
        summary = { ...summary, recentPayments: [payment('y1', 'k1', 'Merkez', 'Karamel'), payment('y2', 'k2', 'Şube', 'Pamuk')] };
        create();
        expect(details()).toEqual(['Karamel · Kart · Merkez', 'Pamuk · Kart · Şube']);
    });

    it('rol vurgusu hasta kartıyla aynı: muayene açabilen hayvanları ve geçmişi, yalnız ücret/ödeme alan parayı öne alır', () => {
        create();
        // Satır ızgarası: 1. satır hastalar | Yapılacaklar, 2. satır geçmiş | ödeme özeti; vurgu her satırda solda kalanı seçer.
        expect(el().querySelector('[data-testid="pets-column"]')?.classList).toContain('order-first');
        expect(el().querySelector('[data-testid="history-column"]')?.classList).toContain('order-first');
        expect(el().querySelector('[data-testid="todo-column"]')?.classList).not.toContain('order-first');

        TestBed.resetTestingModule();
        claims = new Set(['Payments.Create', 'Charges.Read']);
        create();
        expect(el().querySelector('[data-testid="todo-column"]')?.classList).toContain('order-first');
        expect(el().querySelector('[data-testid="payments-column"]')?.classList).toContain('order-first');
        expect(el().querySelector('[data-testid="pets-column"]')?.classList).not.toContain('order-first');
    });

    it('tek aktif hayvanlı müşteride Geldi o hayvanı seçili açar; birden çok aktif hayvanda seçim diyalogda yapılır', () => {
        create();
        expect(fixture.componentInstance.arrivalPet()).toBeNull();

        TestBed.resetTestingModule();
        pets = { state: 'ok', data: [pet('p1', 'Pamuk'), pet('p2', 'Karabaş', 'Deceased')] };
        create();
        expect(fixture.componentInstance.arrivalPet()).toEqual({ id: 'p1', label: 'Pamuk — Kedi · Müşteri: Ali Veli', clientId: 'c1', clientName: 'Ali Veli' });
    });

    it('hayvanlar varsayılan aktif; vefat eden "Tümü" ile rozetli görünür', () => {
        pets = { state: 'ok', data: [pet('p1', 'Pamuk'), pet('p2', 'Karabaş', 'Deceased')] };
        create();
        expect(el().querySelectorAll('[data-testid="client-pet-row"]').length).toBe(1);
        expect(el().querySelector('[data-testid="pet-deceased"]')).toBeNull();

        (el().querySelector('[data-testid="pets-filter-all"]') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(el().querySelectorAll('[data-testid="client-pet-row"]').length).toBe(2);
        expect(el().querySelector('[data-testid="pet-deceased"]')?.textContent).toContain('Vefat');
    });

    it('hayvan listesi alınamasa da ücret bekleyenler müşteri süzgeciyle okunur; ücret okunamazsa alınamadı gösterilir', () => {
        pets = { state: 'error' };
        create();
        expect(pendingChargesSpy).toHaveBeenCalledTimes(1);
        expect(pendingChargesSpy).toHaveBeenCalledWith('c1');
        expect(el().querySelector('[data-testid="pets-failed"]')).not.toBeNull();
        expect(el().querySelector('[data-testid="account-pending-charges"]')?.textContent).toContain('1 işlem');

        TestBed.resetTestingModule();
        pendingChargesSpy.mockReturnValue(of({ state: 'error' }));
        create();
        expect(el().querySelector('[data-testid="account-pending-charges"]')?.textContent).toContain('alınamadı');
        expect(el().querySelector('[data-testid="todo-failed"]')?.textContent).toContain('Ücret bekleyen işlem');
    });

    it('Portal erişimi bölümü davet yetkisiyle çizilir; iptal/kapatma yalnız OwnerPortal.Manage (ADR-031, 2026-12-03)', () => {
        const panel = () => fixture.debugElement.query((d) => d.componentInstance instanceof ClientPortalAccessPanelComponent)?.componentInstance as ClientPortalAccessPanelComponent | undefined;

        create();
        expect(el().querySelector('[data-testid="client-portal"]')).toBeNull();

        TestBed.resetTestingModule();
        claims.add('OwnerPortal.Invite');
        create();
        expect(el().querySelector('[data-testid="client-portal"]')).not.toBeNull();
        expect(el().querySelector('[data-testid="client-portal-invite"]')).not.toBeNull();
        expect(panel()?.canManage()).toBe(false);

        TestBed.resetTestingModule();
        claims.delete('OwnerPortal.Invite');
        claims.add('OwnerPortal.Manage');
        create();
        expect(el().querySelector('[data-testid="client-portal"]')).not.toBeNull();
        expect(panel()?.canManage()).toBe(true);
    });

    describe('silme (ADR-054)', () => {
        it('"…" menüsünde "Sil" yalnız Clients.Delete ile; onay penceresine hasta sayısı gider', () => {
            create();
            expect(el().querySelector('[data-testid="client-more-actions"]')).toBeNull();
            expect(fixture.componentInstance.moreMenuItems()).toEqual([]);

            TestBed.resetTestingModule();
            claims.add('Clients.Delete');
            create();
            expect(el().querySelector('[data-testid="client-more-actions"]')).not.toBeNull();
            expect(fixture.componentInstance.moreMenuItems().map((i) => i.label)).toEqual(['Sil']);
            expect(fixture.componentInstance.petCount()).toBe(2);
        });

        it('silinen kart: bant ve "Geri yükle" (izinle); Düzenle, "…", eylem çubuğu ve rıza işaretleme çizilmez', () => {
            claims.add('Clients.Delete');
            cardClient = { ...client, deletedAtUtc: '2026-11-23T10:00:00Z' };
            create();

            expect(el().querySelector('[data-testid="deleted-record-banner"]')?.textContent).toContain('Bu kayıt silindi');
            expect(el().querySelector('[data-testid="deleted-record-restore"]')).not.toBeNull();
            expect(el().querySelector('a[href="/panel/clients/c1/edit"]')).toBeNull();
            expect(el().querySelector('[data-testid="client-more-actions"]')).toBeNull();
            expect(el().querySelector('[data-testid="patient-action-bar"]')).toBeNull();
            expect(el().querySelector('[data-testid="kvkk-mark-action"]')).toBeNull();
            // Hastalar bölümünde "(0)" yerine geri yüklemenin sonucu.
            expect(el().querySelector('[data-testid="pets-count"]')).toBeNull();
            expect(el().querySelector('[data-testid="pets-owner-deleted"]')?.textContent).toContain('müşteri geri yüklenince geri gelir');
        });

        it('silme izni yoksa silinen kartta bant var, "Geri yükle" yok', () => {
            cardClient = { ...client, deletedAtUtc: '2026-11-23T10:00:00Z' };
            create();

            expect(el().querySelector('[data-testid="deleted-record-banner"]')).not.toBeNull();
            expect(el().querySelector('[data-testid="deleted-record-restore"]')).toBeNull();
        });
    });
});
