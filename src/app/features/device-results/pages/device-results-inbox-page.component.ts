import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { AuthService } from '@/app/core/auth/auth.service';
import { DEVICE_BRIDGES_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { DEVICE_BRIDGES_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { DeviceResultPreviewComponent } from '@/app/entities/device/components/device-result-preview.component';
import { DEVICE_RESULT_KIND_IMAGE, DEVICE_RESULT_UNMATCHED, type DeviceResultListItemDto } from '@/app/entities/device/models/device.model';
import { DeviceResultsService } from '@/app/entities/device/services/device-results.service';
import { deviceResultContentText, deviceResultKindLabel } from '@/app/entities/device/utils/device-labels.utils';
import { AppPlanUpgradeNoticeComponent } from '@/app/entities/subscription/components/app-plan-upgrade-notice.component';
import { DeviceResultDialogComponent, type DeviceResultDialogMode, type DeviceResultDialogOutcome } from '@/app/features/device-results/components/device-result-dialog.component';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatDateTimeDisplay } from '@/app/shared/utils/date.utils';

const PAGE_SIZE = 20;

/**
 * Eşleşmeyen cihaz sonuçları kutusu (ADR-059, `DEVICE_INTEGRATION_API_CONTRACT.md` §5): cihaz numarasıyla hastaya kendiliğinden
 * bağlanamayan lab ve görüntü sonuçları. Satırdan ayrıntı açılır, sonuç hastaya bağlanır ya da yok sayılır. Ayrıştırılamayan (ham)
 * sonuç yalnız yok sayılır. Kutu sayfalıdır; bağlanan ya da yok sayılan satır listeden çıkar.
 */
@Component({
    selector: 'app-device-results-inbox-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        RouterLink,
        ButtonModule,
        MessageModule,
        TableModule,
        AppPageHeaderComponent,
        AppLoadingStateComponent,
        AppEmptyStateComponent,
        AppErrorStateComponent,
        AppPlanUpgradeNoticeComponent,
        DeviceResultPreviewComponent,
        DeviceResultDialogComponent
    ],
    template: `
        <app-page-header
            title="Eşleşmeyen cihaz sonuçları"
            description="Cihaz numarası olmadan ya da tanınmayan numarayla gelen sonuçlar. Doğru hastaya bağlayın; yanlış ya da gereksiz olanı yok sayın."
        />

        @if (planLocked()) {
            <section class="card mb-4" data-testid="device-results-locked">
                <app-plan-upgrade-notice feature="DeviceIntegration" detail="Kutudaki sonuçlar silinmedi; paket açılınca yeni sonuçlar yeniden gelir." />
            </section>
        }

        @if (message(); as m) {
            <p-message [severity]="m.severity" class="w-full mb-4" role="status" data-testid="device-results-message">
                <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>{{ m.text }}</span>
                    @if (m.link) {
                        <a [routerLink]="m.link" class="font-medium text-inherit underline">Kayda git</a>
                    }
                </span>
            </p-message>
        }

        <div class="card">
            @if (loading()) {
                <app-loading-state message="Cihaz sonuçları yükleniyor…" />
            } @else if (error(); as e) {
                <app-error-state [detail]="e" (retry)="load()" />
            } @else if (items().length === 0) {
                <app-empty-state message="Eşleşmeyen cihaz sonucu yok." hint="Cihazda hasta kimliği alanına hastanın cihaz numarası girildiğinde sonuç hasta kartına kendiliğinden gelir." />
                @if (canManageBridges) {
                    <p class="mt-3 mb-0 text-center text-sm"><a [routerLink]="bridgesRoute" class="text-primary font-medium no-underline">Cihazlar ve köprü</a></p>
                }
            } @else {
                <p class="mt-0 mb-3 text-sm text-muted-color" data-testid="device-results-total">{{ total() }} sonuç bekliyor.</p>
                <div class="overflow-x-auto table-stack-phone">
                    <p-table [value]="items()" [tableStyle]="{ 'min-width': '60rem' }" [rowHover]="true" data-testid="device-results-table">
                        <ng-template #header>
                            <tr>
                                <th style="width: 5rem"><span class="sr-only">Önizleme</span></th>
                                <th>Cihaz</th>
                                <th>Geliş</th>
                                <th>Cihazdaki hasta</th>
                                <th>Aday numaralar</th>
                                <th>İçerik</th>
                                <th style="width: 15rem"><span class="sr-only">İşlem</span></th>
                            </tr>
                        </ng-template>
                        <ng-template #body let-r>
                            <tr data-testid="device-result-row">
                                <td>
                                    <div class="flex items-center gap-3">
                                        @if (isImage(r) && r.hasPreview) {
                                            <app-device-result-preview [resultId]="r.id" [size]="56" [alt]="kindLabel(r) + ' önizlemesi'" />
                                        } @else {
                                            <span class="inline-flex items-center justify-center w-14 h-14 shrink-0 rounded-border bg-surface-100 dark:bg-surface-800" aria-hidden="true">
                                                <i [class]="isImage(r) ? 'pi pi-image text-muted-color' : r.isParsed ? 'pi pi-chart-bar text-muted-color' : 'pi pi-file text-muted-color'"></i>
                                            </span>
                                        }
                                        <span class="font-medium sm:hidden">{{ kindLabel(r) }} · {{ r.deviceName }}</span>
                                    </div>
                                </td>
                                <td data-label="Cihaz" class="table-stack-phone-hide">
                                    <div class="font-medium">{{ kindLabel(r) }} · {{ r.deviceName }}</div>
                                    @if (r.bridgeName) {
                                        <small class="text-muted-color">{{ r.bridgeName }}</small>
                                    }
                                </td>
                                <td data-label="Geliş" class="whitespace-nowrap">{{ fmt(r.receivedAtUtc) }}</td>
                                <td data-label="Cihazdaki hasta">
                                    @if (r.devicePatientName || r.devicePatientId) {
                                        <div class="break-words">{{ r.devicePatientName || '—' }}</div>
                                        @if (r.devicePatientId) {
                                            <small class="text-muted-color font-mono">{{ r.devicePatientId }}</small>
                                        }
                                    } @else {
                                        <span class="text-muted-color">Bilgi yok</span>
                                    }
                                </td>
                                <td data-label="Aday numaralar" class="text-sm break-words"><span class="font-mono">{{ r.candidateCodes.length ? r.candidateCodes.join(', ') : '—' }}</span></td>
                                <td data-label="İçerik">
                                    @if (r.isParsed) {
                                        {{ contentText(r) }}
                                    } @else {
                                        <span class="text-amber-700 dark:text-amber-300" data-testid="device-result-raw-only-row"><i class="pi pi-exclamation-triangle mr-1" aria-hidden="true"></i>{{ contentText(r) }}</span>
                                    }
                                </td>
                                <td class="text-right whitespace-nowrap max-sm:pt-2">
                                    <button pButton type="button" size="small" class="p-button-text" (click)="open(r, 'detail')" data-testid="device-result-detail"><i class="pi pi-search"></i>Ayrıntı</button>
                                    @if (canAct()) {
                                        <button pButton type="button" size="small" class="p-button-text" [disabled]="!r.isParsed" [attr.title]="r.isParsed ? null : 'Biçim çözülemediği için bağlanamaz'" (click)="open(r, 'link')" data-testid="device-result-link"><i class="pi pi-link"></i>Bağla</button>
                                        <button pButton type="button" size="small" class="p-button-text p-button-secondary" (click)="open(r, 'dismiss')" data-testid="device-result-dismiss"><i class="pi pi-eye-slash"></i>Yok say</button>
                                    }
                                </td>
                            </tr>
                        </ng-template>
                    </p-table>
                </div>
                @if (totalPages() > 1) {
                    <div class="flex items-center justify-end gap-2 mt-3">
                        <button pButton type="button" severity="secondary" size="small" [disabled]="page() <= 1" (click)="goTo(page() - 1)" aria-label="Önceki sayfa"><i class="pi pi-chevron-left"></i></button>
                        <span class="text-sm text-muted-color">{{ page() }} / {{ totalPages() }}</span>
                        <button pButton type="button" severity="secondary" size="small" [disabled]="page() >= totalPages()" (click)="goTo(page() + 1)" aria-label="Sonraki sayfa"><i class="pi pi-chevron-right"></i></button>
                    </div>
                }
            }
        </div>

        <app-device-result-dialog [(item)]="selected" [(mode)]="mode" (done)="onDone($event)" />
    `
})
export class DeviceResultsInboxPageComponent implements OnInit {
    readonly bridgesRoute = DEVICE_BRIDGES_ROUTE;
    private readonly service = inject(DeviceResultsService);
    private readonly ro = inject(TenantReadOnlyContextService);
    readonly canManageBridges = inject(AuthService).hasOperationClaim(DEVICE_BRIDGES_MANAGE_CLAIM);

