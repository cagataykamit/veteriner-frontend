import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { AuthService } from '@/app/core/auth/auth.service';
import { MESSAGES_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { PANEL_FORBIDDEN_URL } from '@/app/core/auth/panel-forbidden';
import { MessagesPageComponent } from '@/app/features/messages/pages/messages-page.component';

/** Hasta sahibi mesajları (`MESSAGING_API_CONTRACT.md`); konuşma `?conversation=`, yeni mesaj `?new=1&clientId=&petId=` ile açılır. */
export default [
    {
        path: '',
        title: 'Mesajlar',
        canActivate: [() => inject(AuthService).hasOperationClaim(MESSAGES_READ_CLAIM) || inject(Router).createUrlTree([PANEL_FORBIDDEN_URL])],
        component: MessagesPageComponent
    }
] as Routes;
