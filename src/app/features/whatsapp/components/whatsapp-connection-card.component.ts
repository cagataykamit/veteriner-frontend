import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import type { Observable } from 'rxjs';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { WhatsAppConnectionDto } from '@/app/entities/whatsapp/models/whatsapp.model';
import { WhatsAppService } from '@/app/entities/whatsapp/services/whatsapp.service';
import { whatsAppConnectionStatus, whatsAppQualityLabel } from '@/app/entities/whatsapp/utils/whatsapp-labels';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { copyTextToClipboard } from '@/app/shared/utils/clipboard.utils';

/**
 * WhatsApp hesabı kartı (ADR-057 K1): kliniğin Meta hesabındaki numara ve hesap kimliği, kalıcı erişim belirteci ve uygulama gizli
 * anahtarıyla bağlanır. Belirteç sunucuda şifreli kalır; panele yalnız son dört karakteri gelir. Webhook adresi ve doğrulama belirteci
 * Meta uygulamasına yapıştırılmak üzere gösterilir (e-belge entegratör kartının deseni).
 */
@Component({
    selector: 'app-whatsapp-connection-card',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, InputTextModule, MessageModule, AppStatusTagComponent, TrDateTimePipe, ReadOnlyReasonDirective],
    template: `
        <div class="card mb-4" data-testid="whatsapp-connection">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h5 class="m-0">WhatsApp hesabı</h5>
                <app-status-tag [label]="status().label" [severity]="status().severity" />
            </div>
            <p class="text-sm text-muted-color mt-0 mb-4">
                Hatırlatmalar kliniğinizin kendi WhatsApp Business numarasından, kliniğinizin adıyla gider. İleti ücretini Meta'ya kendi hesabınızdan ödersiniz. Belirteç şifreli saklanır, bir daha gösterilmez.
            </p>

            @if (connection().sendingBlockedReason; as reason) {
                <p-message severity="warn" class="w-full mb-4" role="alert" data-testid="whatsapp-blocked">
                    <span class="text-sm"><span class="font-medium">Otomatik gönderim durdu.</span> {{ reason }}</span>
                </p-message>
            }
            @if (actionError()) {
                <p class="text-danger text-sm mt-0 mb-3" role="alert">{{ actionError() }}</p>
            }

            @if (connection().status === 'Connected') {
                <dl class="grid grid-cols-12 gap-x-4 gap-y-2 m-0 text-sm" data-testid="whatsapp-connection-details">
                    <dt class="col-span-12 sm:col-span-4 text-muted-color">Numara</dt>
                    <dd class="col-span-12 sm:col-span-8 m-0">{{ connection().displayPhoneNumber ?? connection().phoneNumberId }}</dd>
                    @if (connection().verifiedName) {
                        <dt class="col-span-12 sm:col-span-4 text-muted-color">Görünen ad</dt>
                        <dd class="col-span-12 sm:col-span-8 m-0">{{ connection().verifiedName }}</dd>
                    }
                    <dt class="col-span-12 sm:col-span-4 text-muted-color">Numara kalitesi</dt>
                    <dd class="col-span-12 sm:col-span-8 m-0">{{ quality() }}</dd>
                    <dt class="col-span-12 sm:col-span-4 text-muted-color">Günlük sınır</dt>
                    <dd class="col-span-12 sm:col-span-8 m-0">{{ connection().dailyRecipientLimit ? connection().dailyRecipientLimit + ' farklı kişi / 24 saat' : 'Sınırsız ya da okunamadı' }}</dd>
                    <dt class="col-span-12 sm:col-span-4 text-muted-color">Erişim belirteci</dt>
                    <dd class="col-span-12 sm:col-span-8 m-0">{{ connection().accessTokenMasked }}</dd>
                    @if (connection().lastVerifiedAtUtc) {
                        <dt class="col-span-12 sm:col-span-4 text-muted-color">Son sınama</dt>
                        <dd class="col-span-12 sm:col-span-8 m-0" [class.text-danger]="connection().lastVerificationOk === false">
                            {{ connection().lastVerifiedAtUtc | trDateTime }} · {{ connection().lastVerificationMessage }}
                        </dd>
                    }
                </dl>
            } @else if (connection().status === 'ReauthorizationRequired') {
                <p class="text-sm mt-0 mb-3">Meta erişim belirtecini kabul etmiyor ({{ connection().lastVerificationMessage }}). Yeni kalıcı belirteç üretip girin.</p>
            }

            @if (connection().status === 'Connected' && !formOpen()) {
                <div class="mt-4 flex flex-wrap justify-end gap-2">
                    <button pButton type="button" severity="secondary" [outlined]="true" [disabled]="busy()" (click)="verify()" data-testid="whatsapp-verify">
                        <i class="p-button-icon pi pi-check-circle"></i>Bağlantıyı sına
                    </button>
                    <button pButton type="button" severity="secondary" [disabled]="busy() || ro.mutationBlocked()" (click)="openForm()" data-testid="whatsapp-change-token">
                        <i class="p-button-icon pi pi-key"></i>Belirteci değiştir
                    </button>
                    <button pButton type="button" severity="danger" [text]="true" [disabled]="busy() || ro.mutationBlocked()" (click)="disconnect()">Bağlantıyı kopar</button>
                </div>
            }

            @if (connection().status !== 'Connected' || formOpen()) {
                <form class="mt-2 grid grid-cols-12 gap-4 max-w-3xl" (ngSubmit)="connect()" data-testid="whatsapp-credentials-form">
                    <div class="col-span-12 sm:col-span-6">
                        <label for="waPhoneNumberId" class="block text-sm font-medium text-muted-color mb-2">Numara kimliği (Phone Number ID)</label>
                        <input pInputText id="waPhoneNumberId" name="phoneNumberId" class="w-full" inputmode="numeric" autocomplete="off" [(ngModel)]="phoneNumberId" />
                    </div>
                    <div class="col-span-12 sm:col-span-6">
                        <label for="waBusinessAccountId" class="block text-sm font-medium text-muted-color mb-2">WhatsApp hesap kimliği (WABA ID)</label>
                        <input pInputText id="waBusinessAccountId" name="businessAccountId" class="w-full" inputmode="numeric" autocomplete="off" [(ngModel)]="businessAccountId" />
                    </div>
                    <div class="col-span-12">
                        <label for="waAccessToken" class="block text-sm font-medium text-muted-color mb-2">Kalıcı erişim belirteci</label>
                        <input pInputText id="waAccessToken" name="accessToken" type="password" class="w-full" autocomplete="off" spellcheck="false" [(ngModel)]="accessToken" />
                        <small class="block mt-1 text-muted-color">Meta Business ayarları › Sistem kullanıcıları › Belirteç oluştur (süresiz).</small>
                    </div>
                    <div class="col-span-12">
                        <label for="waAppSecret" class="block text-sm font-medium text-muted-color mb-2">Uygulama gizli anahtarı (App Secret)</label>
                        <input pInputText id="waAppSecret" name="appSecret" type="password" class="w-full" autocomplete="off" spellcheck="false" [(ngModel)]="appSecret" />
                        <small class="block mt-1 text-muted-color">
                            {{ connection().hasAppSecret ? 'Kayıtlı; değiştirmeyecekseniz boş bırakın.' : 'Meta uygulaması › Uygulama ayarları › Temel. Teslim durumları bununla doğrulanır.' }}
                        </small>
                    </div>
                    <div class="col-span-12 flex flex-wrap justify-end gap-2">
                        @if (formOpen()) {
                            <button pButton type="button" severity="secondary" [text]="true" [disabled]="busy()" (click)="closeForm()">Vazgeç</button>
                        }
                        <button pButton type="submit" [disabled]="!canSubmit() || busy() || ro.mutationBlocked()" appReadOnlyReason data-testid="whatsapp-connect">
                            <i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : 'pi pi-link'"></i>Bağla ve sına
                        </button>
                    </div>
                </form>
            }

            <div class="mt-5 pt-4 border-t border-surface" data-testid="whatsapp-webhook">
                <h6 class="mt-0 mb-1">Teslim bildirimleri (webhook)</h6>
                @if (connection().webhookVerifyToken; as verifyToken) {
                <p class="text-sm text-muted-color mt-0 mb-3">Meta uygulamanızın WhatsApp › Yapılandırma ekranına bu iki değeri yapıştırın ve "messages" alanına abone olun.</p>
                <div class="flex flex-col gap-3 max-w-3xl">
                    <div>
                        <span class="block text-sm font-medium text-muted-color mb-1">Geri arama adresi (Callback URL)</span>
                        @if (connection().webhookUrl; as url) {
                            <div class="flex items-center gap-2">
                                <code class="text-sm break-all grow">{{ url }}</code>
                                <button pButton type="button" severity="secondary" [text]="true" size="small" (click)="copy(url, 'Adres')" aria-label="Adresi kopyala"><i class="p-button-icon pi pi-copy"></i></button>
                            </div>
                        } @else {
                            <span class="text-sm text-danger">Sunucu ayarı eksik (WhatsApp:WebhookBaseUrl); destekle iletişime geçin.</span>
                        }
                    </div>
                    <div>
                        <span class="block text-sm font-medium text-muted-color mb-1">Doğrulama belirteci (Verify token)</span>
                        <div class="flex items-center gap-2">
                            <code class="text-sm break-all grow">{{ verifyToken }}</code>
                            <button pButton type="button" severity="secondary" [text]="true" size="small" (click)="copy(verifyToken, 'Belirteç')" aria-label="Doğrulama belirtecini kopyala"><i class="p-button-icon pi pi-copy"></i></button>
                        </div>
                    </div>
                    <p class="text-sm m-0" data-testid="whatsapp-webhook-status">
                        @if (connection().lastWebhookAtUtc) {
                            <i class="pi pi-check-circle text-green-600 mr-1"></i>Son bildirim {{ connection().lastWebhookAtUtc | trDateTime }}
                        } @else if (connection().webhookVerifiedAtUtc) {
                            <i class="pi pi-check-circle text-green-600 mr-1"></i>Meta adresi doğruladı; ilk bildirim bekleniyor.
                        } @else {
                            <i class="pi pi-clock text-muted-color mr-1"></i><span class="text-muted-color">Meta henüz adresi doğrulamadı.</span>
                        }
                    </p>
                    <!-- K8: gelen iletiler saklanmaz, sayılır; yanıtlar kliniğin WhatsApp'ında okunur. "İPTAL" / "DUR" izni kapatır. -->
                    <p class="text-sm text-muted-color mt-1 mb-0" data-testid="whatsapp-inbound">
                        Hasta sahibinden gelen ileti: {{ connection().inboundMessageCount }}
                        @if (connection().lastInboundAtUtc) {
                            (son {{ connection().lastInboundAtUtc | trDateTime }})
                        }
                        · İletiler burada saklanmaz; "İPTAL" ya da "DUR" yazanın WhatsApp izni kendiliğinden kapanır.
                    </p>
                </div>
                } @else {
                    <p class="text-sm text-muted-color m-0" data-testid="whatsapp-webhook-pending">Geri arama adresi ve doğrulama belirteci hesap bağlanınca burada görünür.</p>
                }
            </div>
        </div>
    `
})
export class WhatsAppConnectionCardComponent {
    readonly clinicId = input.required<string>();
    readonly connection = input.required<WhatsAppConnectionDto>();
    readonly connectionChange = output<WhatsAppConnectionDto>();
    /** Kopma sonrası sayfa bağlantıyı yeniden yükler. */
    readonly disconnected = output<void>();

