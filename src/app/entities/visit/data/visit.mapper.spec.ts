import {
    mapCorrectVisitToApiBody,
    mapCreateVisitToApiBody,
    mapOpenItemVisitsDtoToVm,
    mapPreparationToApiBody,
    mapTodayDtoToVm,
    mapVeterinarianDtoToVm,
    mapVisitCreateResultDtoToVm,
    mapVisitDtoToVm,
    todayQueryToHttpParams
} from '@/app/entities/visit/data/visit.mapper';
import type { TodayItemDto, VisitDto } from '@/app/entities/visit/models/visit-api.model';

const visitDto = (over: Partial<VisitDto> = {}): VisitDto => ({
    id: 'v1',
    clinicId: 'c1',
    petId: 'p1',
    appointmentId: null,
    responsibleVeterinarianUserId: null,
    responsibleVeterinarianName: null,
    arrivedAtUtc: '2026-10-10T07:00:00Z',
    careStatus: 'Waiting',
    isVoided: false,
    isUrgent: false,
    ...over
});

const itemDto = (over: Partial<TodayItemDto> = {}): TodayItemDto => ({
    visitId: 'v1',
    appointmentId: null,
    petId: 'p1',
    petName: 'Pamuk',
    speciesName: 'Kedi',
    clientId: 'cl1',
    clientName: 'Ali Veli',
    clientPhone: '5551112233',
    arrivedAtUtc: '2026-10-10T07:00:00Z',
    careStatus: 'Waiting',
    isCarriedOver: false,
    ...over
});

