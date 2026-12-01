import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { VACCINE_DEFINITIONS_READ_CLAIM, VACCINATIONS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { VaccinationListItemVm } from '@/app/entities/vaccination/models/vaccination-vm.model';
import { VaccinationsService } from '@/app/entities/vaccination/services/vaccinations.service';
import { isRightAfterDetail, rowEditActions } from '@/app/shared/ui/row-action-button/row-action-button.testing';
import { VaccinationsListPageComponent } from './vaccinations-list-page.component';

const STATE_KEY = 'panel:vaccinations:listState';

describe('VaccinationsListPageComponent — karttan gelen süzgeç bağlantısı', () => {
    const setup = (query: Record<string, string>) => {
        const getVaccinations = vi
            .fn()
            .mockName('getVaccinations')
            .mockReturnValue(of({ items: [], page: 1, pageSize: 10, totalItems: 0, totalPages: 0 }));

        TestBed.configureTestingModule({
            imports: [VaccinationsListPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
                { provide: VaccinationsService, useValue: { getVaccinations } },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        const fixture = TestBed.createComponent(VaccinationsListPageComponent);

        fixture.detectChanges();

        return { getVaccinations, navigate, fixture, cmp: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
    };

    beforeEach(() => sessionStorage.removeItem(STATE_KEY));
    afterEach(() => sessionStorage.removeItem(STATE_KEY));

    it('status, tarih aralığı ve onlyReceivingCare API çağrısına gider, süzgeç çubuğunda etkin görünür ve adresten kaldırılır', () => {
        const { getVaccinations, navigate, cmp } = setup({ status: '0', fromDate: '2026-10-16', toDate: '2026-10-23', onlyReceivingCare: 'true' });
        const args = vi.mocked(getVaccinations).mock.lastCall![0];

        expect(args.status).toBe('0');
        expect(args.fromDate).toBe('2026-10-16');
        expect(args.toDate).toBe('2026-10-23');
        expect(args.onlyReceivingCare).toBe(true);
        expect(args.onlyOverdue).toBeUndefined();
        expect(cmp.isStatusActive()).toBe(true);
        expect(cmp.isFromDateActive()).toBe(true);
        expect(cmp.isToDateActive()).toBe(true);
        expect(cmp.isReceivingCareActive()).toBe(true);
        expect(navigate).toHaveBeenCalledWith(
            [],
            expect.objectContaining({
                queryParams: { status: null, fromDate: null, toDate: null, onlyReceivingCare: null, hbsStatus: null, overdue: null },
                replaceUrl: true
            })
        );
    });

    it('bağlantı süzgeçleri oturumdaki eski süzgeçlerin (arama, sayfa) yerine geçer ve oturuma yazılır', () => {
        sessionStorage.setItem(STATE_KEY, JSON.stringify({ search: 'eski', status: '1', fromDate: '2025-01-01', toDate: '2025-01-31', page: 3, pageSize: 20 }));

        const { getVaccinations } = setup({ status: '0', fromDate: '2026-10-16', onlyReceivingCare: 'true' });
        const args = vi.mocked(getVaccinations).mock.lastCall![0];

        expect(args.search).toBeUndefined();
        expect(args.toDate).toBeUndefined();
        expect(args.page).toBe(1);
        expect(JSON.parse(sessionStorage.getItem(STATE_KEY)!)).toEqual(expect.objectContaining({ status: '0', fromDate: '2026-10-16', onlyReceivingCare: true }));
    });

    it('süzgeç parametresi yoksa oturum durumu (yaşayanlar süzgeci dahil) korunur; Temizle süzgeci kaldırır', () => {
        sessionStorage.setItem(STATE_KEY, JSON.stringify({ search: '', status: '2', fromDate: '', toDate: '', page: 2, pageSize: 10, onlyReceivingCare: true }));

        const { getVaccinations, cmp } = setup({ status: 'x' });
        const args = vi.mocked(getVaccinations).mock.lastCall![0];

        expect(args.status).toBe('2');
        expect(args.onlyReceivingCare).toBe(true);
        expect(args.page).toBe(2);

        cmp.resetFilters();
        expect(vi.mocked(getVaccinations).mock.lastCall![0].onlyReceivingCare).toBeUndefined();
        expect(cmp.isReceivingCareActive()).toBe(false);
    });

    it('gecikmiş derin bağlantısı (overdue=true) önceliklidir', () => {
        const { getVaccinations } = setup({ overdue: 'true', fromDate: '2026-10-16' });
        const args = vi.mocked(getVaccinations).mock.lastCall![0];

        expect(args.onlyOverdue).toBe(true);
        expect(args.status).toBe('0');
        expect(args.fromDate).toBeUndefined();
    });

    it('gecikmiş bandı son 1 ay kuralını söyler (kural sunucuda, VaccinationDueRule)', () => {
        const { el } = setup({ overdue: 'true' });

        expect(el.querySelector('[role="status"]')?.textContent).toContain('son 1 ay içinde vadesi geçmiş');
    });

    it('1 aydan eski gecikmişler istenince gelir (overdueScope=All, ADR-028 eki: 1 ay yalnız uyarılarda)', () => {
        const { el, getVaccinations, fixture } = setup({ overdue: 'true' });

        expect(vi.mocked(getVaccinations).mock.lastCall![0].overdueScope).toBeUndefined();

        (el.querySelector('[data-testid="vaccinations-overdue-scope"]') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(vi.mocked(getVaccinations).mock.lastCall![0].overdueScope).toBe('All');
        expect(el.querySelector('[role="status"]')?.textContent).toContain('vadesi geçmiş bütün');
    });

    it('overdue=all bağlantısı bütün gecikmişleri açar', () => {
        const { getVaccinations } = setup({ overdue: 'all' });

        expect(vi.mocked(getVaccinations).mock.lastCall![0].overdueScope).toBe('All');
    });
});

/** ADR-026 madde 6: Düzenle, detay sayfasındaki Düzenle ile aynı yetki ve salt okunur koşuluyla satırda Detay'ın yanındadır. */
describe('VaccinationsListPageComponent — satırda Düzenle', () => {
    const vac: VaccinationListItemVm = {
        id: 'v1',
        appliedAtUtc: '2026-10-10T07:00:00Z',
        dueAtUtc: null,
        vaccineName: 'Kuduz',
        petId: 'p1',
        petName: 'Pamuk',
        clientId: 'c1',
        clientName: 'Ali Veli',
        status: 1,
        notes: '',
        administrationId: null,
        hbsStatus: 'Entered'
    };

    const create = (claims: string[], mutationBlocked = false): HTMLElement => {
        TestBed.configureTestingModule({
            imports: [VaccinationsListPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: VaccinationsService, useValue: { getVaccinations: () => of({ items: [vac], page: 1, pageSize: 10, totalItems: 1, totalPages: 1 }) } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => mutationBlocked } }
            ]
        });
        const fixture = TestBed.createComponent(VaccinationsListPageComponent);

        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    beforeEach(() => sessionStorage.removeItem(STATE_KEY));
    afterEach(() => sessionStorage.removeItem(STATE_KEY));

    /** Düzenleme rotası aşı kataloğunu da okur; rota koruması VaccineDefinitions.Read ister. */
    const EDIT_CLAIMS = [VACCINATIONS_UPDATE_CLAIM, VACCINE_DEFINITIONS_READ_CLAIM];

    it("Vaccinations.Update ve VaccineDefinitions.Read varsa tabloda Detay'dan hemen sonra düzenleme sayfasına gider", () => {
        const edits = rowEditActions(create(EDIT_CLAIMS));

        expect(edits.length, 'tablo; telefonda eylem satır açılınca').toBe(1);

        for (const edit of edits) {
            expect(edit.getAttribute('href')).toBe('/panel/vaccinations/v1/edit');
            expect(isRightAfterDetail(edit)).toBe(true);
        }
    });

    it('yetki yoksa ya da yalnız Vaccinations.Update varsa (rota yetkiniz yok ekranı verir) Düzenle görünmez; salt okunur kiracıda pasiftir', () => {
        expect(rowEditActions(create([])).length).toBe(0);

        TestBed.resetTestingModule();
        expect(rowEditActions(create([VACCINATIONS_UPDATE_CLAIM])).length).toBe(0);

        TestBed.resetTestingModule();
        const readOnly = rowEditActions(create(EDIT_CLAIMS, true));

        expect(readOnly.length).toBe(1);
        expect(readOnly.every((e) => e.tagName === 'BUTTON' && e.getAttribute('aria-disabled') === 'true')).toBe(true);
    });
});