    private readonly service = inject(WhatsAppService);
    private readonly messages = inject(MessageService);
    private readonly destroyRef = inject(DestroyRef);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly busy = signal(false);
    readonly actionError = signal<string | null>(null);
    readonly formOpen = signal(false);
    readonly status = computed(() => whatsAppConnectionStatus(this.connection()));
    readonly quality = computed(() => whatsAppQualityLabel(this.connection().qualityRating));

    phoneNumberId = '';
    businessAccountId = '';
    accessToken = '';
    appSecret = '';

    canSubmit(): boolean {
        return !!this.phoneNumberId.trim() && !!this.businessAccountId.trim() && !!this.accessToken.trim() && (!!this.appSecret.trim() || this.connection().hasAppSecret);
    }

    openForm(): void {
        this.phoneNumberId = this.connection().phoneNumberId ?? '';
        this.businessAccountId = this.connection().businessAccountId ?? '';
        this.formOpen.set(true);
    }

    closeForm(): void {
        this.accessToken = '';
        this.appSecret = '';
        this.formOpen.set(false);
    }

    /** Belirteç sunucuda Meta'ya sorularak sınanır; başarıda gizli alanlar temizlenir (panelde tutulmaz). */
    connect(): void {
        if (!this.canSubmit()) {
            return;
        }

        this.run(
            this.service.connect(this.clinicId(), {
                phoneNumberId: this.phoneNumberId.trim(),
                businessAccountId: this.businessAccountId.trim(),
                accessToken: this.accessToken.trim(),
                appSecret: this.appSecret.trim()
            }),
            (c) => {
                this.closeForm();
                this.connectionChange.emit(c);
                this.messages.add({ severity: 'success', summary: 'WhatsApp bağlandı', detail: c.lastVerificationMessage ?? undefined, life: 5000 });
            },
            'WhatsApp hesabı bağlanamadı.'
        );
    }

    verify(): void {
        this.run(
            this.service.verify(this.clinicId()),
            (c) => {
                this.connectionChange.emit(c);
                this.messages.add({ severity: c.lastVerificationOk ? 'success' : 'warn', summary: 'Bağlantı sınandı', detail: c.lastVerificationMessage ?? undefined, life: 5000 });
            },
            'Bağlantı sınanamadı.'
        );
    }

    disconnect(): void {
        this.run(this.service.disconnect(this.clinicId()), () => this.disconnected.emit(), 'Bağlantı koparılamadı.');
    }

    copy(text: string, what: string): void {
        void copyTextToClipboard(text).then((ok) =>
            this.messages.add(ok ? { severity: 'success', summary: `${what} kopyalandı`, life: 2000 } : { severity: 'warn', summary: 'Kopyalanamadı; elle seçip kopyalayın.', life: 4000 })
        );
    }

    private run<T>(call$: Observable<T>, next: (value: T) => void, fallback: string): void {
        this.busy.set(true);
        this.actionError.set(null);
        call$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (value) => {
                this.busy.set(false);
                next(value);
            },
            error: (e: unknown) => {
                this.busy.set(false);
                this.actionError.set(panelHttpFailureMessage(e, fallback));
            }
        });
    }
}
