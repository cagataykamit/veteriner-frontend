import { mapDocumentSignatoryDtoToVm, mapPetVaccinationCardDtoToVm, mapPrintHeaderDtoToVm } from './printout.mapper';

describe('printout.mapper', () => {
    it('başlık: adres, ilçe / il ve telefon tek satır; marka rengi yoksa tasarım yeşili', () => {
        const vm = mapPrintHeaderDtoToVm({ clinicId: 'c', name: 'Çınaraltı Veteriner Kliniği', address: 'Ihlamur Sok. No: 14/B', district: 'Çankaya', city: 'Ankara', phone: '0 (312) 000 24 24', accentColor: null, hasLogo: false }, null);

        expect(vm).toEqual({
            clinicName: 'Çınaraltı Veteriner Kliniği',
            infoLine: 'Ihlamur Sok. No: 14/B, Çankaya / Ankara · 0 (312) 000 24 24',
            phone: '0 (312) 000 24 24',
            accentColor: '#2f6f5e',
            logoUrl: null
        });
    });

    it('başlık: geçerli marka rengi ve logo adresi taşınır, eksik parçalar yazılmaz', () => {
        const vm = mapPrintHeaderDtoToVm({ clinicId: 'c', name: 'Pati', city: 'İzmir', accentColor: '#AA3355', hasLogo: true }, 'data:image/png;base64,AA');

        expect(vm.infoLine).toBe('İzmir');
        expect(vm.accentColor).toBe('#AA3355');
        expect(vm.logoUrl).toBe('data:image/png;base64,AA');
        expect(mapPrintHeaderDtoToVm({ clinicId: 'c', name: 'X', accentColor: 'red' }, null).accentColor).toBe('#2f6f5e');
    });

    it('imza: boş alanlar null; imza yoksa null', () => {
        expect(mapDocumentSignatoryDtoToVm({ userId: 'u', name: 'Deniz Arslan', title: ' ', diplomaNumber: '12345' })).toEqual({
            name: 'Deniz Arslan',
            title: null,
            diplomaNumber: '12345',
            chamberRegistrationNumber: null
        });
        expect(mapDocumentSignatoryDtoToVm(null)).toBeNull();
    });

    it('aşı kartı: sıralama sunucudan korunur, kimliksiz satır atılır', () => {
        const vm = mapPetVaccinationCardDtoToVm({
            petId: 'p',
            applied: [
                { id: 'a2', vaccineName: 'Kuduz', appliedAtUtc: '2026-12-06T08:00:00Z', lotNumber: 'RB1' },
                { id: '', vaccineName: 'Bozuk' }
            ],
            upcoming: [{ id: 'u1', vaccineName: 'Bronşin', dueAtUtc: '2026-12-20T08:00:00Z' }],
            signatory: null
        });

        expect(vm.applied.map((x) => x.id)).toEqual(['a2']);
        expect(vm.applied[0].lotNumber).toBe('RB1');
        expect(vm.upcoming[0]).toEqual({ id: 'u1', vaccineName: 'Bronşin', appliedAtUtc: null, dueAtUtc: '2026-12-20T08:00:00Z', lotNumber: null, route: null, site: null });
        expect(vm.signatory).toBeNull();
    });
});