describe('visit mapper — okuma', () => {
    it('create yanıtında created bayrağını korur ve Visit i eşler', () => {
        const vm = mapVisitCreateResultDtoToVm({ created: false, visit: visitDto({ appointmentId: ' a1 ', responsibleVeterinarianName: 'Dr. Ayşe' }) });

        expect(vm.created).toBe(false);
        expect(vm.visit.appointmentId).toBe('a1');
        expect(vm.visit.responsibleVeterinarianName).toBe('Dr. Ayşe');
        expect(vm.visit.careStatus).toBe('Waiting');
    });

    it('Bugün satırı: randevulu Visit için anahtar visitId; Visit siz planlı satır için appointmentId', () => {
        const vm = mapTodayDtoToVm({
            date: '2026-10-10',
            clinicId: 'c1',
            generatedAtUtc: '2026-10-10T08:00:00Z',
            items: [itemDto({ visitId: 'v1', appointmentId: 'a1' }), itemDto({ visitId: null, appointmentId: 'a2', careStatus: null, appointmentStatus: 'Scheduled', arrivedAtUtc: null })]
        });

        expect(vm.items.map((i) => i.key)).toEqual(['v1', 'a2']);
        expect(vm.items[1].visitId).toBeNull();
        expect(vm.items[1].careStatus).toBeNull();
        expect(vm.items[1].appointmentStatus).toBe('Scheduled');
    });

    it('boş ad ve hekim alanlarını güvenli varsayılana çevirir', () => {
        const [item] = mapTodayDtoToVm({
            date: 'd',
            clinicId: 'c',
            generatedAtUtc: 'g',
            items: [itemDto({ petName: ' ', clientName: null, clientPhone: '', responsibleVeterinarianName: undefined })]
        }).items;

        expect(item.petName).toBe('—');
        expect(item.clientName).toBe('—');
        expect(item.clientPhone).toBeNull();
        expect(item.responsibleVeterinarianName).toBeNull();
    });

    it('yatış göstergesi ve tutar alanları eşlenir; tutar yoksa null (yetkisiz), 0 ile karışmaz', () => {
        const [full, missing, zero] = mapTodayDtoToVm({
            date: 'd',
            clinicId: 'c',
            generatedAtUtc: 'g',
            items: [
                itemDto({ hasActiveHospitalization: true, chargedAmount: 1000, allocatedAmount: 400, outstandingAmount: 600, clientOutstandingAmount: 900 }),
                itemDto({}),
                itemDto({ chargedAmount: 0, allocatedAmount: 0, outstandingAmount: 0, clientOutstandingAmount: 0 })
            ]
        }).items;

        expect(full.hasActiveHospitalization).toBe(true);
        expect(full.careStatus).toBe('Waiting');
        expect([full.chargedAmount, full.allocatedAmount, full.outstandingAmount, full.clientOutstandingAmount]).toEqual([1000, 400, 600, 900]);
        expect(missing.hasActiveHospitalization).toBe(false);
        expect([missing.chargedAmount, missing.allocatedAmount, missing.outstandingAmount, missing.clientOutstandingAmount]).toEqual([null, null, null, null]);
        expect([zero.chargedAmount, zero.clientOutstandingAmount]).toEqual([0, 0]);
    });

    it('pendingChargeCount eşlenir; yoksa null (yetki yok / planlı satır), 0 ile karışmaz', () => {
        const [two, missing, zero] = mapTodayDtoToVm({
            date: 'd',
            clinicId: 'c',
            generatedAtUtc: 'g',
            items: [itemDto({ pendingChargeCount: 2 }), itemDto({}), itemDto({ pendingChargeCount: 0 })]
        }).items;

        expect([two.pendingChargeCount, missing.pendingChargeCount, zero.pendingChargeCount]).toEqual([2, null, 0]);
    });

    it('açık iş alanları eşlenir; yoksa null (yetki yok / planlı satır), 0 ile karışmaz', () => {
        const [full, missing, zero] = mapTodayDtoToVm({
            date: 'd',
            clinicId: 'c',
            generatedAtUtc: 'g',
            items: [itemDto({ chargeIndicator: 'ChargeMissing', chargeableWorkCount: 2, awaitingLabCount: 1 }), itemDto({}), itemDto({ chargeIndicator: 'Paid', chargeableWorkCount: 0, awaitingLabCount: 0 })]
        }).items;

        expect([full.chargeIndicator, full.chargeableWorkCount, full.awaitingLabCount]).toEqual(['ChargeMissing', 2, 1]);
        expect([missing.chargeIndicator, missing.chargeableWorkCount, missing.awaitingLabCount]).toEqual([null, null, null]);
        expect([zero.chargeIndicator, zero.chargeableWorkCount, zero.awaitingLabCount]).toEqual(['Paid', 0, 0]);
    });

    it('openItems özeti eşlenir; alan alan null korunur, özet yoksa null', () => {
        const base = { date: 'd', clinicId: 'c', generatedAtUtc: 'g', items: [] };

        expect(mapTodayDtoToVm(base).openItems).toBeNull();
        expect(mapTodayDtoToVm({ ...base, openItems: null }).openItems).toBeNull();
        expect(
            mapTodayDtoToVm({
                ...base,
                openItems: { unchargedVisitCount: 3, outstandingVisitCount: 2, outstandingAmount: 750.5, awaitingLabCount: null, incompleteVisitCount: 1, hbsNotEnteredVaccinationCount: 2 }
            }).openItems
        ).toEqual({
            unchargedVisitCount: 3,
            outstandingVisitCount: 2,
            outstandingAmount: 750.5,
            awaitingLabCount: null,
            incompleteVisitCount: 1,
            hbsNotEnteredPrescriptionCount: null,
            hbsNotEnteredVaccinationCount: 2,
            pendingChargeItemCount: null,
            overdueAppointmentCount: null,
            dueFollowUpCount: null
        });
    });

    it('aktif yatışlar eşlenir; alan yoksa boş liste, boş ad — olur, planlı taburcu yoksa null', () => {
        const base = { date: 'd', clinicId: 'c', generatedAtUtc: 'g', items: [] };

        expect(mapTodayDtoToVm(base).activeHospitalizations).toEqual([]);
        expect(mapTodayDtoToVm({ ...base, activeHospitalizations: null }).activeHospitalizations).toEqual([]);
        const [full, bare] = mapTodayDtoToVm({
            ...base,
            activeHospitalizations: [
                { hospitalizationId: 'h1', petId: 'p1', petName: ' Pamuk ', clientName: 'Ali Veli', admittedAtUtc: '2026-10-08T09:00:00Z', plannedDischargeAtUtc: '2026-10-12T09:00:00Z' },
                { hospitalizationId: 'h2', petId: 'p2', petName: ' ', clientName: null, admittedAtUtc: '2026-10-09T09:00:00Z' }
            ]
        }).activeHospitalizations;

        expect(full).toEqual({ hospitalizationId: 'h1', petId: 'p1', petName: 'Pamuk', clientName: 'Ali Veli', admittedAtUtc: '2026-10-08T09:00:00Z', plannedDischargeAtUtc: '2026-10-12T09:00:00Z' });
        expect([bare.petName, bare.clientName, bare.plannedDischargeAtUtc]).toEqual(['—', '—', null]);
    });

    it('geliş hazırlığı: Visit ve Bugün satırı nedeni, şablonu ve randevu nedenini taşır; boş/eksik alan null', () => {
        expect(mapVisitDtoToVm(visitDto({ arrivalReason: ' Kulak kaşıntısı ', preparedExaminationTemplateId: 't1' }))).toMatchObject({
            arrivalReason: 'Kulak kaşıntısı',
            preparedExaminationTemplateId: 't1'
        });
        expect(mapVisitDtoToVm(visitDto())).toMatchObject({ arrivalReason: null, preparedExaminationTemplateId: null });

        const [prepared, planned] = mapTodayDtoToVm({
            date: 'd',
            clinicId: 'c',
            generatedAtUtc: 'g',
            items: [
                itemDto({ appointmentReasonName: 'Aşı', arrivalReason: 'Karma aşı + kontrol', preparedExaminationTemplateId: 't1', preparedExaminationTemplateName: ' Karma aşı ' }),
                itemDto({ visitId: null, appointmentId: 'a2', careStatus: null, appointmentReasonName: ' ', arrivalReason: null })
            ]
        }).items;

        expect([prepared.appointmentReasonName, prepared.arrivalReason, prepared.preparedExaminationTemplateId, prepared.preparedExaminationTemplateName]).toEqual(['Aşı', 'Karma aşı + kontrol', 't1', 'Karma aşı']);
        expect([planned.appointmentReasonName, planned.arrivalReason, planned.preparedExaminationTemplateId, planned.preparedExaminationTemplateName]).toEqual([null, null, null, null]);
    });

    it('sahip onayını (TIER-019) taşır; alan yoksa null', () => {
        const [confirmed, missing] = mapTodayDtoToVm({
            date: 'd',
            clinicId: 'c',
            generatedAtUtc: 'g',
            items: [itemDto({ visitId: null, appointmentId: 'a1', ownerConfirmedAtUtc: '2026-11-08T09:00:00Z' }), itemDto()]
        }).items;

        expect(confirmed.ownerConfirmedAtUtc).toBe('2026-11-08T09:00:00Z');
        expect(missing.ownerConfirmedAtUtc).toBeNull();
    });

    it('hekim adı yoksa — gösterir', () => {
        expect(mapVeterinarianDtoToVm({ userId: 'u1', name: null })).toEqual({ userId: 'u1', name: '—' });
    });

    it('Bugün sorgusu klinik varsa clinicId gönderir, yoksa göndermez', () => {
        expect(todayQueryToHttpParams('c1').get('clinicId')).toBe('c1');
        expect(todayQueryToHttpParams(null).keys().length).toBe(0);
    });
});

