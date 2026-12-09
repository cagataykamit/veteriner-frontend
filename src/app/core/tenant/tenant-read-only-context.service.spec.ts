import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { mapTenantAccessStateDtoToVm } from '@/app/core/tenant/data/tenant-access-state.mapper';
import type { TenantAccessStateVm } from '@/app/core/tenant/models/tenant-access-state-vm.model';
import { TenantAccessService } from '@/app/core/tenant/tenant-access.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { SubscriptionSummaryVm } from '@/app/entities/subscription/models/subscription-vm.model';

const stateFor = (planCode: string, portal: boolean): TenantAccessStateVm =>
    mapTenantAccessStateDtoToVm({
        tenantId: 't1',
        isReadOnly: false,
        planCode,
        planFeatures: [
            { feature: 'OwnerPortal', isEnabled: portal, requiredPlanCode: 'Pro' },
            { feature: 'MultiClinic', isEnabled: false, requiredPlanCode: 'Premium' }
        ]
    });

const jwtWithTenant = (): string => `x.${btoa(JSON.stringify({ tenant_id: 't1' }))}.y`;

describe('TenantReadOnlyContextService paket özellikleri (TIER-001)', () => {
    let getState: ReturnType<typeof vi.fn>;
    let service: TenantReadOnlyContextService;

    beforeEach(() => {
        getState = vi.fn().mockReturnValue(of(stateFor('Basic', false)));
        TestBed.configureTestingModule({
            providers: [
                { provide: TenantAccessService, useValue: { getTenantAccessState: getState } },
                {
                    provide: AuthService,
                    useValue: { isAuthenticated: () => true, hasSelectedClinic: () => true, getAccessToken: jwtWithTenant, getClinicId: () => 'k1', hasOperationClaim: () => false }
                }
            ]
        });
        service = TestBed.inject(TenantReadOnlyContextService);
    });

    it('durum yüklenmeden kilit gösterilmez', () => {
        expect(service.lockedPlanFeature('OwnerPortal')).toBeNull();
    });

    it('kapalı özelliğin gereken paketini verir, açık özellikte null döner', () => {
        getState.mockReturnValue(of(stateFor('Pro', true)));
        service.loadForPanel();

        expect(service.lockedPlanFeature('OwnerPortal')).toBeNull();
        expect(service.lockedPlanFeature('MultiClinic')?.requiredPlanCode).toBe('Premium');
    });

    it('özette paket değiştiyse özellikleri yeniden okur, aynıysa okumaz', () => {
        service.loadForPanel();
        expect(service.lockedPlanFeature('OwnerPortal')).not.toBeNull();
        expect(getState).toHaveBeenCalledTimes(1);

        service.applySummary({ planCode: 'basic', canManageSubscription: true } as SubscriptionSummaryVm);
        expect(getState).toHaveBeenCalledTimes(1);

        getState.mockReturnValue(of(stateFor('Pro', true)));
        service.applySummary({ planCode: 'Pro', canManageSubscription: true } as SubscriptionSummaryVm);

        expect(getState).toHaveBeenCalledTimes(2);
        expect(service.lockedPlanFeature('OwnerPortal')).toBeNull();
    });

    it('ödeme şalteri (§7) access-state yanıtından bilinir; özet yüklenince özet geçerlidir', () => {
        expect(service.paymentsComingSoon()).toBe(false);

        getState.mockReturnValue(of(mapTenantAccessStateDtoToVm({ tenantId: 't1', isReadOnly: true, planCode: 'Basic', paymentsEnabled: false })));
        service.loadForPanel();
        expect(service.paymentsComingSoon()).toBe(true);

        service.applySummary({ planCode: 'Basic', canManageSubscription: true, paymentsEnabled: true } as SubscriptionSummaryVm);
        expect(service.paymentsComingSoon()).toBe(false);

        service.applySummary({ planCode: 'Basic', canManageSubscription: true, paymentsEnabled: false } as SubscriptionSummaryVm);
        expect(service.paymentsComingSoon()).toBe(true);
    });

    it('paket bilgisi gelene kadar pakete bağlı istek beklenir; gelince yalnız açık özellikte gönderilir', () => {
        const pending = new Subject<TenantAccessStateVm>();

        getState.mockReturnValue(pending);
        service.loadForPanel();
        expect(service.planFeatureReady('OwnerPortal')).toBe(false);
        expect(service.planFeatureReady('MultiClinic')).toBe(false);

        pending.next(stateFor('Pro', true));
        pending.complete();
        expect(service.planFeatureReady('OwnerPortal')).toBe(true);
        expect(service.planFeatureReady('MultiClinic')).toBe(false);
    });

    it('paket bilgisi alınamazsa istek engellenmez (karar sunucuda)', () => {
        getState.mockReturnValue(throwError(() => new Error('ağ')));
        service.loadForPanel();

        expect(service.lockedPlanFeature('MultiClinic')).toBeNull();
        expect(service.planFeatureReady('MultiClinic')).toBe(true);
    });

    it('eski yanıtta ödeme alanı yoksa ödeme açık sayılır', () => {
        expect(mapTenantAccessStateDtoToVm({ tenantId: 't1' }).paymentsEnabled).toBe(true);
        expect(mapTenantAccessStateDtoToVm({ tenantId: 't1', paymentsEnabled: false }).paymentsEnabled).toBe(false);
    });

    it('eski yanıtta özellik alanı yoksa kilit yok sayılır', () => {
        expect(mapTenantAccessStateDtoToVm({ tenantId: 't1', isReadOnly: false }).planFeatures).toEqual([]);
    });
});
