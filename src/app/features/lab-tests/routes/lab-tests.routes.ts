import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { DEFINITION_ENTRIES, LAB_TESTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';
import { LabTestsPageComponent } from '@/app/features/lab-tests/pages/lab-tests-page.component';

/** İzinler gezinti kaydındaki kartla tek yerde (ADR-055 K5). */
const READ_CLAIMS = DEFINITION_ENTRIES.find((e) => e.route === LAB_TESTS_ROUTE)?.claims ?? [];

export default [
    {
        path: '',
        canActivate: [
            () => {
                const auth = inject(AuthService);
                const router = inject(Router);

                return READ_CLAIMS.some((c) => auth.hasOperationClaim(c)) ? true : router.createUrlTree([PANEL_FORBIDDEN_URL]);
            }
        ],
        component: LabTestsPageComponent
    }
] as Routes;
