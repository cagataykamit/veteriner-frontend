import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { WhatsAppConnectionDto, WhatsAppTemplateStatusDto } from '@/app/entities/whatsapp/models/whatsapp.model';
import { WhatsAppService } from '@/app/entities/whatsapp/services/whatsapp.service';
import { whatsAppTemplateStatusLabel, whatsAppTemplateStatusSeverity } from '@/app/entities/whatsapp/utils/whatsapp-labels';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { copyTextToClipboard } from '@/app/shared/utils/clipboard.utils';

/**
 * Otomatik gönderim ve şablonlar (ADR-057 K4, K5, K7): gönderim anahtarı ve Meta opt-in beyanı, iki şablonun Meta onay durumu, eksik
 * şablonu Meta'ya gönderme ya da metni kopyalayıp elle oluşturma. Hatırlatma zamanı Hatırlatmalar ayarındandır; e-posta ayrı kanaldır.
 */
@Component({
    selector: 'app-whatsapp-sending-card',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, RouterLink, ButtonModule, CheckboxModule, InputTextModule, MessageModule, ToggleSwitchModule, AppStatusTagComponent, ReadOnlyReasonDirective],
    template: `
        <div class="card mb-4" data-testid="whatsapp-sending">
            <h5 class="mt-0 mb-2">Otomatik hatırlatma</h5>
            <p class="text-sm text-muted-color mt-0 mb-4">
                Randevu ve aşı hatırlatması, <a routerLink="/panel/settings/reminders">Hatırlatmalar</a> ayarındaki zamanda (randevudan saatler, aşıdan günler önce) WhatsApp'tan da gider. E-posta ayrı bir kanaldır; yalnız WhatsApp istiyorsanız orada e-postayı kapatın. "Hatırlatma istemiyor" işaretli müşteriye hiçbir kanaldan gitmez.
            </p>

            @if (connection().clinicPhoneMissing) {
                <p-message severity="warn" class="w-full mb-4" role="alert" data-testid="whatsapp-clinic-phone-missing">
                    <span class="text-sm">İletide kliniğin telefonu yazar; klinik telefonu tanımlı olmadığı için hatırlatma gönderilmiyor. <a [routerLink]="['/panel/settings/clinics', clinicId()]">Klinik bilgilerine</a> telefonu ekleyin.</span>
                </p-message>
            }

            <div class="flex items-center gap-3">
                <p-toggleswitch inputId="waSending" [ngModel]="sendingEnabled()" (ngModelChange)="sendingEnabled.set($event)" [disabled]="busy() || ro.mutationBlocked()" data-testid="whatsapp-sending-toggle" />
                <label for="waSending" class="text-sm font-medium">WhatsApp'tan otomatik hatırlatma gönder</label>
            </div>

            @if (sendingEnabled() && !connection().optInDeclarationCurrent) {
                <div class="mt-4 flex items-start gap-2 max-w-3xl" data-testid="whatsapp-optin">
                    <p-checkbox inputId="waOptIn" [binary]="true" [ngModel]="declarationAccepted()" (ngModelChange)="declarationAccepted.set($event)" />
                    <label for="waOptIn" class="text-sm">{{ connection().optInDeclarationText }}</label>
                </div>
            }

            <details class="mt-4 text-sm">
                <summary class="cursor-pointer text-muted-color">Şablon adları ve dili</summary>
                <div class="grid grid-cols-12 gap-3 mt-3 max-w-3xl">
                    <div class="col-span-12 sm:col-span-5">
                        <label for="waAppointmentTemplate" class="block text-sm font-medium text-muted-color mb-1">Randevu şablonu</label>
                        <input pInputText id="waAppointmentTemplate" class="w-full" [(ngModel)]="appointmentTemplateName" />
                    </div>
                    <div class="col-span-12 sm:col-span-5">
                        <label for="waVaccinationTemplate" class="block text-sm font-medium text-muted-color mb-1">Aşı şablonu</label>
                        <input pInputText id="waVaccinationTemplate" class="w-full" [(ngModel)]="vaccinationTemplateName" />
                    </div>
                    <div class="col-span-12 sm:col-span-2">
                        <label for="waTemplateLanguage" class="block text-sm font-medium text-muted-color mb-1">Dil</label>
                        <input pInputText id="waTemplateLanguage" class="w-full" [(ngModel)]="templateLanguage" />
                    </div>
                    <small class="col-span-12 text-muted-color">Meta'da başka adla onaylanmış şablonunuz varsa adını yazın; parametre sırası aşağıdaki metinle aynı olmalı.</small>
                </div>
            </details>

            @if (saveError()) {
                <p class="text-danger text-sm mt-3 mb-0" role="alert">{{ saveError() }}</p>
            }
            <div class="mt-4 flex justify-end">
                <button pButton type="button" [disabled]="!dirty() || !canSave() || busy() || ro.mutationBlocked()" appReadOnlyReason (click)="save()" data-testid="whatsapp-settings-save">
                    <i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : 'pi pi-save'"></i>Kaydet
                </button>
            </div>

            <div class="mt-5 pt-4 border-t border-surface" data-testid="whatsapp-templates">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h6 class="m-0">Şablonlar</h6>
                    <div class="flex gap-2">
                        <button pButton type="button" severity="secondary" [text]="true" size="small" [disabled]="templatesLoading()" (click)="loadTemplates()">
                            <i class="p-button-icon pi pi-refresh"></i>Yenile
                        </button>
                        @if (hasMissingTemplate()) {
                            <button pButton type="button" size="small" [disabled]="templatesLoading() || ro.mutationBlocked()" appReadOnlyReason (click)="submitTemplates()" data-testid="whatsapp-templates-submit">
                                <i class="p-button-icon pi pi-send"></i>Eksik şablonları Meta'ya gönder
                            </button>
                        }
                    </div>
                </div>
                <p class="text-sm text-muted-color mt-0 mb-3">Meta yalnız onaylı şablonla ileti gönderir. Onay genellikle birkaç dakika ile bir gün sürer; tanıtım içeren metin reddedilir.</p>
                @if (templatesError()) {
                    <p class="text-danger text-sm mt-0 mb-3" role="alert">{{ templatesError() }}</p>
                }
                @for (t of templates(); track t.name) {
                    <div class="border border-surface rounded-border p-3 mb-3" [attr.data-testid]="'whatsapp-template-' + t.kind">
                        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <span class="text-sm font-medium">{{ t.kind === 'AppointmentReminder' ? 'Randevu hatırlatması' : 'Aşı hatırlatması' }} · <code>{{ t.name }}</code> ({{ t.language }})</span>
                            <app-status-tag [label]="statusLabel(t.status)" [severity]="statusSeverity(t.status)" />
                        </div>
                        @if (t.rejectedReason) {
                            <p class="text-sm text-danger mt-0 mb-2">Ret nedeni: {{ t.rejectedReason }}</p>
                        }
                        <pre class="text-sm whitespace-pre-wrap m-0 p-2 bg-surface-50 dark:bg-surface-900 rounded-border">{{ t.bodyText }}</pre>
                        <div class="flex flex-wrap items-center justify-between gap-2 mt-2">
                            <small class="text-muted-color">Örnek: {{ t.exampleParameters.join(' · ') }}</small>
                            <button pButton type="button" severity="secondary" [text]="true" size="small" (click)="copyTemplate(t)"><i class="p-button-icon pi pi-copy"></i>Metni kopyala</button>
                        </div>
                    </div>
                }
            </div>
        </div>
    `
})
export class WhatsAppSendingCardComponent implements OnInit {
    readonly clinicId = input.required<string>();
    readonly connection = input.required<WhatsAppConnectionDto>();
    readonly connectionChange = output<WhatsAppConnectionDto>();

