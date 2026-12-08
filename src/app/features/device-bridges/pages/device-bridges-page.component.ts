import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { AuthService } from '@/app/core/auth/auth.service';
import { DEVICE_RESULTS_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { DEVICE_RESULTS_ROUTE, SETTINGS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { DeviceBridgeListenerVm, DeviceBridgeVm } from '@/app/entities/device/models/device.model';
import { DeviceBridgesService, type DeviceBridgeKeyVm, type DeviceBridgeListVm } from '@/app/entities/device/services/device-bridges.service';
import { DEVICE_BRIDGE_OFFLINE_HINT, deviceBridgeStatus, deviceListenerKindLabel, deviceListenerModeLabel, deviceListenerStatusLabel } from '@/app/entities/device/utils/device-labels.utils';
import { AppPlanUpgradeNoticeComponent } from '@/app/entities/subscription/components/app-plan-upgrade-notice.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatDateTimeDisplay } from '@/app/shared/utils/date.utils';

const NAME_MAX = 100;
/** Köprü kurulum paketi (imzasız zip); panelle aynı adreste sunucu dosyası olarak durur, her sürümde aynı ad. */
const BRIDGE_PACKAGE_URL = '/indir/VetinityKopru.zip';

/**
 * Ayarlar > Cihazlar ve köprü (ADR-059, `DEVICE_INTEGRATION_API_CONTRACT.md` §3): klinikteki köprü bilgisayarlarının durumu, ekleme,
 * anahtar yenileme ve iptal. Açık anahtar yalnız ekleme ve yenileme yanıtında gelir; ekranda bir kez gösterilir, hiçbir yerde saklanmaz.
 * Köprü bilgisayarı yalnız klinik açıkken çalışır; kapalı köprü hata değil, son görülme saatiyle gösterilir. Ekleme pakette
 * `DeviceIntegration` ister; liste ve iptal her pakette açıktır.
 */
@Component({
    selector: 'app-device-bridges-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        FormsModule,
        RouterLink,
        ButtonModule,
        ConfirmDialogModule,
        InputTextModule,
        MessageModule,
        AppPageHeaderComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppPlanUpgradeNoticeComponent,
        AppStatusTagComponent
    ],
    providers: [ConfirmationService],
    template: `
        <app-page-header
            [categoryLink]="settingsRoute"
            categoryLinkLabel="Ayarlar"
            title="Cihazlar ve köprü"
            description="Klinikteki köprü bilgisayarı röntgen, hemogram ve biyokimya cihazlarından gelen sonuçları alır ve hasta kartına aktarır. Köprü yalnız dışarıya gönderir; sunucu kliniğin ağına bağlanmaz."
        />

        @if (planLocked()) {
            <section class="card mb-4" data-testid="device-bridges-locked">
                <app-plan-upgrade-notice
                    feature="DeviceIntegration"
                    [detail]="hasBridges() ? 'Mevcut köprüler listede kalır ve iptal edilebilir; yeni sonuç yüklenmez.' : 'Röntgen, hemogram ve biyokimya sonuçları cihazdan hasta kartına kendiliğinden gelir.'"
                />
            </section>
        }

        @if (revealed(); as r) {
            <section class="card mb-4 border border-amber-400" aria-labelledby="bridgeKeyTitle" data-testid="bridge-key-revealed">
                <h5 id="bridgeKeyTitle" class="mt-0">Köprü anahtarı: {{ r.bridge.name }}</h5>
                <p-message severity="warn" class="w-full mb-3" role="alert">Bu anahtar bir daha gösterilmeyecek. Kurulumda yapıştırmak için şimdi kopyalayın; kaybederseniz "Anahtarı yenile" deyin.</p-message>
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 lg:col-span-7 min-w-0">
                        <label for="bridgeKeyPlain" class="block text-sm font-medium mb-1">Anahtar</label>
                        <div class="flex flex-wrap items-center gap-2 mb-3">
                            <input id="bridgeKeyPlain" pInputText readonly class="flex-1 min-w-0 font-mono" [value]="r.plainTextKey" (focus)="selectAll($event)" data-testid="bridge-key-plain" />
                            <button pButton type="button" severity="secondary" (click)="copyKey(r.plainTextKey)" data-testid="bridge-key-copy"><i class="pi pi-copy"></i>{{ copied() ? 'Kopyalandı' : 'Kopyala' }}</button>
                        </div>
                        <button pButton type="button" (click)="dismissRevealed()" data-testid="bridge-key-dismiss"><i class="pi pi-check"></i>Kaydettim, kapat</button>
                    </div>
                    <div class="col-span-12 lg:col-span-5 min-w-0" data-testid="bridge-setup-steps">
                        <h6 class="m-0 mb-2 field-label">Kurulum</h6>
                        <ol class="m-0 pl-5 list-decimal space-y-1 text-sm">
                            <li>Kurulum paketini köprü bilgisayarına indirip bir klasöre açın. Tarayıcı "sık indirilmiyor" derse "Sakla" deyin.</li>
                            <li>PowerShell'i yönetici olarak açın ve klasördeki <span class="font-mono">kur.ps1</span> betiğini çalıştırın.</li>
                            <li>Anahtar sorulunca bu anahtarı yapıştırıp Enter'a basın.</li>
                            <li>Bir dakika içinde köprü bu listede "Çevrimiçi" görünür.</li>
                        </ol>
                        <a pButton [href]="packageUrl" download severity="secondary" [outlined]="true" size="small" class="mt-3" data-testid="bridge-package-download"><i class="pi pi-download"></i>Kurulum paketini indir</a>
                    </div>
                </div>
            </section>
        }

        @if (loading()) {
            <app-loading-state message="Köprüler yükleniyor…" />
        } @else if (error(); as err) {
            <app-error-state [detail]="err" (retry)="reload()" />
        } @else if (data(); as d) {
            @if (canManageResults && d.unmatchedResultCount > 0) {
                <p-message severity="warn" class="w-full mb-4" data-testid="device-unmatched-link">
                    <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>Hastaya bağlanamayan {{ d.unmatchedResultCount }} cihaz sonucu var.</span>
                        <a [routerLink]="resultsRoute" class="font-medium text-inherit underline">Eşleşmeyen sonuçları aç</a>
                    </span>
                </p-message>
            }

            <div class="grid grid-cols-12 gap-4">
                <section class="card col-span-12 xl:col-span-8 mb-0 min-w-0" aria-labelledby="bridgesTitle">
                    <h5 id="bridgesTitle" class="mt-0">Köprüler</h5>
                    @if (listMessage(); as m) {
                        <p-message [severity]="m.severity" class="w-full mb-3" role="status">{{ m.text }}</p-message>
                    }
                    @if (items().length === 0) {
                        <p class="m-0 text-sm text-muted-color" data-testid="device-bridges-empty">Henüz köprü yok. Cihaz sonuçlarını almak için köprü bilgisayarını ekleyin.</p>
                    } @else {
                        <ul class="list-none m-0 p-0 flex flex-col gap-3">
                            @for (b of items(); track b.id) {
                                @let st = status(b);
                                <li class="rounded-border border border-surface-200 dark:border-surface-700 p-4 min-w-0" [class.opacity-70]="b.isRevoked" data-testid="device-bridge-row">
                                    <div class="flex flex-wrap items-start justify-between gap-3">
                                        <div class="min-w-0">
                                            <div class="font-semibold text-surface-900 dark:text-surface-0 break-words">{{ b.name }}</div>
                                            <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="device-bridge-status">
                                                <app-status-tag [label]="st.label" [severity]="st.severity" [icon]="statusIcon(b)" />
                                                @if (st.detail) {
                                                    <span class="text-sm text-muted-color">— {{ st.detail }}</span>
                                                }
                                            </div>
                                        </div>
                                        @if (!b.isRevoked) {
                                            <div class="flex flex-wrap gap-2">
                                                <button pButton type="button" severity="secondary" [outlined]="true" size="small" [disabled]="busy()" (click)="confirmRotate(b)" data-testid="device-bridge-rotate"><i class="pi pi-refresh"></i>Anahtarı yenile</button>
                                                <button pButton type="button" severity="danger" [outlined]="true" size="small" [disabled]="busy()" (click)="confirmRevoke(b)" data-testid="device-bridge-revoke"><i class="pi pi-ban"></i>İptal et</button>
                                            </div>
                                        }
                                    </div>

                                    @if (!b.isRevoked && b.connection === 'offline') {
                                        <p class="mt-2 mb-0 text-sm text-muted-color" data-testid="device-bridge-offline-hint"><i class="pi pi-info-circle mr-1" aria-hidden="true"></i>{{ offlineHint }}</p>
                                    }
                                    @if (!b.isRevoked && b.connection === 'never') {
                                        <p class="mt-2 mb-0 text-sm text-muted-color">Kurulumda bu köprünün anahtarı girilince durum "Çevrimiçi" olur. Anahtarı kaybettiyseniz "Anahtarı yenile" deyin.</p>
                                    }

                                    <dl [class]="fieldGridClass">
                                        <div>
                                            <dt>Son görülme</dt>
                                            <dd>{{ b.lastSeenAtUtc ? fmt(b.lastSeenAtUtc) : 'Hiç bağlanmadı' }}</dd>
                                        </div>
                                        <div>
                                            <dt>Kuyruk</dt>
                                            <dd>{{ b.queueLength == null ? '—' : b.queueLength === 0 ? 'Bekleyen kayıt yok' : b.queueLength + ' kayıt gönderilmeyi bekliyor' }}</dd>
                                        </div>
                                        <div>
                                            <dt>Bilgisayar</dt>
                                            <dd>{{ b.machineName || '—' }}</dd>
                                        </div>
                                        <div>
                                            <dt>Sürüm</dt>
                                            <dd>{{ b.bridgeVersion || '—' }}</dd>
                                        </div>
                                        <div>
                                            <dt>Anahtar</dt>
                                            <dd class="font-mono text-sm">{{ b.keyPrefix }}… <span class="font-sans text-muted-color">· {{ fmt(b.keyIssuedAtUtc) }}</span></dd>
                                        </div>
                                        @if (b.isRevoked && b.revokedAtUtc) {
                                            <div>
                                                <dt>İptal</dt>
                                                <dd>{{ fmt(b.revokedAtUtc) }}</dd>
                                            </div>
                                        }
                                    </dl>

                                    @if (b.lastError) {
                                        <div class="mt-3 rounded-border border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300" data-testid="device-bridge-last-error">
                                            <span class="font-medium">Son hata</span>{{ b.lastErrorAtUtc ? ' · ' + fmt(b.lastErrorAtUtc) : '' }}
                                            <span class="block break-words">{{ b.lastError }}</span>
                                        </div>
                                    }

                                    @if (b.listeners.length > 0) {
                                        <div class="mt-3">
                                            <h6 class="m-0 mb-1 field-label">Dinlenen cihazlar</h6>
                                            <ul class="list-none m-0 p-0 flex flex-col gap-1" data-testid="device-bridge-listeners">
                                                @for (l of b.listeners; track $index) {
                                                    <li class="text-sm break-words">
                                                        <span class="font-medium">{{ l.deviceName || listenerKind(l.kind) }}</span>
                                                        <span class="text-muted-color"> · {{ listenerText(l) }}</span>
                                                    </li>
                                                }
                                            </ul>
                                        </div>
                                    }
                                </li>
                            }
                        </ul>
                    }
                </section>

                <div class="col-span-12 xl:col-span-4 min-w-0 flex flex-col gap-4">
                    @if (!planLocked()) {
                        <section class="card mb-0" aria-labelledby="newBridgeTitle">
                            <h5 id="newBridgeTitle" class="mt-0">Köprü ekle</h5>
                            @if (ro.mutationBlocked()) {
                                <p class="m-0 text-sm text-amber-700 dark:text-amber-300" role="status">Abonelik durumu nedeniyle yeni köprü eklenemez.</p>
                            } @else if (!clinicSelected) {
                                <p class="m-0 text-sm text-muted-color" role="status">Köprü bir kliniğe bağlıdır; eklemek için üstten bir klinik seçin.</p>
                            } @else if (activeCount() >= d.maxActivePerClinic) {
                                <p class="m-0 text-sm text-muted-color" role="status">Bir klinikte en fazla {{ d.maxActivePerClinic }} etkin köprü olabilir; kullanılmayan bir köprüyü iptal edin.</p>
                            } @else {
                                <form class="flex flex-col gap-3" (ngSubmit)="create()">
                                    <div class="flex flex-col gap-1">
                                        <label for="bridgeName" class="text-sm font-medium">Ad</label>
                                        <input id="bridgeName" name="bridgeName" pInputText [maxlength]="nameMax" [ngModel]="name()" (ngModelChange)="name.set($event)" placeholder="Örn. Laboratuvar bilgisayarı" data-testid="bridge-name" />
                                        <small class="text-muted-color">Köprünün kurulduğu bilgisayarı tanımak için. Bu klinikte {{ activeCount() }} / {{ d.maxActivePerClinic }} etkin köprü var.</small>
                                    </div>
                                    @if (createError(); as m) {
                                        <p-message severity="error" class="w-full" role="alert">{{ m }}</p-message>
                                    }
                                    <div>
                                        <button pButton type="submit" [disabled]="!canSubmit()" data-testid="bridge-create"><i class="pi pi-plus"></i>Köprü ekle</button>
                                    </div>
                                </form>
                            }
                            <p class="mt-4 mb-0 text-sm">
                                <a [href]="packageUrl" download class="text-primary font-medium no-underline" data-testid="bridge-package-link"><i class="pi pi-download mr-1" aria-hidden="true"></i>Kurulum paketini indir</a>
                                <span class="text-muted-color"> · Windows 10/11, yaklaşık 33 MB</span>
                            </p>
                        </section>
                    }

                    <section class="card mb-0" aria-labelledby="howTitle">
                        <h5 id="howTitle" class="mt-0">Nasıl çalışır</h5>
                        <ul class="m-0 pl-5 list-disc space-y-1 text-sm">
                            <li>Cihazda hasta kimliği alanına hastanın <span class="font-medium">cihaz numarası</span> yazılır; sonuç o hastanın kartına kendiliğinden gelir. Numara hasta kartında alınır.</li>
                            <li>Numarasız ya da tanınmayan sonuç "Eşleşmeyen sonuçlar" kutusuna düşer; oradan hastaya bağlanır ya da yok sayılır.</li>
                            <li>Köprü bilgisayarı kapalıyken sonuç gelmez. Bilgisayarı cihazlardan önce açın; açılınca hizmet kendiliğinden başlar.</li>
                            <li>Anahtar sızdıysa ya da bilgisayar değiştiyse anahtarı yenileyin ya da köprüyü iptal edin.</li>
                        </ul>
                    </section>
                </div>
            </div>
        }

        <p-confirmdialog [style]="{ width: 'min(34.2858rem, 95vw)' }" />
    `
})
export class DeviceBridgesPageComponent implements OnInit {
    readonly settingsRoute = SETTINGS_ROUTE;
    readonly resultsRoute = DEVICE_RESULTS_ROUTE;
    readonly nameMax = NAME_MAX;
    readonly offlineHint = DEVICE_BRIDGE_OFFLINE_HINT;
    readonly packageUrl = BRIDGE_PACKAGE_URL;
    /** Etiket üstte, değer altta; dar ekranda tek, genişte iki sütun. */
    protected readonly fieldGridClass = 'm-0 mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 [&_dt]:field-label [&_dt]:mb-0.5 [&_dd]:m-0 [&_dd]:break-words';

    private readonly service = inject(DeviceBridgesService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly auth = inject(AuthService);
    readonly ro = inject(TenantReadOnlyContextService);
    readonly canManageResults = this.auth.hasOperationClaim(DEVICE_RESULTS_MANAGE_CLAIM);
    /** Tüm klinikler görünümünde ekleme klinik ister (400 `DeviceBridges.ClinicScopeRequired`). */
    readonly clinicSelected = !!this.auth.getClinicId();

    readonly data = signal<DeviceBridgeListVm | null>(null);
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly name = signal('');
    readonly saving = signal(false);
    readonly busy = signal(false);
    readonly createError = signal<string | null>(null);
    readonly listMessage = signal<{ text: string; severity: 'success' | 'error' } | null>(null);
    /** Yalnız bellekte; kapatılınca ya da sayfadan çıkınca kaybolur. */
    readonly revealed = signal<DeviceBridgeKeyVm | null>(null);
    readonly copied = signal(false);

    /** Paket kararı sunucudadır: liste yanıtındaki `featureEnabled` ya da erişim durumundaki kilit. */
    readonly planLocked = computed(() => this.data()?.featureEnabled === false || this.ro.lockedPlanFeature('DeviceIntegration') !== null);
    /** Etkin köprüler önce, sonra iptal edilenler. */
    readonly items = computed(() => [...(this.data()?.items ?? [])].sort((a, b) => Number(a.isRevoked) - Number(b.isRevoked)));
    readonly hasBridges = computed(() => this.items().length > 0);
    readonly activeCount = computed(() => this.items().filter((b) => !b.isRevoked).length);
    readonly canSubmit = computed(() => !this.saving() && this.name().trim().length > 0);

    readonly listenerKind = deviceListenerKindLabel;
    fmt = (utc: string) => formatDateTimeDisplay(utc);
    status = (b: DeviceBridgeVm) => deviceBridgeStatus(b);

    ngOnInit(): void {
        this.reload();
    }

    reload(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service.list().subscribe({
            next: (d) => {
                this.data.set(d);
                this.loading.set(false);
            },
            error: (err: unknown) => {
                this.error.set(panelHttpFailureMessage(err, 'Köprüler yüklenemedi.'));
                this.loading.set(false);
            }
        });
    }

    statusIcon(b: DeviceBridgeVm): string | undefined {
        if (b.isRevoked) {
            return 'pi pi-ban';
        }

        return b.connection === 'online' ? 'pi pi-check-circle' : b.connection === 'offline' ? 'pi pi-power-off' : 'pi pi-clock';
    }

    /** "DICOM · port 104 · AE VETINITY · dinliyor". */
    listenerText(l: DeviceBridgeListenerVm): string {
        return [l.deviceName ? deviceListenerKindLabel(l.kind) : null, l.port != null ? `port ${l.port}` : null, l.aeTitle ? `AE ${l.aeTitle}` : null, l.mode ? deviceListenerModeLabel(l.mode) : null, l.status ? deviceListenerStatusLabel(l.status) : null]
            .filter((x): x is string => !!x)
            .join(' · ');
    }

    create(): void {
        if (!this.canSubmit()) {
            return;
        }

        this.saving.set(true);
        this.createError.set(null);
        this.listMessage.set(null);
        this.service.create(this.name().trim()).subscribe({
            next: (created) => {
                this.saving.set(false);
                this.reveal(created);
                this.name.set('');
                this.reload();
            },
            error: (err: unknown) => {
                this.saving.set(false);
                this.createError.set(panelHttpFailureMessage(err, 'Köprü eklenemedi.'));
            }
        });
    }

    copyKey(key: string): void {
        void navigator.clipboard?.writeText(key).then(() => {
            this.copied.set(true);
            setTimeout(() => this.copied.set(false), 2000);
        });
    }

    selectAll(event: FocusEvent): void {
        (event.target as HTMLInputElement | null)?.select();
    }

    dismissRevealed(): void {
        this.revealed.set(null);
        this.copied.set(false);
    }

    confirmRotate(bridge: DeviceBridgeVm): void {
        this.confirmation.confirm({
            header: 'Anahtarı yenile',
            message: `"${bridge.name}" için yeni anahtar oluşturulur ve eski anahtar hemen çalışmaz. Köprü, yeni anahtar girilene kadar sonuçları kendi bilgisayarında bekletir. Geri alınamaz.`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Anahtarı yenile',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-warn',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () => this.rotate(bridge)
        });
    }

    confirmRevoke(bridge: DeviceBridgeVm): void {
        this.confirmation.confirm({
            header: 'Köprüyü iptal et',
            message: `"${bridge.name}" köprüsünden gelen istekler hemen reddedilir; gelmiş sonuçlar silinmez. İptal geri alınmaz, gerekirse yeni köprü eklersiniz.`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'İptal et',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-danger',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () => this.revoke(bridge)
        });
    }

    private reveal(key: DeviceBridgeKeyVm): void {
        this.copied.set(false);
        this.revealed.set(key);
    }

    private rotate(bridge: DeviceBridgeVm): void {
        this.busy.set(true);
        this.listMessage.set(null);
        this.service.rotateKey(bridge.id).subscribe({
            next: (key) => {
                this.busy.set(false);
                this.reveal(key);
                this.reload();
            },
            error: (err: unknown) => {
                this.busy.set(false);
                this.listMessage.set({ text: panelHttpFailureMessage(err, 'Anahtar yenilenemedi.'), severity: 'error' });
            }
        });
    }

    private revoke(bridge: DeviceBridgeVm): void {
        this.busy.set(true);
        this.listMessage.set(null);
        this.service.revoke(bridge.id).subscribe({
            next: () => {
                this.busy.set(false);

                if (this.revealed()?.bridge.id === bridge.id) {
                    this.dismissRevealed();
                }

                this.listMessage.set({ text: `"${bridge.name}" iptal edildi.`, severity: 'success' });
                this.reload();
            },
            error: (err: unknown) => {
                this.busy.set(false);
                this.listMessage.set({ text: panelHttpFailureMessage(err, 'Köprü iptal edilemedi.'), severity: 'error' });
            }
        });
    }
}
