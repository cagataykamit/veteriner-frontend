import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXPENSES_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';

const requireExpensesRead: CanActivateFn = () =>
    inject(AuthService).hasOperationClaim(EXPENSES_READ_CLAIM) ? true : inject(Router).createUrlTree([PANEL_FORBIDDEN_URL]);

/** Muhasebe › Giderler sekmesi (M1); her pakette açık, `Expenses.Read`. */
export default [
    {
        path: '',
        canActivate: [requireExpensesRead],
        loadComponent: () => import('@/app/features/expenses/pages/expenses-page.component').then((m) => m.ExpensesPageComponent)
    }
] as Routes;