    private readonly service = inject(WhatsAppService);
    private readonly messages = inject(MessageService);
    private readonly destroyRef = inject(DestroyRef);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly busy = signal(false);
    readonly saveError = signal<string | null>(null);
    readonly sendingEnabled = signal(false);
    readonly declarationAccepted = signal(false);
    readonly templates = signal<WhatsAppTemplateStatusDto[]>([]);
    readonly templatesLoading = signal(false);
    readonly templatesError = signal<string | null>(null);
    readonly hasMissingTemplate = computed(() => this.templates().some((t) => t.status === 'NOT_FOUND'));

    appointmentTemplateName = '';
    vaccinationTemplateName = '';
    templateLanguage = '';

    ngOnInit(): void {
        this.reset(this.connection());
        this.loadTemplates();
    }

    dirty(): boolean {
        const c = this.connection();

        return (
            c.sendingEnabled !== this.sendingEnabled() ||
            c.appointmentTemplateName !== this.appointmentTemplateName.trim() ||
            c.vaccinationTemplateName !== this.vaccinationTemplateName.trim() ||
            c.templateLanguage !== this.templateLanguage.trim()
        );
    }

    /** Gönderimi açmak geçerli beyan yoksa beyan onayı ister (backend aynı kuralı uygular). */
    canSave(): boolean {
        return !this.sendingEnabled() || this.connection().optInDeclarationCurrent || this.declarationAccepted();
    }

