import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ToastModule } from 'primeng/toast';
import { TENANT_ACCOUNTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantActionDialogComponent, type TenantActionSubmit } from '@/app/features/tenant-accounts/components/tenant-action-dialog.component';
import {
    TENANT_APPROVAL_MODE_LABELS,
    TENANT_CLOSED_DAYS_BEFORE_DELETION,
    TENANT_DELETION_STATUS_LABELS,
    TENANT_DELETION_STATUS_SEVERITIES,
    TENANT_INACTIVITY_DAYS,
    TENANT_STATUS_LABELS,
    TENANT_STATUS_SEVERITIES,
    type TenantAccountDetailDto,
    type TenantDeletionBlocker,
    type TenantDeletionRequestDto
} from '@/app/features/tenant-accounts/models/tenant-account.model';
import { TenantAccountsService } from '@/app/features/tenant-accounts/services/tenant-accounts.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatDateDisplay, formatDateTimeDisplay } from '@/app/shared/utils/date.utils';

type TenantAction = 'close' | 'reopen' | 'request' | 'approve' | 'cancel';

interface DialogConfig {
    header: string;
    intro: string;
    warning: string | null;
    confirmName: string | null;
    needsReason: boolean;
    reasonLabel: string;
    submitLabel: string;
    submitIcon: string;
    severity: 'danger' | 'warn' | 'primary' | 'secondary';
}

interface Condition {
    key: TenantDeletionBlocker;
    met: boolean;
    text: string;
}

const IRREVERSIBLE = 'Kalıcı silme geri alınamaz: hesabın bütün kayıtları, kullanıcıları ve dosyaları silinir. Geri dönüş yalnız silmeden hemen önce alınan yedekten yapılabilir.';

/**
 * Platform yöneticisi: tek klinik hesabı (ADR-058 K9). Hesabı kapat / yeniden aç; kapanıştan 30 gün sonra ve son 30 günde kullanım yoksa
 * kalıcı silme talebi; ikinci yönetici onayı (tek yöneticide 7 gün sonra kendi onayı); onaylı talepte sunucu komutu. Silme sunucuda yapılır.
 */
