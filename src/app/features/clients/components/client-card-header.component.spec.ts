import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AppointmentListItemVm } from '@/app/entities/appointment/models/appointment-vm.model';
import type { ChargeSuggestionsPagedVm, ChargeSuggestionVm } from '@/app/entities/charge/models/charge-suggestion-vm.model';
import type { ClientBalanceVm } from '@/app/entities/client/models/client-balance-vm.model';
import type { ClientDetailVm } from '@/app/entities/client/models/client-vm.model';
import type { ExaminationListItemVm } from '@/app/entities/examination/models/examination-vm.model';
import type { PetCardSection } from '@/app/entities/patient/utils/pet-card.utils';
import { ClientCardHeaderComponent } from './client-card-header.component';

const client: ClientDetailVm = {
    id: 'c1',
    fullName: 'Ali Veli',
    phone: '05321234567',
    email: 'ali@example.com',
    address: 'Kadıköy, İstanbul',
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

const pending = (items: Partial<ChargeSuggestionVm>[], totalItems = items.length): ChargeSuggestionsPagedVm => ({
    items: items as ChargeSuggestionVm[],
    page: 1,
    pageSize: 200,
    totalItems,
    totalPages: 1
});

describe('ClientCardHeaderComponent', () => {
    it('fatura bilgileri: yalnız maskeli numara ve özet; bilgi yoksa satır yok', () => {
        expect(render({}).querySelector('[data-testid="client-invoicing"]')).toBeNull();
        TestBed.resetTestingModule();

        const el = render({
            client: {
                ...client,
                invoicing: {
                    personType: 'Corporate',
                    nationalIdMasked: null,
                    taxNumberMasked: '123*****90',
                    taxOffice: 'Kadıköy',
                    legalName: 'Örnek Ltd.',
                    billingProvince: 'İstanbul',
                    billingDistrict: 'Kadıköy',
                    billingAddressLine: null
                }
            }
        });

        expect(el.querySelector('[data-testid="client-invoicing-summary"]')?.textContent?.trim()).toBe('Kurumsal · Örnek Ltd. · VKN 123*****90 · Kadıköy VD · Kadıköy / İstanbul');
    });

    it('iç not: satır sonları korunarak gösterilir; boşsa bölüm yok', () => {
        expect(render({}).querySelector('[data-testid="client-notes"]')).toBeNull();
        TestBed.resetTestingModule();

        const text = render({ client: { ...client, notes: 'Kedi taşıma çantasıyla gelir.\nÖdemeyi ay sonunda yapar.' } }).querySelector('[data-testid="client-notes-text"]') as HTMLElement;

        expect(text.textContent).toBe('Kedi taşıma çantasıyla gelir.\nÖdemeyi ay sonunda yapar.');
        expect(text.classList).toContain('whitespace-pre-line');
    });

    let selected: string[] = [];

    beforeEach(() => (selected = []));

    const render = (inputs: {
        client?: ClientDetailVm;
        balance?: PetCardSection<ClientBalanceVm>;
        pendingCharges?: PetCardSection<ChargeSuggestionsPagedVm>;
        lastExamination?: PetCardSection<ExaminationListItemVm | null>;
        nextAppointment?: PetCardSection<AppointmentListItemVm | null>;
        portalChip?: string | null;
        canEditPreferences?: boolean;
    }) => {
        TestBed.configureTestingModule({ imports: [ClientCardHeaderComponent], providers: [provideRouter([])] });
        const fixture = TestBed.createComponent(ClientCardHeaderComponent);

        fixture.componentInstance.chipSelect.subscribe((target) => selected.push(target));

        fixture.componentRef.setInput('client', inputs.client ?? client);
        fixture.componentRef.setInput('balance', inputs.balance ?? null);
        fixture.componentRef.setInput('pendingCharges', inputs.pendingCharges ?? null);
        fixture.componentRef.setInput('lastExamination', inputs.lastExamination ?? null);
        fixture.componentRef.setInput('nextAppointment', inputs.nextAppointment ?? null);
        fixture.componentRef.setInput('portalChip', inputs.portalChip ?? null);
        fixture.componentRef.setInput('canEditPreferences', inputs.canEditPreferences ?? false);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    it('iletişim: aranabilir telefon, e-posta bağlantısı ve adres; hesap durumu: borç, ücret bekleyen, son muayene, sonraki randevu', () => {
        const el = render({
            balance: { state: 'ok', data: { outstandingAmount: 1250, currency: 'TRY' } as ClientBalanceVm },
            pendingCharges: {
                state: 'ok',
                data: pending([
                    { id: 'x', quantity: 2, suggestedUnitPrice: 100, currency: 'TRY' },
                    { id: 'y', quantity: 1, suggestedUnitPrice: null, currency: 'TRY' }
                ])
            },
            lastExamination: { state: 'ok', data: { id: 'e1', examinedAtUtc: '2026-10-10T08:00:00Z', petName: 'Pamuk' } as ExaminationListItemVm },
            nextAppointment: { state: 'ok', data: { id: 'a1', scheduledAtUtc: '2026-10-20T08:00:00Z', petName: 'Karabaş' } as AppointmentListItemVm }
        });

        expect(el.querySelector('[data-testid="client-phone"]')?.getAttribute('href')).toBe('tel:05321234567');
        expect(el.querySelector('[data-testid="client-phone"]')?.textContent).toContain('+90 532 123 45 67');
        expect(el.querySelector('[data-testid="client-email"]')?.getAttribute('href')).toBe('mailto:ali@example.com');
        expect(el.querySelector('[data-testid="client-address"]')?.textContent).toContain('Kadıköy');
        expect(el.querySelector('[data-testid="account-balance"]')?.textContent).toContain('1.250');
        expect(el.querySelector('[data-testid="account-pending-charges"]')?.textContent).toContain('2 işlem');
        expect(el.querySelector('[data-testid="pending-amount"]')?.textContent).toContain('200');
        expect(el.querySelector('[data-testid="pending-unpriced"]')?.textContent).toContain('1 kalem fiyat bekliyor');
        expect(el.querySelector('[data-testid="account-last-examination"] a')?.getAttribute('href')).toBe('/panel/examinations/e1');
        expect(el.querySelector('[data-testid="account-last-examination"]')?.textContent).toContain('Pamuk');
        expect(el.querySelector('[data-testid="account-next-appointment"]')?.textContent).toContain('Karabaş');
    });

    it('iletişim tercihi her zaman yazılır (yoksa "Yok"); hatırlatma açık/kapalı rozeti', () => {
        let el = render({});

        expect(el.querySelector('[data-testid="client-preferred-channel"]')?.textContent).toContain('Yok');
        expect(el.querySelector('[data-testid="client-reminders-opted-out"]')).toBeNull();
        expect(el.querySelector('[data-testid="client-reminders-on"]')?.textContent).toContain('Hatırlatmalar açık');

        TestBed.resetTestingModule();
        el = render({ client: { ...client, preferredContactChannel: 'WhatsApp', remindersOptedOut: true } });
        expect(el.querySelector('[data-testid="client-preferred-channel"]')?.textContent).toContain('WhatsApp');
        expect(el.querySelector('[data-testid="client-reminders-opted-out"]')?.textContent).toContain('hatırlatma istemiyor');
        expect(el.querySelector('[data-testid="client-reminders-on"]')).toBeNull();
    });

    describe('durum etiketleri ilgili yere götürür (2026-12-03)', () => {
        it('KVKK ve portal etiketi düğmedir; tıklanınca hedefi bildirir', () => {
            const el = render({ portalChip: 'Portal: davet gönderilmedi' });
            const kvkk = el.querySelector<HTMLButtonElement>('[data-testid="client-kvkk-chip"]')!;
            const portal = el.querySelector<HTMLButtonElement>('[data-testid="client-portal-chip"]')!;

            expect(kvkk.tagName).toBe('BUTTON');
            expect(portal.tagName).toBe('BUTTON');
            expect(portal.textContent).toContain('Portal: davet gönderilmedi');
            expect(kvkk.classList).toContain('cursor-pointer');

            kvkk.click();
            portal.click();

            expect(selected).toEqual(['kvkk', 'portal']);
        });

        it('düzenleme yetkisi varsa hatırlatma ve WhatsApp etiketi düzenleme formundaki alana bağlantıdır', () => {
            const el = render({ canEditPreferences: true });
            const reminders = el.querySelector<HTMLAnchorElement>('[data-testid="client-reminders-on"]')!;
            const whatsApp = el.querySelector<HTMLAnchorElement>('[data-testid^="client-whatsapp-consent"]')!;

            expect(reminders.tagName).toBe('A');
            expect(reminders.getAttribute('href')).toBe('/panel/clients/c1/edit?focus=remindersOptedOut');
            expect(whatsApp.tagName).toBe('A');
            expect(whatsApp.getAttribute('href')).toBe('/panel/clients/c1/edit?focus=whatsAppRemindersAllowed');
        });

        it('düzenleme yetkisi yoksa hatırlatma ve WhatsApp etiketi yalnız bilgidir', () => {
            const el = render({});

            expect(el.querySelector('[data-testid="client-reminders-on"]')?.tagName).toBe('SPAN');
            expect(el.querySelector('[data-testid^="client-whatsapp-consent"]')?.tagName).toBe('SPAN');
            expect(el.querySelector('[data-testid="client-portal-chip"]')).toBeNull();
        });
    });

    it('KVKK açık rıza: Yok iken "form alınmadı"; işaretliyken durum, tarih ve işaretleyen', () => {
        let el = render({});

        expect(el.querySelector('[data-testid="client-kvkk-status"]')?.textContent).toContain('Yok');
        expect(el.querySelector('[data-testid="client-kvkk"]')?.textContent).toContain('form alınmadı');
        expect(el.querySelector('[data-testid="client-kvkk-date"]')).toBeNull();

        TestBed.resetTestingModule();
        el = render({ client: { ...client, kvkkConsent: { status: 'Accepted', recordedOn: '2026-10-15', recordedByName: 'Ayşe Yılmaz', templateVersion: null, templateHash: null } } });
        expect(el.querySelector('[data-testid="client-kvkk-status"]')?.textContent).toContain('Kabul');
        expect(el.querySelector('[data-testid="client-kvkk-date"]')?.textContent).toContain('15.10.2026');
        expect(el.querySelector('[data-testid="client-kvkk-by"]')?.textContent).toContain('Ayşe Yılmaz');
        expect(el.querySelector('[data-testid="client-kvkk"]')?.textContent).not.toContain('form alınmadı');
    });

    it('KVKK metin sürümü (ADR-032): numara, varsayılan metin 0, bilinmeyen null; Yok iken gösterilmez', () => {
        const consent = (templateVersion: number | null, templateHash: string | null) => ({ ...client, kvkkConsent: { status: 'Accepted', recordedOn: '2026-10-15', recordedByName: null, templateVersion, templateHash } }) as ClientDetailVm;
        const hash = 'b'.repeat(64);

        let el = render({});

        expect(el.querySelector('[data-testid="client-kvkk-text-version"]')).toBeNull();

        TestBed.resetTestingModule();
        el = render({ client: consent(3, hash) });
        const version = el.querySelector('[data-testid="client-kvkk-text-version"]');

        expect(version?.textContent).toContain('metin sürümü: 3');
        expect(version?.getAttribute('title')).toBe(`Metin özeti (SHA-256): ${hash}`);

        TestBed.resetTestingModule();
        el = render({ client: consent(0, hash) });
        expect(el.querySelector('[data-testid="client-kvkk-text-version"]')?.textContent).toContain('metin sürümü: Varsayılan metin');

        TestBed.resetTestingModule();
        el = render({ client: consent(null, null) });
        const unknown = el.querySelector('[data-testid="client-kvkk-text-version"]');

        expect(unknown?.textContent).toContain('metin sürümü: Bilinmiyor');
        expect(unknown?.hasAttribute('title')).toBe(false);
    });

    it('sayfa tüm kalemleri içermiyorsa sayı totalItems, tutar "en az" ile gösterilir', () => {
        const el = render({ pendingCharges: { state: 'ok', data: pending([{ id: 'x', quantity: 1, suggestedUnitPrice: 40, currency: 'TRY' }], 250) } });

        expect(el.querySelector('[data-testid="account-pending-charges"]')?.textContent).toContain('250 işlem');
        expect(el.querySelector('[data-testid="pending-amount"]')?.textContent).toContain('en az');
    });

    it('telefon/e-posta/adres boşsa bağlantı çıkmaz; yetkisiz alanlar gösterilmez, kayıt yoksa "Yok", hata "alınamadı"', () => {
        const el = render({
            client: { ...client, phone: '—', email: '—', address: '—' },
            pendingCharges: { state: 'error' },
            lastExamination: { state: 'ok', data: null }
        });

        expect(el.querySelector('[data-testid="client-phone"]')).toBeNull();
        expect(el.querySelector('[data-testid="client-phone-missing"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="client-email"]')).toBeNull();
        expect(el.querySelector('[data-testid="client-address"]')).toBeNull();
        expect(el.querySelector('[data-testid="account-balance"]')).toBeNull();
        expect(el.querySelector('[data-testid="account-next-appointment"]')).toBeNull();
        expect(el.querySelector('[data-testid="account-pending-charges"]')?.textContent).toContain('alınamadı');
        expect(el.querySelector('[data-testid="account-last-examination"]')?.textContent).toContain('Yok');
    });
});