    save(): void {
        this.busy.set(true);
        this.saveError.set(null);
        this.service
            .updateSettings(this.clinicId(), {
                sendingEnabled: this.sendingEnabled(),
                optInDeclarationAccepted: this.declarationAccepted(),
                appointmentTemplateName: this.appointmentTemplateName.trim(),
                vaccinationTemplateName: this.vaccinationTemplateName.trim(),
                templateLanguage: this.templateLanguage.trim()
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (c) => {
                    this.busy.set(false);
                    this.reset(c);
                    this.connectionChange.emit(c);
                    this.messages.add({ severity: 'success', summary: 'Tamam', detail: c.sendingEnabled ? 'WhatsApp hatırlatması açıldı.' : 'Ayar kaydedildi.', life: 3000 });
                    this.loadTemplates();
                },
                error: (e: unknown) => {
                    this.busy.set(false);
                    this.saveError.set(panelHttpFailureMessage(e, 'Ayar kaydedilemedi.'));
                }
            });
    }

    loadTemplates(): void {
        this.templatesLoading.set(true);
        this.templatesError.set(null);
        this.service
            .getTemplates(this.clinicId())
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (t) => {
                    this.templates.set(t);
                    this.templatesLoading.set(false);
                },
                error: (e: unknown) => {
                    this.templatesLoading.set(false);
                    this.templatesError.set(panelHttpFailureMessage(e, 'Şablon durumu Meta\'dan okunamadı.'));
                }
            });
    }

    submitTemplates(): void {
        this.templatesLoading.set(true);
        this.templatesError.set(null);
        this.service
            .submitTemplates(this.clinicId())
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (t) => {
                    this.templates.set(t);
                    this.templatesLoading.set(false);
                    this.messages.add({ severity: 'success', summary: "Şablonlar Meta'ya gönderildi", detail: 'Onay durumu burada görünür.', life: 4000 });
                },
                error: (e: unknown) => {
                    this.templatesLoading.set(false);
                    this.templatesError.set(panelHttpFailureMessage(e, "Şablonlar Meta'ya gönderilemedi."));
                }
            });
    }

    copyTemplate(t: WhatsAppTemplateStatusDto): void {
        void copyTextToClipboard(t.bodyText).then((ok) =>
            this.messages.add(ok ? { severity: 'success', summary: 'Şablon metni kopyalandı', life: 2000 } : { severity: 'warn', summary: 'Kopyalanamadı; elle seçip kopyalayın.', life: 4000 })
        );
    }

    statusLabel(status: string): string {
        return whatsAppTemplateStatusLabel(status);
    }

    statusSeverity(status: string) {
        return whatsAppTemplateStatusSeverity(status);
    }

    private reset(c: WhatsAppConnectionDto): void {
        this.sendingEnabled.set(c.sendingEnabled);
        this.declarationAccepted.set(false);
        this.appointmentTemplateName = c.appointmentTemplateName;
        this.vaccinationTemplateName = c.vaccinationTemplateName;
        this.templateLanguage = c.templateLanguage;
    }
}
