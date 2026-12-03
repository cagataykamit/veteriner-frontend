import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { AuthService } from '@/app/core/auth/auth.service';
import { REMINDERS_MANAGE_CLAIM, REMINDERS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { REMINDERS_SETTINGS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { ReminderSettingsDto } from '@/app/entities/reminder/models/reminder-settings-api.model';
import { ReminderSettingsSwitchService } from '@/app/entities/reminder/services/reminder-settings-switch.service';
import { hideVaccinationReminderNudge, isVaccinationReminderNudgeHidden } from '@/app/entities/reminder/utils/vaccination-reminder-nudge-preference';

type NudgeState = 'hidden' | 'off' | 'enabled';

/**
 * Aşı kaydından sonra, sonraki doz tarihi varken aşı hatırlatması gitmiyorsa uyarı: "Sonraki doz için sahibine haber gitmeyecek".
 * Yetkili kullanıcı hatırlatmayı yerinde açar (onay penceresi yok); "Bir daha gösterme" kullanıcı tercihi olarak saklanır.
 * Hatırlatmanın gidip gitmediği sunucunun etkin değeridir (`sendsVaccinationReminders`: anahtar ve e-posta kanalı açık).
 */
@Component({
    selector: 'app-vaccination-reminder-nudge',
    standalone: true,
    imports: [ButtonModule, MessageModule, RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (state() === 'off') {
            <p-message severity="warn" styleClass="w-full" data-testid="vaccination-reminder-nudge">
                <div class="flex flex-col gap-2">
                    <span><strong>Sonraki doz için sahibine haber gitmeyecek.</strong> {{ reasonText() }} {{ actionText() }}</span>
                    <div class="flex flex-wrap items-center gap-3">
                        @if (canEnable()) {
                            <button pButton type="button" size="small" [disabled]="busy()" (click)="enable()" data-testid="vaccination-reminder-enable">
                                <i class="pi" [class]="busy() ? 'pi-spin pi-spinner' : 'pi-bell'" aria-hidden="true"></i>Hatırlatmayı aç
                            </button>
                        } @else if (canManage && !emailChannelOn()) {
                            <a [routerLink]="remindersRoute" class="font-medium text-primary underline" data-testid="vaccination-reminder-settings">Hatırlatma ayarları</a>
                        }
                        <button type="button" class="p-0 border-0 bg-transparent cursor-pointer font-medium text-primary underline" (click)="dismiss()" data-testid="vaccination-reminder-dismiss">Bir daha gösterme</button>
                    </div>
                    @if (error(); as message) {
                        <span class="text-sm" role="alert" data-testid="vaccination-reminder-error">{{ message }}</span>
                    }
                </div>
            </p-message>
        } @else if (state() === 'enabled') {
            <p-message severity="success" styleClass="w-full" data-testid="vaccination-reminder-enabled">
                Aşı hatırlatması açıldı. Sonraki dozdan {{ settings()?.vaccinationReminderDaysBefore }} gün önce sahibine e-posta gider.
            </p-message>
        }
    `
})
export class VaccinationReminderNudgeComponent {
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly switcher = inject(ReminderSettingsSwitchService);
    private readonly destroyRef = inject(DestroyRef);

    /** Kaydedilen aşının sonraki doz tarihi (UTC ISO); boşsa ya da geçmişteyse uyarı yok. */
    readonly nextDueAtUtc = input<string | null>(null);

    protected readonly remindersRoute = REMINDERS_SETTINGS_ROUTE;
    protected readonly canManage = this.auth.hasOperationClaim(REMINDERS_MANAGE_CLAIM);

    protected readonly state = signal<NudgeState>('hidden');
    protected readonly settings = signal<ReminderSettingsDto | null>(null);
    protected readonly busy = signal(false);
    protected readonly error = signal<string | null>(null);

    protected readonly emailChannelOn = computed(() => this.settings()?.emailChannelEnabled === true);
    /** Yerinde açılabilir: yetki var, kiracı yazılabilir ve e-posta kanalı açık (kanal kiracı geneli, burada açılmaz). */
    protected readonly canEnable = computed(() => this.canManage && !this.ro.mutationBlocked() && this.emailChannelOn());
    protected readonly reasonText = computed(() => (this.emailChannelOn() ? 'Aşı hatırlatması kapalı.' : 'Hatırlatma e-postaları kapalı.'));
    protected readonly actionText = computed(() => {
        if (this.canEnable()) {
            return `Açarsanız günü gelmeden ${this.settings()?.vaccinationReminderDaysBefore} gün önce e-posta kendiliğinden gider.`;
        }

        if (!this.canManage) {
            return 'Hatırlatmayı klinik yöneticisi açar.';
        }

        return this.ro.mutationBlocked() ? 'Abonelik durumu nedeniyle ayarlar salt okunur.' : '';
    });

    constructor() {
        effect(() => {
            const due = this.nextDueAtUtc();

            untracked(() => this.load(due));
        });
    }

    enable(): void {
        const current = this.settings();

        if (!current || this.busy()) {
            return;
        }

        this.busy.set(true);
        this.error.set(null);
        this.switcher
            .enableVaccinationReminders(current)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (saved) => {
                    this.busy.set(false);
                    this.settings.set(saved);
                    this.state.set(saved.sendsVaccinationReminders ? 'enabled' : 'off');
                },
                error: () => {
                    this.busy.set(false);
                    this.error.set('Hatırlatma açılamadı. Hatırlatma ayarlarından deneyin.');
                }
            });
    }

    dismiss(): void {
        hideVaccinationReminderNudge(this.auth.getUserId());
        this.state.set('hidden');
    }

    private load(due: string | null): void {
        this.state.set('hidden');
        this.error.set(null);

        if (!due || !(Date.parse(due) > Date.now()) || !this.auth.hasOperationClaim(REMINDERS_READ_CLAIM) || isVaccinationReminderNudgeHidden(this.auth.getUserId())) {
            return;
        }

        this.switcher
            .get()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (settings) => {
                    this.settings.set(settings);
                    this.state.set(settings.sendsVaccinationReminders ? 'hidden' : 'off');
                },
                // Okunamazsa uyarı gösterilmez; aşı kaydı etkilenmez.
                error: () => undefined
            });
    }
}
