import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import type { MessagingSettings } from '@/app/entities/messaging/models/messaging.model';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { MessagingSummaryState } from '@/app/entities/messaging/services/messaging-summary.state';
import { MessagingSettingsSwitchesComponent } from './messaging-settings-switches.component';

const settings = (extra: Partial<MessagingSettings> = {}): MessagingSettings => ({ clinicId: 'k1', isEnabled: false, afterHoursNoticeEnabled: true, isPortalOpen: true, updatedAtUtc: null, ...extra });

describe('MessagingSettingsSwitchesComponent', () => {
    let fixture: ComponentFixture<MessagingSettingsSwitchesComponent>;
    const refresh = vi.fn();
    let service: { settings: ReturnType<typeof vi.fn>; saveSettings: ReturnType<typeof vi.fn> };

    const create = (initial: MessagingSettings, canWrite = true) => {
        refresh.mockClear();
        service = { settings: vi.fn(() => of(initial)), saveSettings: vi.fn((_id: string, s: MessagingSettings) => of(s)) };
        TestBed.configureTestingModule({
            imports: [MessagingSettingsSwitchesComponent],
            providers: [provideRouter([]), { provide: MessagingService, useValue: service }, { provide: MessagingSummaryState, useValue: { refresh } }]
        });
        fixture = TestBed.createComponent(MessagingSettingsSwitchesComponent);
        fixture.componentRef.setInput('clinicId', 'k1');
        fixture.componentRef.setInput('canWrite', canWrite);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    it('anahtar açılınca onaysız kaydedilir ve menü özeti hemen yenilenir', () => {
        create(settings());
        fixture.componentInstance.save({ isEnabled: true });

        expect(service.saveSettings).toHaveBeenCalledWith('k1', expect.objectContaining({ isEnabled: true, afterHoursNoticeEnabled: true }));
        expect(fixture.componentInstance.settings()?.isEnabled).toBe(true);
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('kaydedilemezse anahtar eski hâline döner ve neden yazılır', () => {
        const root = create(settings());

        service.saveSettings.mockReturnValue(throwError(() => new Error('Mesajlaşma ayarı kaydedilemedi.')));
        fixture.componentInstance.save({ isEnabled: true });
        fixture.detectChanges();

        expect(fixture.componentInstance.settings()?.isEnabled).toBe(false);
        expect(root.querySelector('[role="alert"]')?.textContent).toContain('kaydedilemedi');
        expect(refresh).not.toHaveBeenCalled();
    });

    it('portal kapalıyken açık anahtarın altında uyarı çıkar', () => {
        const root = create(settings({ isEnabled: true, isPortalOpen: false }));

        expect(root.querySelector('[data-testid="messaging-portal-closed"]')).not.toBeNull();
    });
});
