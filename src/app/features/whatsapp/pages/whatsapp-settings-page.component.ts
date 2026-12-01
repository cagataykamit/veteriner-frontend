import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';
import { AuthService } from '@/app/core/auth/auth.service';
import type { WhatsAppConnectionDto } from '@/app/entities/whatsapp/models/whatsapp.model';
import { WhatsAppService } from '@/app/entities/whatsapp/services/whatsapp.service';
import { WhatsAppConnectionCardComponent } from '@/app/features/whatsapp/components/whatsapp-connection-card.component';
import { WhatsAppMessagesCardComponent } from '@/app/features/whatsapp/components/whatsapp-messages-card.component';
import { WhatsAppSendingCardComponent } from '@/app/features/whatsapp/components/whatsapp-sending-card.component';
import { WhatsAppSetupGuideComponent } from '@/app/features/whatsapp/components/whatsapp-setup-guide.component';
import { WhatsAppTestMessageCardComponent } from '@/app/features/whatsapp/components/whatsapp-test-message-card.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';

/**
 * Ayarlar › WhatsApp (ADR-057): kliniğin kendi Meta hesabıyla otomatik randevu ve aşı hatırlatması. Sıra: hesap bağlantısı ve webhook,
 * gönderim ve şablonlar, deneme iletisi, gönderim geçmişi, kurulum rehberi. Klinik: aktif klinik.
 */
@Component({
    selector: 'app-whatsapp-settings-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        ToastModule,
        AppPageHeaderComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        WhatsAppConnectionCardComponent,
        WhatsAppSendingCardComponent,
        WhatsAppTestMessageCardComponent,
        WhatsAppMessagesCardComponent,
        WhatsAppSetupGuideComponent
    ],
    providers: [MessageService],
    template: `
        <p-toast position="top-right" />
        <app-page-header title="WhatsApp" description="Randevu ve aşı hatırlatmaları kliniğinizin WhatsApp numarasından otomatik gider." />

        @if (!clinicId) {
            <div class="card"><p class="m-0">Aktif klinik yok; bir kliniğe geçip tekrar deneyin.</p></div>
        } @else if (loading()) {
            <div class="card"><app-loading-state message="WhatsApp bağlantısı yükleniyor…" /></div>
        } @else if (loadError(); as err) {
            <div class="card"><app-error-state [detail]="err" (retry)="load()" /></div>
        } @else if (connection(); as c) {
            <app-whatsapp-connection-card [clinicId]="clinicId" [connection]="c" (connectionChange)="connection.set($event)" (disconnected)="load()" />
            @if (c.status === 'Connected') {
                <app-whatsapp-sending-card [clinicId]="clinicId" [connection]="c" (connectionChange)="connection.set($event)" />
                <app-whatsapp-test-message-card [clinicId]="clinicId" (attempted)="history()?.load()" />
                <app-whatsapp-messages-card [clinicId]="clinicId" />
            }
            <app-whatsapp-setup-guide [initiallyOpen]="c.status !== 'Connected'" />
        }
    `
})
export class WhatsAppSettingsPageComponent implements OnInit {
    private readonly service = inject(WhatsAppService);
    private readonly auth = inject(AuthService);
    private readonly destroyRef = inject(DestroyRef);

    readonly clinicId = this.auth.getClinicId()?.trim() || null;
    readonly loading = signal(true);
    readonly loadError = signal<string | null>(null);
    readonly connection = signal<WhatsAppConnectionDto | null>(null);
    readonly history = viewChild(WhatsAppMessagesCardComponent);

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        if (!this.clinicId) {
            return;
        }

        this.loading.set(true);
        this.loadError.set(null);
        this.service
            .getConnection(this.clinicId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (c) => {
                    this.connection.set(c);
                    this.loading.set(false);
                },
                error: (e: unknown) => {
                    this.loadError.set(panelHttpFailureMessage(e, 'WhatsApp bağlantısı yüklenemedi.'));
                    this.loading.set(false);
                }
            });
    }
}
