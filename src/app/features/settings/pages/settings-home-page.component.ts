import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { SETTINGS_SECTIONS, visibleGroups } from '@/app/core/routing/panel-navigation';
import { AiClinicUsageCardComponent } from '@/app/entities/ai/components/ai-clinic-usage-card.component';
import { ClinicFeatureStatusService } from '@/app/entities/clinic/services/clinic-feature-status.service';
import { settingsCardStatuses } from '@/app/features/settings/utils/settings-card-statuses';
import { NavigationCardsComponent } from '@/app/shared/ui/navigation-cards/navigation-cards.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';

@Component({
    selector: 'app-settings-home-page',
    standalone: true,
    imports: [AppPageHeaderComponent, NavigationCardsComponent, AiClinicUsageCardComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header title="Ayarlar" description="Hesap, klinik, iletişim ve tanım ayarları." />

        <!-- Aktif kliniğin yapay zekâ kullanımı (AI-007); AI klinikte açık değilse görünmez. -->
        <app-ai-clinic-usage-card class="block mb-6 empty:hidden" />

        @for (section of sections; track section.label) {
            <h5 class="mt-0 mb-3">{{ section.label }}</h5>
            <app-navigation-cards [entries]="section.entries" [statuses]="statuses()" class="block mb-6" />
        }
    `
})
export class SettingsHomePageComponent {
    private readonly auth = inject(AuthService);
    private readonly featureStatus = inject(ClinicFeatureStatusService);

    readonly sections = visibleGroups(SETTINGS_SECTIONS, (claim) => this.auth.hasOperationClaim(claim));

    /** Aktif kliniğin özellik durumları; okunamazsa kartlar etiketsiz kalır (sayfa çalışmaya devam eder). */
    readonly statuses = toSignal(this.loadStatuses(), { initialValue: null });

    private loadStatuses() {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId || !this.auth.hasOperationClaim(CLINICS_READ_CLAIM)) {
            return of(null);
        }

        return this.featureStatus.get(clinicId).pipe(
            map(settingsCardStatuses),
            catchError(() => of(null))
        );
    }
}
