import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import type { MessagingSettings } from '@/app/entities/messaging/models/messaging.model';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { MessagingSummaryState } from '@/app/entities/messaging/services/messaging-summary.state';

let nextKey = 1;

/**
 * Mesajlaşma anahtarları (Ayarlar › Hasta sahibi portalı ve boş Mesajlar sayfası): onay penceresi yok, yerinde açılır kapanır ve hemen
 * kaydedilir; kaydedilemezse anahtar eski hâline döner.
 */
@Component({
    selector: 'app-messaging-settings-switches',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, RouterLink, ToggleSwitchModule],
    template: `
        @if (settings(); as s) {
            <div class="flex flex-col gap-2.5">
                <div class="switch-row">
                    <label class="flex-1 min-w-0" [for]="uid + '-enabled'">
                        <b class="block font-semibold">Hasta sahipleri portaldan yazabilsin</b>
                        <span class="text-sm text-muted-color">Kapatırsanız portalda “Yeni mesaj” gizlenir; eski yazışmalar durur.</span>
                    </label>
                    <p-toggleswitch [inputId]="uid + '-enabled'" [ngModel]="s.isEnabled" (ngModelChange)="save({ isEnabled: $event })" [disabled]="!canWrite() || saving()" data-testid="messaging-enabled" />
                </div>
                <div class="switch-row">
                    <label class="flex-1 min-w-0" [for]="uid + '-notice'">
                        <b class="block font-semibold">Mesai dışında otomatik not göster</b>
                        <span class="text-sm text-muted-color">“Klinik kapalı, sabah 09:00’dan sonra yanıtlanır.” Saatler çalışma saatlerinizden alınır.</span>
                    </label>
                    <p-toggleswitch
                        [inputId]="uid + '-notice'"
                        [ngModel]="s.afterHoursNoticeEnabled"
                        (ngModelChange)="save({ afterHoursNoticeEnabled: $event })"
                        [disabled]="!canWrite() || saving() || !s.isEnabled"
                        data-testid="messaging-after-hours"
                    />
                </div>
                @if (s.isEnabled && !s.isPortalOpen) {
                    <p class="m-0 text-sm text-warn" role="status" data-testid="messaging-portal-closed">
                        Hasta sahibi portalı bu klinikte kapalı; portal açılana kadar mesaj gelmez. <a routerLink="/panel/settings/owner-portal" class="font-medium">Portal ayarı</a>
                    </p>
                }
            </div>
        }
        @if (error(); as message) {
            <p class="m-0 mt-2 text-sm text-danger" role="alert">{{ message }}</p>
        }
    `,
    styles: `
        .switch-row {
            display: flex;
            align-items: center;
            gap: 1rem;
            padding: 0.8572rem 1rem;
            border: 1px solid var(--p-content-border-color);
            border-radius: 0.7143rem;
            text-align: left;
        }
    `
})
export class MessagingSettingsSwitchesComponent {
    readonly clinicId = input.required<string>();
    readonly canWrite = input(false);

    private readonly service = inject(MessagingService);
    private readonly summary = inject(MessagingSummaryState);

    protected readonly uid = `messaging-settings-${nextKey++}`;
    /** Kayıt sırasında istenen değer hemen görünür; hata olursa `saved` geri gelir. */
    readonly settings = computed(() => this.pending() ?? this.saved());
    readonly saving = computed(() => this.pending() !== null);
    readonly error = signal<string | null>(null);
    private readonly saved = signal<MessagingSettings | null>(null);
    private readonly pending = signal<MessagingSettings | null>(null);

    constructor() {
        effect((onCleanup) => {
            const clinicId = this.clinicId();

            untracked(() => {
                this.saved.set(null);
                this.pending.set(null);
                this.error.set(null);
            });

            if (clinicId) {
                const request = this.service.settings(clinicId).subscribe({ next: (s) => this.saved.set(s), error: (e: Error) => this.error.set(e.message) });

                onCleanup(() => request.unsubscribe());
            }
        });
    }

    save(change: Partial<Pick<MessagingSettings, 'isEnabled' | 'afterHoursNoticeEnabled'>>): void {
        const current = this.saved();

        if (!current || this.saving()) {
            return;
        }

        const next = { ...current, ...change };

        this.pending.set(next);
        this.error.set(null);
        this.service.saveSettings(current.clinicId, next).subscribe({
            next: (s) => {
                this.saved.set(s);
                this.pending.set(null);
                this.summary.refresh();
            },
            error: (e: Error) => {
                this.pending.set(null);
                this.error.set(e.message);
            }
        });
    }
}
