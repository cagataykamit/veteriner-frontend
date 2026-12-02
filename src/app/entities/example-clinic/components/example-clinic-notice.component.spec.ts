import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import type { ExampleClinicDataCountsDto } from '@/app/entities/example-clinic/models/example-clinic-api.model';
import { ExampleClinicService } from '@/app/entities/example-clinic/services/example-clinic.service';
import { ExampleClinicStatusStore } from '@/app/entities/example-clinic/services/example-clinic-status.store';
import { ExampleClinicNoticeComponent } from './example-clinic-notice.component';

const COUNTS = { clients: 12, pets: 20, productsDeactivated: 0, otherRecords: 0 } as ExampleClinicDataCountsDto;

describe('ExampleClinicNoticeComponent (içe aktarma sayfası uyarısı)', () => {
    const create = (exampleData: ExampleClinicDataCountsDto | null, canManage = true) => {
        const ensureLoaded = vi.fn();

        TestBed.configureTestingModule({
            imports: [ExampleClinicNoticeComponent],
            providers: [
                { provide: ExampleClinicStatusStore, useValue: { exampleData: signal(exampleData), canManage: signal(canManage), ensureLoaded } },
                { provide: ExampleClinicService, useValue: {} },
                { provide: MessageService, useValue: { add: vi.fn() } }
            ]
        });
        const fixture = TestBed.createComponent(ExampleClinicNoticeComponent);

        fixture.detectChanges();

        return { fixture, ensureLoaded };
    };

    const host = (f: ComponentFixture<ExampleClinicNoticeComponent>) => f.nativeElement as HTMLElement;

    it('örnek veri varsa öneriyi ve temizle düğmesini gösterir; düğme onay penceresini açar', () => {
        const { fixture, ensureLoaded } = create(COUNTS);

        expect(ensureLoaded).toHaveBeenCalledTimes(1);
        expect(host(fixture).querySelector('[data-testid="example-clinic-notice"]')?.textContent).toContain('Kendi verinizi aktarmadan önce temizlemenizi öneririz; kendi eklediğiniz kayıtlar silinmez.');

        host(fixture).querySelector<HTMLButtonElement>('[data-testid="example-clinic-notice-clear"]')!.click();
        fixture.detectChanges();

        expect(fixture.componentInstance.dialogVisible()).toBe(true);
        expect(document.querySelector('[data-testid="example-clinic-clear-notes"]')).not.toBeNull();
    });

    it('örnek veri yoksa hiçbir şey göstermez', () => {
        const { fixture } = create(null);

        expect(host(fixture).querySelector('[data-testid="example-clinic-notice"]')).toBeNull();
        expect(host(fixture).textContent?.trim()).toBe('');
    });

    it('temizleme yetkisi yoksa düğme yerine yöneticiye yönlendirir', () => {
        const { fixture } = create(COUNTS, false);

        expect(host(fixture).querySelector('[data-testid="example-clinic-notice-clear"]')).toBeNull();
        expect(host(fixture).textContent).toContain('Kurum yöneticiniz temizleyebilir.');
    });
});
