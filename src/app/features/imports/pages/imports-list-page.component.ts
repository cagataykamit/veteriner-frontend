import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { Paginator } from 'primeng/paginator';
import type { PaginatorState } from 'primeng/types/paginator';
import { SelectModule } from 'primeng/select';
import { AuthService } from '@/app/core/auth/auth.service';
import { CUSTOM_DEVELOPMENT_REQUESTS_MANAGE_CLAIM, IMPORTS_COMMIT_CLAIM, IMPORTS_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { IMPORTS_ROUTE, MIGRATION_SUPPORT_ROUTE } from '@/app/core/routing/panel-navigation';
import type { ImportBatchDto, ImportBatchStatus } from '@/app/features/imports/models/import-api.model';
import { ImportsService } from '@/app/features/imports/services/imports.service';
import { saveDownload } from '@/app/features/imports/utils/import-download.utils';
import { IMPORT_STATUS_LABELS, canStartRollback, importErrorMessage, importStatusLabel, importStatusSeverity, isDiscardable } from '@/app/features/imports/utils/import-labels.utils';
import { rollbackWindowListText, rollbackWindowSentence, rollbackWindowState } from '@/app/features/imports/utils/import-rollback-window.utils';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { ExampleClinicNoticeComponent } from '@/app/entities/example-clinic/components/example-clinic-notice.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { IMPORT_TABLE_UNITS, IMPORT_TABLES } from '@/app/features/imports/utils/import-schema.utils';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';

const ALL_STATUSES = 'All';

type ImportStatusFilter = ImportBatchStatus | typeof ALL_STATUSES;

/** Parti geçmişi: durum, tarih, sayılar; taslaklar sürdürülür veya silinir. Geri alma süresi içindeki partide son tarih, dolmuşta "Kesinleşti" görünür. */
@Component({
    selector: 'app-imports-list-page',
    standalone: true,
    imports: [FormsModule, RouterLink, ButtonModule, MessageModule, Paginator, SelectModule, AppPageHeaderComponent, AppLoadingStateComponent, AppErrorStateComponent, AppEmptyStateComponent, AppStatusTagComponent, AppRowActionButtonComponent, ExampleClinicNoticeComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <app-page-header title="Veri içe aktarma" description="Eski sistemdeki müşteri, hasta ve aşı geçmişini Excel, CSV ya da E-vet ve Kolayvet dosyalarıyla aktarın. Her adım onayınızla ilerler; aktarmadan önce sonucu görürsünüz.">
            <div actions class="flex flex-wrap gap-2">
                <button pButton type="button" size="small" severity="secondary" [disabled]="templateBusy()" (click)="downloadTemplate()"><i class="p-button-icon" [class]="templateBusy() ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>Excel şablonu</button>
                @if (canRequestSupport) {
                    <a pButton size="small" severity="secondary" [routerLink]="migrationSupportRoute" data-testid="import-migration-support-link"><i class="p-button-icon pi pi-headphones"></i>Geçiş desteği iste</a>
                }
                @if (canManage) {
                    <a pButton size="small" [routerLink]="newRoute"><i class="p-button-icon pi pi-plus"></i>Yeni içe aktarma</a>
                }
            </div>
        </app-page-header>
        <!-- Örnek klinik verisi varsa kendi veriyi aktarmadan önce temizlemeyi öner (ASAMA8 §6.1 madde 4). -->
        <app-example-clinic-notice />

        @if (!canManage) {
            <p-message severity="info" class="mb-4 w-full">Bu sayfayı yalnızca görüntüleyebilirsiniz. Yükleme, eşleme ve aktarma için yönetici yetkisi gerekir.</p-message>
        }
        @if (notice()) {
            <p-message severity="warn" class="mb-4 w-full" role="alert">{{ notice() }}</p-message>
        }

        <div class="card">
            @if (loading()) {
                <app-loading-state message="İçe aktarma geçmişi yükleniyor…" />
            } @else if (error()) {
                <app-error-state title="İçe aktarma geçmişi yüklenemedi." [detail]="error()!" (retry)="load()" />
            } @else {
                <div class="flex flex-wrap items-end gap-3 mb-4">
                    <div class="flex flex-col gap-1">
                        <label for="importStatusFilter" class="text-sm text-muted-color">Durum</label>
                        <p-select inputId="importStatusFilter" [options]="statusOptions" [(ngModel)]="statusFilter" optionLabel="label" optionValue="value" placeholder="Geçerli olanlar" [showClear]="true" class="w-56" (ngModelChange)="applyFilter()" />
                    </div>
                    <small class="text-muted-color pb-2" data-testid="import-closed-retention-hint">Geri alınan, silinen ve süresi dolan içe aktarmalar kısa süre görünür; geri alma süresi kadar sonra geçmişten tamamen silinir.</small>
                </div>

                @if (items().length === 0) {
                    <app-empty-state
                        [message]="statusFilter ? 'Bu durumda içe aktarma yok.' : 'Geçerli içe aktarma yok.'"
                        [hint]="statusFilter || !canManage ? undefined : 'Önce şablonu indirip eski kayıtlarınızı doldurun, sonra yeni içe aktarma başlatın.'"
                    />
                } @else {
                    <ul class="list-none p-0 m-0 flex flex-col gap-3">
                        @for (b of items(); track b.id) {
                            <li class="rounded-border border border-surface-200 dark:border-surface-700 p-4 flex flex-wrap items-center gap-3 justify-between">
                                <div class="min-w-0 flex-1 basis-64">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="font-medium break-words">{{ b.name || 'Adsız içe aktarma' }}</span>
                                        <app-status-tag [label]="statusLabel(b.status)" [severity]="statusSeverity(b.status)" />
                                    </div>
                                    <div class="text-sm text-muted-color mt-1">{{ formatDate(b.createdAtUtc) }}</div>
                                    <div class="text-sm mt-1">{{ countsText(b) }}</div>
                                </div>
                                <div class="flex flex-wrap items-center gap-2">
                                    @if (discardingId() === b.id) {
                                        <span class="text-sm">Taslak silinsin mi?</span>
                                        <button pButton type="button" size="small" severity="danger" [disabled]="busyId() === b.id" (click)="discard(b)">@if (busyId() === b.id) {<i class="p-button-icon pi pi-spin pi-spinner"></i>}Sil</button>
                                        <button pButton type="button" size="small" severity="secondary" (click)="discardingId.set(null)">Vazgeç</button>
                                    } @else {
                                        @if (windowState(b); as w) {
                                            @if (w.kind === 'final') {
                                                <span class="inline-flex items-center gap-1 text-sm text-muted-color" [attr.title]="windowSentence(w)" data-testid="import-final"><i class="pi pi-lock" aria-hidden="true"></i>Kesinleşti</span>
                                            } @else if (canCommit) {
                                                <span class="inline-flex flex-wrap items-center gap-2" data-testid="import-rollback-deadline">
                                                    @if (w.kind === 'lastDay') {
                                                        <app-status-tag label="Bugün son gün" severity="warn" />
                                                    }
                                                    <small [class]="w.kind === 'lastDay' ? 'font-medium text-yellow-700 dark:text-yellow-300' : 'text-muted-color'">{{ windowListText(w) }}</small>
                                                </span>
                                            }
                                        }
                                        <a pButton size="small" severity="secondary" [routerLink]="[b.id]">{{ isDraft(b) && canManage ? 'Devam et' : 'Aç' }}</a>
                                        @if (canCommit && showRollbackLink(b)) {
                                            <a pButton size="small" severity="danger" [outlined]="true" [routerLink]="[b.id, 'rollback']"><i class="p-button-icon pi pi-undo"></i>{{ b.status === 'RollingBack' ? 'Geri alma durumu' : 'Geri al' }}</a>
                                        }
                                        @if (canManage && isDraft(b)) {
                                            <app-row-action-button action="delete" label="Taslağı sil" (pressed)="discardingId.set(b.id)" />
                                        }
                                    }
                                </div>
                            </li>
                        }
                    </ul>
                    <p-paginator [rows]="pageSize" [first]="(page() - 1) * pageSize" [totalRecords]="totalItems()" (onPageChange)="onPage($event)" />
                }
            }
        </div>
    `
})
export class ImportsListPageComponent implements OnInit {
    private readonly imports = inject(ImportsService);
    private readonly auth = inject(AuthService);

    readonly canManage = this.auth.hasOperationClaim(IMPORTS_MANAGE_CLAIM);
    readonly canCommit = this.auth.hasOperationClaim(IMPORTS_COMMIT_CLAIM);
    readonly newRoute = `${IMPORTS_ROUTE}/new`;
    /** Geçiş desteği talebi (TIER-021) her pakette açılır; ticari talep olduğundan yalnız `CustomDevelopmentRequests.Manage`. */
    readonly canRequestSupport = this.auth.hasOperationClaim(CUSTOM_DEVELOPMENT_REQUESTS_MANAGE_CLAIM);
    readonly migrationSupportRoute = MIGRATION_SUPPORT_ROUTE;
    readonly pageSize = 20;
    /** Filtre boşken sunucu yalnız geçerli partileri döner; geri alınan, silinen ve süresi dolan taslaklar "Tümü" ya da kendi durumuyla görünür, geri alma süresi kadar sonra silinir (sözleşme 10.1). */
    readonly statusOptions: { value: ImportStatusFilter; label: string }[] = [
        { value: ALL_STATUSES, label: 'Tümü' },
        ...(Object.keys(IMPORT_STATUS_LABELS) as ImportBatchStatus[]).map((value) => ({ value, label: IMPORT_STATUS_LABELS[value] }))
    ];
    statusFilter: ImportStatusFilter | null = null;

    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly notice = signal<string | null>(null);
    readonly items = signal<ImportBatchDto[]>([]);
    readonly page = signal(1);
    readonly totalItems = signal(0);
    readonly discardingId = signal<string | null>(null);
    readonly busyId = signal<string | null>(null);
    readonly templateBusy = signal(false);

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        const filter = this.statusFilter;
        const status = filter && filter !== ALL_STATUSES ? filter : undefined;

        this.imports.listBatches(this.page(), this.pageSize, status, filter === ALL_STATUSES).subscribe({
            next: (res) => {
                this.items.set(res.items);
                this.totalItems.set(res.totalItems);
                this.loading.set(false);
            },
            error: (e: unknown) => {
                this.error.set(importErrorMessage(e, 'İçe aktarma geçmişi yüklenemedi.'));
                this.loading.set(false);
            }
        });
    }

    applyFilter(): void {
        this.page.set(1);
        this.load();
    }

    onPage(e: PaginatorState): void {
        this.page.set((e.page ?? 0) + 1);
        this.load();
    }

    discard(b: ImportBatchDto): void {
        this.busyId.set(b.id);
        this.notice.set(null);
        this.imports.discard(b.id).subscribe({
            next: () => {
                this.busyId.set(null);
                this.discardingId.set(null);
                this.load();
            },
            error: (e: unknown) => {
                this.busyId.set(null);
                this.discardingId.set(null);
                this.notice.set(importErrorMessage(e, 'Taslak silinemedi.'));
            }
        });
    }

    downloadTemplate(): void {
        this.templateBusy.set(true);
        this.notice.set(null);
        this.imports.downloadTemplate('xlsx').subscribe({
            next: (res) => {
                this.templateBusy.set(false);
                saveDownload(res, 'vetinity-iceaktar-sablon.xlsx');
            },
            error: (e: unknown) => {
                this.templateBusy.set(false);
                this.notice.set(importErrorMessage(e, 'Şablon indirilemedi.'));
            }
        });
    }

    protected isDraft(b: ImportBatchDto): boolean {
        return isDiscardable(b.status);
    }

    /** Süre içinde geri alınabilir parti ya da süren geri almanın durumu. */
    protected showRollbackLink(b: ImportBatchDto): boolean {
        return b.status === 'RollingBack' || (canStartRollback(b) && this.windowState(b)?.kind !== 'final');
    }

    /** Kalan gün İstanbul takvim gününe göre; sayfa açıkken süre dolarsa da kesinleşti görünür. */
    protected windowState = (b: ImportBatchDto) => rollbackWindowState(b);
    protected windowListText = rollbackWindowListText;
    protected windowSentence = rollbackWindowSentence;

    protected statusLabel = importStatusLabel;
    protected statusSeverity = importStatusSeverity;

    protected formatDate(utc: string): string {
        return formatUtcIsoAsLocalDateTimeDisplay(utc);
    }

    protected countsText(b: ImportBatchDto): string {
        const parts = IMPORT_TABLES.map((t) => (b.summary[t]?.total ? `${b.summary[t].total} ${IMPORT_TABLE_UNITS[t]}` : '')).filter(Boolean);

        return parts.length ? parts.join(' · ') : 'Satır bilgisi yok';
    }
}
