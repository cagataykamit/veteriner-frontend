import type { MockedObject } from 'vitest';
import { HttpParams } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { AuthService } from '@/app/core/auth/auth.service';
import type { TenantPlanFeatureVm } from '@/app/core/tenant/models/tenant-access-state-vm.model';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { CashRegisterDto } from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegisterSelectComponent } from './cash-register-select.component';

const main: CashRegisterDto = { id: 'r-main', clinicId: 'k1', code: 'ANA', name: 'Ana kasa', isMain: true, isActive: true, kind: 'Cash', isDefault: false };
const drawer: CashRegisterDto = { id: 'r2', clinicId: 'k1', code: 'K2', name: 'Arka kasa', isMain: false, isActive: true, kind: 'Cash', isDefault: false };
const pos: CashRegisterDto = { id: 'p1', clinicId: 'k1', code: 'POS1', name: 'Banka POS', isMain: false, isActive: true, kind: 'Pos', isDefault: true };
const bank: CashRegisterDto = { id: 'b1', clinicId: 'k1', code: 'BNK1', name: 'Vadesiz', isMain: false, isActive: true, kind: 'Bank', isDefault: false };
const bankDefault: CashRegisterDto = { id: 'b2', clinicId: 'k1', code: 'BNK2', name: 'Ticari', isMain: false, isActive: true, kind: 'Bank', isDefault: true };

describe('CashRegisterSelectComponent', () => {
    let api: MockedObject<ApiClient>;
    let claims: Set<string>;
    let registers: CashRegisterDto[];
    const locked = signal<TenantPlanFeatureVm | null>(null);

    function create(method = 'cash'): ComponentFixture<CashRegisterSelectComponent> {
        const fixture = TestBed.createComponent(CashRegisterSelectComponent);

        fixture.componentRef.setInput('clinicId', 'k1');
        fixture.componentRef.setInput('method', method);
        fixture.detectChanges();

        return fixture;
    }

    const select = (f: ComponentFixture<CashRegisterSelectComponent>) => (f.nativeElement as HTMLElement).querySelector('[data-testid="cash-register-select"]');

    beforeEach(() => {
        claims = new Set(['CashRegisters.Read']);
        registers = [main, drawer, bank, bankDefault, pos];
        locked.set(null);
        api = { get: vi.fn().mockName('ApiClient.get') } as unknown as MockedObject<ApiClient>;
        api.get.mockImplementation((() => of(registers)) as never);
        TestBed.configureTestingModule({
            providers: [
                { provide: ApiClient, useValue: api },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.has(c) } },
                { provide: TenantReadOnlyContextService, useValue: { lockedPlanFeature: () => locked() } }
            ]
        });
    });

    it('nakitte yalnız nakit kasaları listeler, birden fazlaysa görünür ve Ana kasayı seçer', () => {
        const f = create();
        const [path, params] = api.get.mock.calls[0] as [string, HttpParams];

        expect(path).toBe('/api/v1/cash-registers');
        expect(params.get('clinicId')).toBe('k1');
        expect(select(f)).not.toBeNull();
        expect(f.componentInstance.options().map((r) => r.id)).toEqual(['r-main', 'r2']);
        expect(f.componentInstance.value()).toBe('r-main');
        expect((f.nativeElement as HTMLElement).textContent).toContain('Nakit bu kasaya girer.');
    });

    it('kartta POS, havalede banka hesaplarını listeler ve türün varsayılanını seçer (M3)', () => {
        const f = create('Card');

        expect(f.componentInstance.options().map((r) => r.id)).toEqual(['p1']);
        expect(f.componentInstance.value()).toBe('p1');
        expect((f.nativeElement as HTMLElement).textContent).toContain('POS hesabı');

        f.componentRef.setInput('method', 'transfer');
        f.detectChanges();
        expect(f.componentInstance.options().map((r) => r.id)).toEqual(['b1', 'b2']);
        expect(f.componentInstance.value()).toBe('b2');
        expect((f.nativeElement as HTMLElement).textContent).toContain('Havale bu banka hesabına yazılır.');
    });

    it('iade ve giderde açıklama çıkışı söyler', () => {
        const f = create('card');

        f.componentRef.setInput('outgoing', true);
        f.detectChanges();
        expect((f.nativeElement as HTMLElement).textContent).toContain('Tutar bu POS hesabından çıkar.');
    });

    it('varsayılan hesap yoksa kart/havale hesapsız önerilir', () => {
        registers = [main, bank];
        const f = create('transfer');

        expect(select(f)).not.toBeNull();
        expect(f.componentInstance.value()).toBeNull();
    });

    it('türün hesabı yoksa ya da tek nakit kasada sorulmaz; değer boştur', () => {
        registers = [main];
        const cash = create();

        expect(select(cash)).toBeNull();
        expect(cash.componentInstance.value()).toBeNull();

        const card = create('card');

        expect(select(card)).toBeNull();
        expect(card.componentInstance.value()).toBeNull();
        expect((card.nativeElement as HTMLElement).className).toContain('hidden');
    });

    it('Temel pakette ya da izin yokken kasa listesi okunmaz', () => {
        locked.set({ feature: 'CashManagement', isEnabled: false, requiredPlanCode: 'Pro' });
        expect(select(create())).toBeNull();
        expect(api.get).not.toHaveBeenCalled();
    });
});