describe('visit mapper — yazma gövdeleri', () => {
    it('randevulu geliş: yalnızca appointmentId; hekim seçilmediyse alan hiç gitmez', () => {
        expect(mapCreateVisitToApiBody({ appointmentId: 'a1', responsibleVeterinarianUserId: '' })).toEqual({ appointmentId: 'a1' });
        expect(mapCreateVisitToApiBody({ appointmentId: 'a1', responsibleVeterinarianUserId: null })).toEqual({ appointmentId: 'a1' });
    });

    it('geliş hazırlığı: neden kırpılır, boş neden ve şablon gövdeye girmez', () => {
        expect(mapCreateVisitToApiBody({ appointmentId: 'a1', arrivalReason: '  Aşı  ', preparedExaminationTemplateId: 't1' })).toEqual({
            appointmentId: 'a1',
            arrivalReason: 'Aşı',
            preparedExaminationTemplateId: 't1'
        });
        expect(mapCreateVisitToApiBody({ appointmentId: 'a1', arrivalReason: '   ', preparedExaminationTemplateId: null })).toEqual({ appointmentId: 'a1' });
    });

    it('hazırlık düzenleme tam yazımdır: boş alan null olarak gider (temizler)', () => {
        expect(mapPreparationToApiBody({ arrivalReason: ' Kulak ', preparedExaminationTemplateId: 't1' })).toEqual({ arrivalReason: 'Kulak', preparedExaminationTemplateId: 't1' });
        expect(mapPreparationToApiBody({ arrivalReason: '  ', preparedExaminationTemplateId: '' })).toEqual({ arrivalReason: null, preparedExaminationTemplateId: null });
    });

    it('randevusuz geliş: petId + clinicId + seçilen hekim', () => {
        expect(mapCreateVisitToApiBody({ petId: ' p1 ', clinicId: 'c1', responsibleVeterinarianUserId: 'u1' })).toEqual({
            petId: 'p1',
            clinicId: 'c1',
            responsibleVeterinarianUserId: 'u1'
        });
    });

    it('düzeltme: durum hedefi ve yanlış geliş birbirini dışlar; gerekçe kırpılır', () => {
        expect(mapCorrectVisitToApiBody({ action: 'Waiting', reason: '  Yanlış tıklandı  ' })).toEqual({
            reason: 'Yanlış tıklandı',
            targetCareStatus: 'Waiting',
            markAsMistaken: false
        });
        expect(mapCorrectVisitToApiBody({ action: 'Mistaken', reason: 'Başka hasta' })).toEqual({
            reason: 'Başka hasta',
            targetCareStatus: null,
            markAsMistaken: true
        });
    });
});

