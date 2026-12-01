import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { DEFINITION_ENTRIES, visibleEntries } from '@/app/core/routing/panel-navigation';
import { DefinitionsPageComponent } from '@/app/features/settings/pages/definitions-page.component';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';

export default [
    {
        path: '',
        pathMatch: 'full',
        canActivate: [
            () => {
                const auth = inject(AuthService);
                const router = inject(Router);
                const ok = visibleEntries(DEFINITION_ENTRIES, (claim) => auth.hasOperationClaim(claim)).length > 0;

                return ok ? true : router.createUrlTree([PANEL_FORBIDDEN_URL]);
            }
        ],
        component: DefinitionsPageComponent
    },
    { path: 'species', loadChildren: () => import('../../species/routes/species.routes') },
    { path: 'breeds', loadChildren: () => import('../../breeds/routes/breeds.routes') },
    { path: 'product-categories', loadChildren: () => import('../../inventory/routes/product-categories.routes') },
    { path: 'clinical-terms', loadChildren: () => import('../../clinical-terms/routes/clinical-terms.routes') },
    { path: 'clinical-snippets', loadChildren: () => import('../../clinical-snippets/routes/clinical-snippets.routes') },
    { path: 'examination-templates', loadChildren: () => import('../../examination-templates/routes/examination-templates.routes') },
    { path: 'hospitalization-wards', loadChildren: () => import('../../hospitalization-wards/routes/hospitalization-wards.routes') },
    { path: 'appointment-reasons', loadChildren: () => import('../../appointment-reasons/routes/appointment-reasons.routes') },
    { path: 'lab-tests', loadChildren: () => import('../../lab-tests/routes/lab-tests.routes') },
    { path: 'examination-fees', loadChildren: () => import('../../examination-fees/routes/examination-fees.routes') },
    { path: 'appointment-resources', loadChildren: () => import('../../appointment-resources/routes/appointment-resources.routes') },
    { path: 'vaccination-schedule', loadChildren: () => import('../../vaccination-schedule/routes/vaccination-schedule.routes') },
    { path: 'cash-registers', loadChildren: () => import('../../cash-registers/routes/cash-registers.routes').then((m) => m.CASH_REGISTER_DEFINITION_ROUTES) }
] as Routes;
