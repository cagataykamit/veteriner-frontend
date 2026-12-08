import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXPENSES_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';

const requireExpensesRead: CanActivateFn = () => (inject(AuthService).hasOperationClaim(EXPENSES_READ_CLAIM) ? true : inject(Router).createUrlTree([PANEL_FORBIDDEN_URL]));

/** Muhasebe › Tedarikçiler sekmesi ve tedarikçi kartı (M5); her pakette açık, `Expenses.Read`. */
export default [
    {
        path: '',
        canActivate: [requireExpensesRead],
        loadComponent: () => import('@/app/features/expenses/pages/suppliers-page.component').then((m) => m.SuppliersPageComponent)
    },
    {
        path: ':id',
        canActivate: [requireExpensesRead],
        loadComponent: () => import('@/app/features/expenses/pages/supplier-detail-page.component').then((m) => m.SupplierDetailPageComponent)
    }
] as Routes;