describe('visit mapper — petAlerts', () => {
    it('Bugün satırı hasta uyarılarını taşır; yoksa boş uyarı', () => {
        const [withAlerts, without] = mapTodayDtoToVm({
            date: 'd',
            clinicId: 'c',
            generatedAtUtc: 'g',
            items: [itemDto({ petAlerts: { flags: ['Aggressive'], note: 'Isırır' } }), itemDto({ visitId: 'v2' })]
        }).items;

        expect(withAlerts.petAlerts).toEqual({ flags: ['Aggressive'], note: 'Isırır' });
        expect(without.petAlerts).toEqual({ flags: [], note: null });
    });
});

describe('visit mapper — açık iş listesi', () => {
    it('satırları eşler; boş ad tire olur, eksik muayene ve işlem sayısı null kalır (0 ile karışmaz)', () => {
        const vm = mapOpenItemVisitsDtoToVm({
            kind: 'Uncharged',
            totalCount: 4,
            items: [
                {
                    visitId: 'v1',
                    arrivedAtUtc: '2026-10-08T07:00:00Z',
                    careStatus: 'InProgress',
                    petId: 'p1',
                    petName: ' ',
                    clientId: 'cl1',
                    clientName: 'Ali',
                    responsibleVeterinarianName: '  ',
                    latestExaminationId: 'ex1',
                    chargeableWorkCount: 0
                },
                { visitId: 'v2', arrivedAtUtc: '2026-10-09T07:00:00Z', careStatus: 'Waiting', petId: 'p2', petName: 'Boncuk', clientId: 'cl2', clientName: 'Ayşe' }
            ]
        });

        expect(vm.kind).toBe('Uncharged');
        expect(vm.totalCount).toBe(4);
        expect(vm.items[0]).toEqual({
            visitId: 'v1',
            arrivedAtUtc: '2026-10-08T07:00:00Z',
            careStatus: 'InProgress',
            petId: 'p1',
            petName: '—',
            clientId: 'cl1',
            clientName: 'Ali',
            responsibleVeterinarianName: null,
            latestExaminationId: 'ex1',
            chargeableWorkCount: 0
        });
        expect([vm.items[1].latestExaminationId, vm.items[1].chargeableWorkCount, vm.items[1].responsibleVeterinarianName]).toEqual([null, null, null]);
    });

    it('items yoksa boş liste', () => {
        expect(mapOpenItemVisitsDtoToVm({ kind: 'Incomplete', totalCount: 0, items: null }).items).toEqual([]);
    });
});
