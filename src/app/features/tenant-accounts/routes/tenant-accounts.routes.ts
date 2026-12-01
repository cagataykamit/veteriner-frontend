import { Routes } from '@angular/router';
import { platformAdminGuard } from '@/app/core/auth/platform-admin.guard';

/** Platform yöneticisi: klinik hesabı kapatma ve kalıcı silme talebi (ADR-058); klinik rolleri bulunamadı sayfasına gider. */
export default [
    {
        path: '',
        canActivate: [platformAdminGuard],
        loadComponent: () => import('../pages/tenant-accounts-list-page.component').then((m) => m.TenantAccountsListPageComponent)
    },
    {
        path: ':id',
        canActivate: [platformAdminGuard],
        loadComponent: () => import('../pages/tenant-account-detail-page.component').then((m) => m.TenantAccountDetailPageComponent)
    }
] as Routes;
