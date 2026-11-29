import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { STOCK_MOVEMENTS_CREATE_CLAIM, STOCK_MOVEMENTS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';
import { StockCountsPageComponent } from '@/app/features/inventory/pages/stock-counts-page/stock-counts-page.component';
import { StockCountNewPageComponent } from '@/app/features/inventory/pages/stock-count-new-page/stock-count-new-page.component';
import { StockCountPageComponent } from '@/app/features/inventory/pages/stock-count-page/stock-count-page.component';
import { unsavedChangesGuard } from '@/app/shared/ui/unsaved-changes/unsaved-changes.guard';

/** Stok sayımı (ADR-055 K7): okuma `StockMovements.Read`, başlatma ve sayma `StockMovements.Create`. */
const requireClaim = (claim: string) => () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    return auth.hasOperationClaim(claim) ? true : router.createUrlTree([PANEL_FORBIDDEN_URL]);
};

export default [
    { path: '', canActivate: [requireClaim(STOCK_MOVEMENTS_READ_CLAIM)], component: StockCountsPageComponent },
    { path: 'new', canActivate: [requireClaim(STOCK_MOVEMENTS_CREATE_CLAIM)], component: StockCountNewPageComponent },
    { path: ':id', canActivate: [requireClaim(STOCK_MOVEMENTS_READ_CLAIM)], component: StockCountPageComponent, canDeactivate: [unsavedChangesGuard] }
] as Routes;
