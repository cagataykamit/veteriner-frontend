import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ExampleClinicDataCountsDto } from '@/app/entities/example-clinic/models/example-clinic-api.model';
import { ExampleClinicService } from '@/app/entities/example-clinic/services/example-clinic.service';
import { AppExampleClinicBadge } from './app-example-clinic-badge.component';

const COUNTS = { clients: 12, pets: 20, productsDeactivated: 0, otherRecords: 0 } as ExampleClinicDataCountsDto;
const TOKEN = `e30.${btoa(JSON.stringify({ tenant_id: 't1' }))}.x`;

describe('AppExampleClinicBadge (üst çubuk "Örnek veri" rozeti)', () => {
    let service: MockedObject<ExampleClinicService>;

    const create = (hasExampleData: boolean, canManage = true) => {
        service = {
            getStatus: vi.fn().mockName('ExampleClinicService.getStatus').mockReturnValue(of({ hasExampleData, counts: COUNTS })),
            clear: vi.fn().mockName('ExampleClinicService.clear').mockReturnValue(of(COUNTS))
        } as unknown as MockedObject<ExampleClinicService>;
        TestBed.configureTestingModule({
            imports: [AppExampleClinicBadge],
            providers: [
                { provide: ExampleClinicService, useValue: service },
                { provide: AuthService, useValue: { getAccessToken: () => TOKEN, hasOperationClaim: () => canManage, isPlatformOnlySession: () => false } },
                { provide: MessageService, useValue: { add: vi.fn() } }
            ]
        });
        const fixture = TestBed.createComponent(AppExampleClinicBadge);

        fixture.detectChanges();
        fixture.detectChanges();

        return fixture;
    };

    const badge = (f: ComponentFixture<AppExampleClinicBadge>) => (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="example-clinic-badge"]');

    it('örnek veri yoksa görünmez', () => {
        const f = create(false);

        expect(badge(f)).toBeNull();
    });

    it('tıklanınca açıklama ve temizle eylemi açılır; temizlenince rozet kaybolur', async () => {
        const f = create(true);

        expect(badge(f)?.textContent?.trim()).toBe('Örnek veri');

        badge(f)!.click();
        f.detectChanges();
        await f.whenStable();

        expect(document.querySelector('[data-testid="example-clinic-badge-panel"]')?.textContent).toContain('kendi eklediğiniz kayıtlar silinmez');

        document.querySelector<HTMLButtonElement>('[data-testid="example-clinic-badge-clear"]')!.click();
        f.detectChanges();

        expect(f.componentInstance.dialogVisible()).toBe(true);

        document.querySelector<HTMLButtonElement>('[data-testid="example-clinic-clear-confirm"]')!.click();
        f.detectChanges();

        expect(service.clear).toHaveBeenCalledTimes(1);
        expect(badge(f)).toBeNull();
        expect(service.getStatus).toHaveBeenCalledTimes(1);
    });
});
