import { mapClientDetailDtoToVm, mapClientKvkkConsentDtoToVm, mapClientKvkkConsentUpdateToApiBody, mapClientUpsertFormValueToCreateRequest, mapCreateClientToApiBody, mapQuickRegisterToApiBody } from './client.mapper';
import { parseClientContactChannel } from '@/app/entities/client/utils/client-contact-preference.utils';
import { kvkkConsentStatusLabel, parseKvkkConsentStatus } from '@/app/entities/client/utils/client-kvkk-consent.utils';

describe('client.mapper KVKK rıza (ADR-021)', () => {
    it('detay: durum, tarih, işaretleyen ve rowVersion okunur; eski yanıtta alan yoksa Yok', () => {
        const vm = mapClientDetailDtoToVm({
            id: 'c1',
            tenantId: 't1',
            kvkkConsentStatus: 'Accepted',
            kvkkConsentRecordedOn: '2026-10-15',
            kvkkConsentRecordedByName: ' Ayşe Yılmaz ',
            rowVersion: 'AAAAAAAAB9E='
        });

        expect(vm.kvkkConsent).toEqual({ status: 'Accepted', recordedOn: '2026-10-15', recordedByName: 'Ayşe Yılmaz', templateVersion: null, templateHash: null });
        expect(vm.rowVersion).toBe('AAAAAAAAB9E=');

        const old = mapClientDetailDtoToVm({ id: 'c2', tenantId: 't1' });

        expect(old.kvkkConsent).toEqual({ status: 'None', recordedOn: null, recordedByName: null, templateVersion: null, templateHash: null });
        expect(old.rowVersion).toBeNull();
    });

    it('Yok iken tarih ve işaretleyen yok sayılır; durum metin (harf duyarsız) veya sayı olabilir', () => {
        expect(mapClientKvkkConsentDtoToVm({ kvkkConsentStatus: 'None', kvkkConsentRecordedOn: '2026-10-15', kvkkConsentRecordedByName: 'X' }).kvkkConsent).toEqual({
            status: 'None',
            recordedOn: null,
            recordedByName: null,
            templateVersion: null,
            templateHash: null
        });
        expect(mapClientKvkkConsentDtoToVm({ kvkkConsentStatus: 'Declined', kvkkConsentRecordedOn: '2026-10-15', remindersOptedOut: true, rowVersion: 'rv2' }), 'PUT yanıtı Ret sonrası bayrağı taşır (ADR-025)').toEqual({
            kvkkConsent: { status: 'Declined', recordedOn: '2026-10-15', recordedByName: null, templateVersion: null, templateHash: null },
            remindersOptedOut: true,
            rowVersion: 'rv2'
        });
        expect(parseKvkkConsentStatus('declined')).toBe('Declined');
        expect(parseKvkkConsentStatus(1)).toBe('Accepted');
        expect(parseKvkkConsentStatus('Maybe')).toBe('None');
        expect([kvkkConsentStatusLabel('None'), kvkkConsentStatusLabel('Accepted'), kvkkConsentStatusLabel('Declined')]).toEqual(['Yok', 'Kabul', 'Ret']);
    });

    it('metin sürümü (ADR-032): Kabul/Ret iken sürüm ve tam özet okunur; Yok iken ve geçersiz sürümde boş', () => {
        const hash = 'a'.repeat(64);

        expect(mapClientKvkkConsentDtoToVm({ kvkkConsentStatus: 'Accepted', kvkkConsentTemplateVersion: 3, kvkkConsentTemplateHash: hash }).kvkkConsent).toEqual(expect.objectContaining({ templateVersion: 3, templateHash: hash }));
        expect(mapClientKvkkConsentDtoToVm({ kvkkConsentStatus: 'Declined', kvkkConsentTemplateVersion: 0, kvkkConsentTemplateHash: hash }).kvkkConsent.templateVersion, 'varsayılan metin 0 korunur').toBe(0);
        expect(mapClientKvkkConsentDtoToVm({ kvkkConsentStatus: 'None', kvkkConsentTemplateVersion: 3, kvkkConsentTemplateHash: hash }).kvkkConsent).toEqual(expect.objectContaining({ templateVersion: null, templateHash: null }));
        expect(mapClientKvkkConsentDtoToVm({ kvkkConsentStatus: 'Accepted', kvkkConsentTemplateVersion: -1 }).kvkkConsent.templateVersion).toBeNull();
    });

    it('gövde: tarih varsa gönderilir, boşsa sunucu bugünü kullanır; Yok iken tarih gönderilmez', () => {
        expect(mapClientKvkkConsentUpdateToApiBody({ status: 'Declined', recordedOn: '2026-10-01', rowVersion: 'rv' })).toEqual({
            status: 'Declined',
            recordedOn: '2026-10-01',
            rowVersion: 'rv'
        });
        expect(mapClientKvkkConsentUpdateToApiBody({ status: 'Accepted', recordedOn: '', rowVersion: 'rv' })).toEqual({ status: 'Accepted', rowVersion: 'rv' });
        expect(mapClientKvkkConsentUpdateToApiBody({ status: 'None', recordedOn: '2026-10-01', rowVersion: 'rv' })).toEqual({ status: 'None', rowVersion: 'rv' });
    });
});

