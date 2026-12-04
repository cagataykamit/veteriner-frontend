import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { DEVICE_BRIDGES_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';
import { DeviceBridgesPageComponent } from '@/app/features/device-bridges/pages/device-bridges-page.component';

/** Ayarlar > Cihazlar ve köprü (`DEVICE_INTEGRATION_API_CONTRACT.md` §3): yalnız `DeviceBridges.Manage` (Admin, Owner, ClinicAdmin). */
export default [
    {
        path: '',
        title: 'Cihazlar ve köprü',
        canActivate: [
            () => {
                const auth = inject(AuthService);
                const router = inject(Router);

                return auth.hasOperationClaim(DEVICE_BRIDGES_MANAGE_CLAIM) ? true : router.createUrlTree([PANEL_FORBIDDEN_URL]);
            }
        ],
        component: DeviceBridgesPageComponent
    }
] as Routes;
