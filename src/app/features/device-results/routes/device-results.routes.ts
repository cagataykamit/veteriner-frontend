import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { DEVICE_RESULTS_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';
import { DeviceResultsInboxPageComponent } from '@/app/features/device-results/pages/device-results-inbox-page.component';

/** Eşleşmeyen cihaz sonuçları kutusu (`DEVICE_INTEGRATION_API_CONTRACT.md` §5): yalnız `DeviceResults.Manage`. */
export default [
    {
        path: '',
        title: 'Eşleşmeyen cihaz sonuçları',
        canActivate: [
            () => {
                const auth = inject(AuthService);
                const router = inject(Router);

                return auth.hasOperationClaim(DEVICE_RESULTS_MANAGE_CLAIM) ? true : router.createUrlTree([PANEL_FORBIDDEN_URL]);
            }
        ],
        component: DeviceResultsInboxPageComponent
    }
] as Routes;