@Component({
    selector: 'app-tenant-account-detail-page',
    standalone: true,
    imports: [ButtonModule, ToastModule, AppPageHeaderComponent, AppLoadingStateComponent, AppErrorStateComponent, AppStatusTagComponent, TenantActionDialogComponent],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />
        <app-page-header [title]="detail()?.name ?? 'Klinik hesabı'" [categoryLink]="base" categoryLinkLabel="Klinik hesapları" />

        @if (loading() && !detail()) {
            <div class="card"><app-loading-state message="Hesap yükleniyor…" /></div>
        } @else if (error()) {
            <div class="card"><app-error-state [detail]="error()!" (retry)="load()" /></div>
        } @else if (detail(); as d) {
            <div class="card" data-testid="ta-summary">
                <div class="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <div class="flex flex-wrap items-center gap-2">
                        <app-status-tag [label]="statusLabels[d.status]" [severity]="statusSeverities[d.status]" data-testid="ta-status" />
                        @if (d.openRequest; as r) {
                            <app-status-tag [label]="deletionLabels[r.status]" [severity]="deletionSeverities[r.status]" />
                        }
                    </div>
                    <div class="flex flex-wrap gap-2">
                        @if (d.status === 'Active') {
                            <button pButton type="button" severity="warn" (click)="open('close')" data-testid="ta-close"><i class="p-button-icon pi pi-lock"></i>Hesabı kapat</button>
                        } @else {
                            <button pButton type="button" severity="secondary" (click)="open('reopen')" data-testid="ta-reopen"><i class="p-button-icon pi pi-lock-open"></i>Yeniden aç</button>
                            <button pButton type="button" severity="danger" [outlined]="true" [disabled]="!d.deletionEligibility.canRequest" (click)="open('request')" data-testid="ta-request">
                                <i class="p-button-icon pi pi-trash"></i>Kalıcı silme talebi
                            </button>
                        }
                    </div>
                </div>
                <dl class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 m-0 text-sm">
                    <div>
                        <dt class="text-muted-color">Açılış</dt>
                        <dd class="m-0">{{ date(d.createdAtUtc) }}</dd>
                    </div>
                    <div>
                        <dt class="text-muted-color">Son kullanım</dt>
                        <dd class="m-0" data-testid="ta-last-activity">{{ d.lastActivityAtUtc ? dateTime(d.lastActivityAtUtc) : 'Kayıt yok' }}</dd>
                    </div>
                    <div>
                        <dt class="text-muted-color">Personel / klinik</dt>
                        <dd class="m-0">{{ d.memberCount }} kişi · {{ d.clinicCount }} klinik</dd>
                    </div>
                    @if (d.closure; as c) {
                        <div>
                            <dt class="text-muted-color">Kapanış</dt>
                            <dd class="m-0">{{ dateTime(c.closedAtUtc) }} · {{ c.closedByName || 'Platform yöneticisi' }}</dd>
                        </div>
                        <div class="sm:col-span-2">
                            <dt class="text-muted-color">Kapanış nedeni</dt>
                            <dd class="m-0">{{ c.reason || '—' }}</dd>
                        </div>
                    }
                </dl>
                @if (d.status === 'Closed') {
                    <p class="mt-3 mb-0 text-sm text-muted-color">Hesap kapalı: giriş ve yazma durdu, kayıtlar olduğu gibi duruyor. Klinik verisini isterse sunucuda <code>export-tenant</code> ile tam veri paketi hazırlanır.</p>
                }
            </div>

            @if (d.status === 'Closed') {
                <div class="card" data-testid="ta-conditions">
                    <h2 class="text-lg font-semibold mt-0 mb-1">Kalıcı silme koşulları</h2>
                    <p class="mt-0 mb-3 text-sm text-muted-color">Hepsi sağlanınca talep açılabilir. Onay ve silme anında aynı koşullar yeniden denetlenir.</p>
                    <ul class="m-0 p-0 list-none flex flex-col gap-2 text-sm">
                        @for (c of conditions(); track c.key) {
                            <li class="flex items-start gap-2" [attr.data-testid]="'ta-condition-' + c.key">
                                <i class="pi mt-0.5" [class.pi-check-circle]="c.met" [class.text-green-600]="c.met" [class.pi-clock]="!c.met" [class.text-muted-color]="!c.met" aria-hidden="true"></i>
                                <span>{{ c.text }}</span>
                            </li>
                        }
                    </ul>
                </div>
            }

            @if (d.openRequest; as r) {
                <div class="card" data-testid="ta-open-request">
                    <h2 class="text-lg font-semibold mt-0 mb-3">Kalıcı silme talebi</h2>
                    <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 m-0 text-sm">
                        <div>
                            <dt class="text-muted-color">Talep eden</dt>
                            <dd class="m-0">{{ r.requestedByName }} · {{ dateTime(r.requestedAtUtc) }}</dd>
                        </div>
                        @if (r.approval; as a) {
                            <div>
                                <dt class="text-muted-color">Onaylayan</dt>
                                <dd class="m-0">{{ a.approvedByName }} · {{ dateTime(a.approvedAtUtc) }} ({{ modeLabels[a.mode] }})</dd>
                            </div>
                        }
                        <div class="sm:col-span-2">
                            <dt class="text-muted-color">Neden</dt>
                            <dd class="m-0">{{ r.reason }}</dd>
                        </div>
                    </dl>

                    @if (r.status === 'PendingApproval') {
                        <p class="mt-3 mb-3 text-sm" data-testid="ta-approval-rule">{{ approvalText(r) }}</p>
                        <div class="flex flex-wrap gap-2">
                            <button pButton type="button" severity="danger" [disabled]="!r.approvalRule?.canApprove" (click)="open('approve')" data-testid="ta-approve"><i class="p-button-icon pi pi-check"></i>Onayla</button>
                            <button pButton type="button" severity="secondary" (click)="open('cancel')" data-testid="ta-cancel"><i class="p-button-icon pi pi-times"></i>Talebi iptal et</button>
                        </div>
                    } @else if (r.executeCommand; as cmd) {
                        <p class="mt-3 mb-2 text-sm">Silme sunucuda yapılır. Komut koşulları yeniden denetler, önce yedeği alır, sonra siler. Onay {{ date(r.approval!.expiresAtUtc) }} tarihine kadar geçerli.</p>
                        <div class="flex items-stretch gap-2 mb-3">
                            <code class="flex-1 min-w-0 block rounded-border bg-surface-100 dark:bg-surface-800 px-3 py-2 text-xs break-all" data-testid="ta-command">{{ cmd }}</code>
                            <button pButton type="button" severity="secondary" [outlined]="true" (click)="copy(cmd)" aria-label="Komutu kopyala" data-testid="ta-copy"><i class="p-button-icon pi pi-copy"></i></button>
                        </div>
                        <button pButton type="button" severity="secondary" (click)="open('cancel')" data-testid="ta-cancel"><i class="p-button-icon pi pi-times"></i>Talebi iptal et</button>
                    }
                </div>
            }

            @if (d.history.length > 0) {
                <div class="card" data-testid="ta-history">
                    <h2 class="text-lg font-semibold mt-0 mb-3">Önceki talepler</h2>
                    <ul class="m-0 p-0 list-none flex flex-col gap-3 text-sm">
                        @for (h of d.history; track h.id) {
                            <li class="border-b border-surface-200 dark:border-surface-700 pb-3 last:border-0 last:pb-0">
                                <div class="flex flex-wrap items-center gap-2 mb-1">
                                    <app-status-tag [label]="deletionLabels[h.status]" [severity]="deletionSeverities[h.status]" />
                                    <span class="text-muted-color">{{ h.requestedByName }} · {{ dateTime(h.requestedAtUtc) }}</span>
                                </div>
                                <div>{{ h.reason }}</div>
                                @if (h.cancellation; as c) {
                                    <div class="text-muted-color mt-1">İptal: {{ c.cancelledByName }} · {{ dateTime(c.cancelledAtUtc) }} — {{ c.reason }}</div>
                                }
                            </li>
                        }
                    </ul>
                </div>
            }

            @if (dialog(); as cfg) {
                <app-tenant-action-dialog
                    [(visible)]="dialogVisible"
                    [header]="cfg.header"
                    [intro]="cfg.intro"
                    [warning]="cfg.warning"
                    [confirmName]="cfg.confirmName"
                    [needsReason]="cfg.needsReason"
                    [reasonLabel]="cfg.reasonLabel"
                    [submitLabel]="cfg.submitLabel"
                    [submitIcon]="cfg.submitIcon"
                    [severity]="cfg.severity"
                    [busy]="busy()"
                    [error]="actionError()"
                    (submitted)="submit($event)"
                />
            }
        }
    `
})
export class TenantAccountDetailPageComponent implements OnInit {
    private readonly service = inject(TenantAccountsService);
    private readonly messages = inject(MessageService);
    private readonly tenantId = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

    readonly base = TENANT_ACCOUNTS_ROUTE;
    readonly statusLabels = TENANT_STATUS_LABELS;
    readonly statusSeverities = TENANT_STATUS_SEVERITIES;
    readonly deletionLabels = TENANT_DELETION_STATUS_LABELS;
    readonly deletionSeverities = TENANT_DELETION_STATUS_SEVERITIES;
    readonly modeLabels = TENANT_APPROVAL_MODE_LABELS;

    readonly detail = signal<TenantAccountDetailDto | null>(null);
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly action = signal<TenantAction | null>(null);
    readonly dialogVisible = signal(false);
    readonly busy = signal(false);
    readonly actionError = signal<string | null>(null);

    readonly conditions = computed<Condition[]>(() => {
        const d = this.detail();
        if (!d) {
            return [];
        }
        const blocked = new Set(d.deletionEligibility.blockers);
        const earliest = d.deletionEligibility.earliestRequestAtUtc;
        return [
            { key: 'NotClosed', met: !blocked.has('NotClosed'), text: blocked.has('NotClosed') ? 'Hesap açık; önce kapatılmalı.' : 'Hesap kapalı.' },
            {
                key: 'ClosedTooRecently',
                met: !blocked.has('NotClosed') && !blocked.has('ClosedTooRecently'),
                text: blocked.has('ClosedTooRecently') ? `Kapanıştan ${TENANT_CLOSED_DAYS_BEFORE_DELETION} gün geçmeli: en erken ${earliest ? formatDateDisplay(earliest) : '—'}.` : `Kapanıştan bu yana ${TENANT_CLOSED_DAYS_BEFORE_DELETION} gün geçti.`
            },
            {
                key: 'RecentActivity',
                met: !blocked.has('RecentActivity'),
                text: blocked.has('RecentActivity') ? `Son ${TENANT_INACTIVITY_DAYS} günde kullanım var (son: ${d.lastActivityAtUtc ? formatDateTimeDisplay(d.lastActivityAtUtc) : '—'}).` : `Son ${TENANT_INACTIVITY_DAYS} günde kullanım yok.`
            },
            {
                key: 'RequestAlreadyOpen',
                met: !blocked.has('RequestAlreadyOpen'),
                text: blocked.has('RequestAlreadyOpen') ? 'Açık bir silme talebi var.' : 'Açık silme talebi yok.'
            }
        ];
    });

    readonly dialog = computed<DialogConfig | null>(() => {
        const d = this.detail();
        const action = this.action();
        if (!d || !action) {
            return null;
        }
        switch (action) {
            case 'close':
                return {
                    header: 'Hesabı kapat',
                    intro: `${d.name} hesabına giriş durur ve açık oturumlar kapanır. Kayıtlar ve dosyalar olduğu gibi kalır; hesap istendiğinde yeniden açılır.`,
                    warning: null,
                    confirmName: d.name,
                    needsReason: true,
                    reasonLabel: 'Kapatma nedeni',
                    submitLabel: 'Hesabı kapat',
                    submitIcon: 'pi pi-lock',
                    severity: 'warn'
                };
            case 'reopen':
                return {
                    header: 'Hesabı yeniden aç',
                    intro: 'Giriş ve kayıt yeniden açılır. Açık bir silme talebi varsa iptal edilir.',
                    warning: null,
                    confirmName: null,
                    needsReason: true,
                    reasonLabel: 'Açma nedeni',
                    submitLabel: 'Yeniden aç',
                    submitIcon: 'pi pi-lock-open',
                    severity: 'primary'
                };
            case 'request':
                return {
                    header: 'Kalıcı silme talebi',
                    intro: 'Talep ikinci bir platform yöneticisinin onayına gider. Tek yöneticiyseniz 7 gün sonra kendiniz onaylarsınız. Onaydan sonra silme sunucuda, önce yedek alınarak yapılır.',
                    warning: IRREVERSIBLE,
                    confirmName: d.name,
                    needsReason: true,
                    reasonLabel: 'Silme nedeni',
                    submitLabel: 'Talep aç',
                    submitIcon: 'pi pi-trash',
                    severity: 'danger'
                };
            case 'approve':
                return {
                    header: 'Silme talebini onayla',
                    intro: `Talep eden: ${d.openRequest?.requestedByName ?? '—'}. Neden: ${d.openRequest?.reason ?? '—'}`,
                    warning: IRREVERSIBLE,
                    confirmName: d.name,
                    needsReason: false,
                    reasonLabel: '',
                    submitLabel: 'Onayla',
                    submitIcon: 'pi pi-check',
                    severity: 'danger'
                };
            case 'cancel':
                return {
                    header: 'Silme talebini iptal et',
                    intro: 'Talep kapanır; hesap kapalı kalır. Gerekirse yeni talep açılır.',
                    warning: null,
                    confirmName: null,
                    needsReason: true,
                    reasonLabel: 'İptal nedeni',
                    submitLabel: 'Talebi iptal et',
                    submitIcon: 'pi pi-times',
                    severity: 'secondary'
                };
        }
    });

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service.detail(this.tenantId).subscribe({
            next: (d) => {
                this.detail.set(d);
                this.loading.set(false);
            },
            error: (e: unknown) => {
                this.error.set(e instanceof Error ? e.message : 'Hesap yüklenemedi.');
                this.loading.set(false);
            }
        });
    }

    open(action: TenantAction): void {
        this.actionError.set(null);
        this.action.set(action);
        this.dialogVisible.set(true);
    }

    submit(value: TenantActionSubmit): void {
        const d = this.detail();
        const action = this.action();
        if (!d || !action) {
            return;
        }
        const requestId = d.openRequest?.id ?? '';
        const call = {
            close: () => this.service.close(d.id, value.confirmName, value.reason),
            reopen: () => this.service.reopen(d.id, value.reason),
            request: () => this.service.requestDeletion(d.id, value.confirmName, value.reason),
            approve: () => this.service.approveDeletion(d.id, requestId, value.confirmName),
            cancel: () => this.service.cancelDeletion(d.id, requestId, value.reason)
        }[action];
        const done = {
            close: 'Hesap kapatıldı.',
            reopen: 'Hesap yeniden açıldı.',
            request: 'Silme talebi açıldı; onay bekliyor.',
            approve: 'Talep onaylandı. Silme sunucuda komutla yapılır.',
            cancel: 'Talep iptal edildi.'
        }[action];

        this.busy.set(true);
        this.actionError.set(null);
        call().subscribe({
            next: (updated) => {
                this.busy.set(false);
                this.detail.set(updated);
                this.dialogVisible.set(false);
                this.messages.add({ severity: 'success', summary: 'Tamam', detail: done });
            },
            error: (e: unknown) => {
                this.busy.set(false);
                this.actionError.set(e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
            }
        });
    }

    approvalText(r: TenantDeletionRequestDto): string {
        const rule = r.approvalRule;
        if (rule?.canApprove) {
            return 'Onayınızla talep yürütülebilir hale gelir; silme yine de sunucuda, önce yedek alınarak yapılır.';
        }
        if (rule?.blocker === 'ApprovalTooEarly') {
            return `Tek platform yöneticisi olduğunuz için kendi talebinizi ${rule.earliestAtUtc ? formatDateTimeDisplay(rule.earliestAtUtc) : '7 gün sonra'} itibarıyla onaylayabilirsiniz.`;
        }
        return 'Bu talebi başka bir platform yöneticisi onaylamalı.';
    }

    copy(text: string): void {
        void navigator.clipboard?.writeText(text).then(
            () => this.messages.add({ severity: 'success', summary: 'Kopyalandı', detail: 'Komut panoya kopyalandı.' }),
            () => this.messages.add({ severity: 'warn', summary: 'Kopyalanamadı', detail: 'Komutu elle seçip kopyalayın.' })
        );
    }

    date(value: string): string {
        return formatDateDisplay(value);
    }

    dateTime(value: string): string {
        return formatDateTimeDisplay(value);
    }
}