describe('client.mapper iletişim tercihi (ADR-020 S5)', () => {
    it('detay: kanal ve hatırlatma bayrağı okunur; eski yanıtta alan yoksa tercih yok / hatırlatma açık', () => {
        const vm = mapClientDetailDtoToVm({ id: 'c1', tenantId: 't1', preferredContactChannel: 'WhatsApp', remindersOptedOut: true });

        expect([vm.preferredContactChannel, vm.remindersOptedOut]).toEqual(['WhatsApp', true]);
        const old = mapClientDetailDtoToVm({ id: 'c2', tenantId: 't1' });

        expect([old.preferredContactChannel, old.remindersOptedOut]).toEqual(['None', false]);
    });

    it('kanal büyük/küçük harf duyarsız; bilinmeyen değer tercih yok sayılır', () => {
        expect(parseClientContactChannel('sms')).toBe('Sms');
        expect(parseClientContactChannel('Fax')).toBe('None');
        expect(parseClientContactChannel(null)).toBe('None');
    });

    it('gövde: form değeri her zaman gönderilir (temizleme None / false); istekte alan yoksa gövdeye girmez (PUT değeri korur)', () => {
        const fromForm = mapClientUpsertFormValueToCreateRequest({
            fullName: ' Ali Veli ',
            phone: '',
            email: '',
            address: '',
            preferredContactChannel: 'None',
            remindersOptedOut: false,
            whatsAppRemindersAllowed: true,
            notes: ''
        });

        expect(mapCreateClientToApiBody(fromForm)).toEqual(
            expect.objectContaining({ fullName: 'Ali Veli', preferredContactChannel: 'None', remindersOptedOut: false, whatsAppRemindersAllowed: true })
        );

        const body = mapCreateClientToApiBody({ fullName: 'Ali Veli' });

        expect('preferredContactChannel' in body).toBe(false);
        expect('remindersOptedOut' in body).toBe(false);
        expect('whatsAppRemindersAllowed' in body).toBe(false);
    });

    it('WhatsApp izni (ADR-057 K7): detayda kaynak ve kişiyle okunur; eski yanıtta izinsiz sayılır', () => {
        const vm = mapClientDetailDtoToVm({
            id: 'c1',
            tenantId: 't1',
            whatsAppConsent: { allowed: true, changedAtUtc: '2026-12-01T09:00:00Z', changedByUserId: 'u1', changedByName: ' Ayşe ', source: 'BulkDeclaration' }
        });

        expect(vm.whatsAppConsent).toEqual({ allowed: true, changedAtUtc: '2026-12-01T09:00:00Z', changedByName: 'Ayşe', source: 'BulkDeclaration' });
        expect(mapClientDetailDtoToVm({ id: 'c1', tenantId: 't1' }).whatsAppConsent?.allowed).toBe(false);
    });

    it('hızlı kayıt: WhatsApp izni yalnız işaretliyse gövdeye girer', () => {
        const base = { fullName: 'Ali', phone: '0532 000 00 00', petName: 'Pamuk', speciesId: 's1' };

        expect(mapQuickRegisterToApiBody({ ...base, whatsAppRemindersAllowed: true }).whatsAppRemindersAllowed).toBe(true);
        expect('whatsAppRemindersAllowed' in mapQuickRegisterToApiBody({ ...base, whatsAppRemindersAllowed: false })).toBe(false);
    });
});

describe('client.mapper iç not (§2.1)', () => {
    const formValue = (notes: string) => ({ fullName: 'Ali Veli', phone: '', email: '', address: '', preferredContactChannel: 'None' as const, remindersOptedOut: false, whatsAppRemindersAllowed: false, notes });

    it('gövde: form notu kenarları kırpılarak gider; boşaltılan not "" (PUT temizler); istekte yoksa gövdeye girmez (dokunma)', () => {
        expect(mapCreateClientToApiBody(mapClientUpsertFormValueToCreateRequest(formValue('  Sabah arar.\nKedi çantayla gelir.  '))).notes).toBe('Sabah arar.\nKedi çantayla gelir.');
        expect(mapCreateClientToApiBody(mapClientUpsertFormValueToCreateRequest(formValue('   '))).notes).toBe('');
        expect('notes' in mapCreateClientToApiBody({ fullName: 'Ali Veli' })).toBe(false);
    });

    it('detay: not satır sonlarıyla okunur; boş ya da yoksa null', () => {
        expect(mapClientDetailDtoToVm({ id: 'c1', tenantId: 't1', notes: 'Satır 1\nSatır 2' }).notes).toBe('Satır 1\nSatır 2');
        expect(mapClientDetailDtoToVm({ id: 'c1', tenantId: 't1', notes: '  ' }).notes).toBeNull();
        expect(mapClientDetailDtoToVm({ id: 'c1', tenantId: 't1' }).notes).toBeNull();
    });
});
