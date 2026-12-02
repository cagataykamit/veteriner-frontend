import type { MockedObject } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ExampleClinicDataCountsDto } from '@/app/entities/example-clinic/models/example-clinic-api.model';
import { ExampleClinicService } from '@/app/entities/example-clinic/services/example-clinic.service';
import { ExampleClinicStatusStore } from './example-clinic-status.store';

const COUNTS = { clients: 12, pets: 20 } as ExampleClinicDataCountsDto;
const tokenFor = (tenantId: string) => `e30.${btoa(JSON.stringify({ tenant_id: tenantId }))}.x`;

describe('ExampleClinicStatusStore (örnek veri durumu, bir kez yüklenir)', () => {
    let service: MockedObject<ExampleClinicService>;
    let token: ReturnType<typeof signal<string | null>>;
    let canManage: boolean;
    let platformOnly: boolean;

    const create = () => {
        service = { getStatus: vi.fn().mockName('ExampleClinicService.getStatus').mockReturnValue(of({ hasExampleData: true, counts: COUNTS })) } as unknown as MockedObject<ExampleClinicService>;
        TestBed.configureTestingModule({
            providers: [
                { provide: ExampleClinicService, useValue: service },
                { provide: AuthService, useValue: { getAccessToken: () => token(), hasOperationClaim: () => canManage, isPlatformOnlySession: () => platformOnly } }
            ]
        });

        return TestBed.inject(ExampleClinicStatusStore);
    };

    beforeEach(() => {
        token = signal<string | null>(tokenFor('t1'));
        canManage = true;
        platformOnly = false;
    });

    it('aynı kiracı için durumu bir kez okur', () => {
        const store = create();

        store.ensureLoaded();
        store.ensureLoaded();
        store.ensureLoaded();

        expect(service.getStatus).toHaveBeenCalledTimes(1);
        expect(store.exampleData()).toEqual(COUNTS);
    });

    it('kiracı değişince yeniden okur', () => {
        const store = create();

        store.ensureLoaded();
        token.set(tokenFor('t2'));
        store.ensureLoaded();

        expect(service.getStatus).toHaveBeenCalledTimes(2);
    });

    it('Subscriptions.Manage yoksa ya da kliniksiz platform oturumunda istek atmaz', () => {
        canManage = false;
        const store = create();

        store.ensureLoaded();
        expect(service.getStatus).not.toHaveBeenCalled();
        expect(store.exampleData()).toBeNull();

        TestBed.resetTestingModule();
        canManage = true;
        platformOnly = true;
        const platform = create();

        platform.ensureLoaded();
        expect(service.getStatus).not.toHaveBeenCalled();
    });

    it('temizlik sonrası örnek veri yok sayılır', () => {
        const store = create();

        store.ensureLoaded();
        store.markCleared();

        expect(store.exampleData()).toBeNull();
    });
});