    readonly items = signal<DeviceResultListItemDto[]>([]);
    readonly total = signal(0);
    readonly totalPages = signal(0);
    readonly page = signal(1);
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly selected = signal<DeviceResultListItemDto | null>(null);
    readonly mode = signal<DeviceResultDialogMode>('detail');
    readonly message = signal<{ text: string; severity: 'success'; link: string[] | null } | null>(null);

    readonly planLocked = computed(() => this.ro.lockedPlanFeature('DeviceIntegration') !== null);
    /** Bağlama ve yok sayma kayıt yazar; salt okunur abonelikte kapalı. */
    readonly canAct = computed(() => !this.ro.mutationBlocked());

    readonly kindLabel = deviceResultKindLabel;
    readonly contentText = deviceResultContentText;
    readonly fmt = (utc: string) => formatDateTimeDisplay(utc);

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service.list({ status: DEVICE_RESULT_UNMATCHED, page: this.page(), pageSize: PAGE_SIZE }).subscribe({
            next: (r) => {
                this.items.set([...r.items]);
                this.total.set(r.totalItems);
                this.totalPages.set(r.totalPages);
                this.loading.set(false);

                // Son sayfadaki son satır işlenince boş sayfada kalınmaz.
                if (r.items.length === 0 && this.page() > 1) {
                    this.goTo(this.page() - 1);
                }
            },
            error: (e: unknown) => {
                this.error.set(panelHttpFailureMessage(e, 'Cihaz sonuçları yüklenemedi.'));
                this.loading.set(false);
            }
        });
    }

    goTo(page: number): void {
        this.page.set(page);
        this.load();
    }

    isImage(r: DeviceResultListItemDto): boolean {
        return r.kind === DEVICE_RESULT_KIND_IMAGE;
    }

    open(r: DeviceResultListItemDto, mode: DeviceResultDialogMode): void {
        this.message.set(null);
        this.mode.set(mode);
        this.selected.set(r);
    }

    onDone(outcome: DeviceResultDialogOutcome): void {
        const item = outcome.item;

        if (outcome.kind === 'linked') {
            const link = item.labResultId ? ['/panel/lab-results', item.labResultId] : item.imagingRecordId ? ['/panel/imaging', item.imagingRecordId] : null;

            this.message.set({ text: item.petName ? `Sonuç hastaya bağlandı: ${item.petName}.` : 'Sonuç hastaya bağlandı.', severity: 'success', link });
        } else {
            this.message.set({ text: 'Sonuç yok sayıldı.', severity: 'success', link: null });
        }

        this.load();
    }
}
