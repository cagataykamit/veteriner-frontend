import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { DEFINITION_ENTRIES, EXAMINATION_FEES_ROUTE } from '@/app/core/routing/panel-navigation';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';
import { ExaminationFeesPageComponent } from '@/app/features/examination-fees/pages/examination-fees-page.component';
import { unsavedChangesGuard } from '@/app/shared/ui/unsaved-changes/unsaved-changes.guard';

/** İzinler gezinti kaydındaki kartla tek yerde (ADR-056 K4). */
const READ_CLAIMS = DEFINITION_ENTRIES.find((e) => e.route === EXAMINATION_FEES_ROUTE)?.claims ?? [];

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
        component: ExaminationFeesPageComponent,
        canDeactivate: [unsavedChangesGuard]
    }
] as Routes;
