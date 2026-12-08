import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { Paginator, type PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLIENTS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import {
    CLIENT_WHATSAPP_CONSENT_DECLARATION,
    CLIENT_WHATSAPP_CONSENT_MAX_PER_REQUEST,
    clientWhatsAppConsentSourceLabel,
    type ClientWhatsAppConsentListItemDto
} from '@/app/entities/client/models/client-whatsapp-consent.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { TrDatePipe } from '@/app/shared/pipes/tr-date.pipe';
import { AppListEmptyStateComponent } from '@/app/shared/ui/empty-state/app-list-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';
import { SearchInputComponent } from '@/app/shared/ui/search-input/search-input.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';

type ConsentFilter = 'notAllowed' | 'allowed' | 'all';

const PAGE_SIZE = 50;

/**
 * Müşteri listesinde WhatsApp hatırlatma iznini toplu işaretleme (ADR-057 K7; `WHATSAPP_API_CONTRACT.md` §8.2–§8.3). Tercihi WhatsApp olanlar
 * önce gelir ama izin otomatik verilmez: klinik seçer ve beyanı onaylar. "Hatırlatma istemiyor" ve zaten izinli müşteri seçilemez.
 */
@Component({
    selector: 'app-client-whatsapp-consent-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    // Sayfa kendi bildirimini gösterir (WhatsApp ayar ve hatırlatma sayfalarıyla aynı desen).
    providers: [MessageService],
    imports: [
        FormsModule,
        RouterLink,
        ButtonModule,
        CheckboxModule,
        DialogModule,
        Paginator,
        SelectModule,
        ToastModule,
        AppListHeaderComponent,
        FilterFieldComponent,
        SearchInputComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppListEmptyStateComponent,
        AppStatusTagComponent,
        ReadOnlyReasonDirective,
        TrDatePipe
    ],
    template: `
        <p-toast position="top-right" />
        <div class="card">
            <div class="flex flex-col gap-4">
                <app-list-header class="pb-3 border-b border-surface-200 dark:border-surface-700" title="WhatsApp hatırlatma izni" [count]="totalItems()">
                    <app-filter-field label="Arama" labelFor="waConsentSearch" [active]="!!activeSearch()" width="grow">
                        <app-search-input inputId="waConsentSearch" hint="Ad, telefon" [(value)]="searchInput" (searchRequested)="applySearch()" />
                    </app-filter-field>
                    <app-filter-field label="Durum" labelFor="waConsentFilter" [active]="filter() !== 'notAllowed'" width="select">
                        <p-select inputId="waConsentFilter" [options]="filterOptions" optionLabel="label" optionValue="value" [ngModel]="filter()" (ngModelChange)="setFilter($event)" class="w-full" />
                    </app-filter-field>
                    <a actions routerLink="/panel/clients" pButton type="button" severity="secondary"><i class="pi pi-arrow-left"></i>Müşteriler</a>
                </app-list-header>

                <p class="text-sm text-muted-color m-0 max-w-4xl">
                    WhatsApp'tan otomatik hatırlatma yalnız izni işaretli müşterilere gider. Hasta sahibinden izin aldığınız müşterileri seçip işaretleyin. Tercih ettiği kanal WhatsApp olanlar listede önce gelir; izinleri otomatik açılmaz. Hasta sahibi
                    iletiye "İPTAL" yazarsa izni kendiliğinden kapanır.
                </p>

                <label for="waPreferredOnly" class="flex items-center gap-2 cursor-pointer text-sm m-0">
                    <p-checkbox inputId="waPreferredOnly" [binary]="true" [ngModel]="preferredOnly()" (ngModelChange)="setPreferredOnly($event)" data-testid="wa-consent-preferred-only" />
                    Yalnız tercih ettiği kanal WhatsApp olanlar
                </label>

                @if (canUpdate) {
                    <div class="flex flex-wrap items-center justify-between gap-3 p-3 rounded-border bg-surface-50 dark:bg-surface-900" data-testid="wa-consent-actions">
                        <label for="waSelectPage" class="flex items-center gap-2 cursor-pointer text-sm m-0">
                            <p-checkbox inputId="waSelectPage" [binary]="true" [ngModel]="pageFullySelected()" (ngModelChange)="togglePage($event)" [disabled]="selectableOnPage().length === 0" />
                            Bu sayfada seçilebilenlerin hepsi
                        </label>
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="text-sm text-muted-color" data-testid="wa-consent-selected-count">{{ selectedCount() }} müşteri seçili</span>
                            @if (selectedCount() > 0) {
                                <button pButton type="button" severity="secondary" [text]="true" size="small" (click)="clearSelection()">Seçimi temizle</button>
                            }
                            <button
                                pButton
                                type="button"
                                [disabled]="selectedCount() === 0 || selectedCount() > maxPerRequest || ro.mutationBlocked()"
                                appReadOnlyReason
                                (click)="openConfirm()"
                                data-testid="wa-consent-mark"
                            >
                                <i class="p-button-icon pi pi-whatsapp"></i>WhatsApp izni var olarak işaretle
                            </button>
                        </div>
                        @if (selectedCount() > maxPerRequest) {
                            <small class="w-full text-danger">Bir seferde en çok {{ maxPerRequest }} müşteri işaretlenebilir.</small>
                        }
                    </div>
                }

                @if (error()) {
                    <app-error-state [detail]="error()!" (retry)="load()" />
                } @else if (loading() && rows().length === 0) {
                    <app-loading-state message="Müşteriler yükleniyor…" />
                } @else if (rows().length === 0) {
                    <app-list-empty-state [filtered]="isFiltered()" emptyMessage="Bu durumda müşteri yok." (clear)="resetFilters()" />
                } @else {
                    <ul class="list-none m-0 p-0 border border-surface rounded-border" data-testid="wa-consent-list" [class.opacity-60]="loading()">
                        @for (row of rows(); track row.id) {
                            <li class="flex items-start gap-3 px-3 py-3 border-b border-surface last:border-b-0" [attr.data-testid]="'wa-consent-row-' + row.id">
                                @if (canUpdate) {
                                    <p-checkbox
                                        [inputId]="'wa-' + row.id"
                                        [binary]="true"
                                        [ngModel]="selected().has(row.id)"
                                        (ngModelChange)="toggle(row, $event)"
                                        [disabled]="!isSelectable(row)"
                                        [ariaLabel]="row.fullName + ' seç'"
                                    />
                                }
                                <div class="flex-1 min-w-0">
                                    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                                        <a [routerLink]="['/panel/clients', row.id]" class="font-medium text-primary no-underline">{{ row.fullName }}</a>
                                        @if (row.preferredContactChannel === 'WhatsApp') {
                                            <span class="text-xs text-muted-color"><i class="pi pi-whatsapp mr-1" aria-hidden="true"></i>Tercihi WhatsApp</span>
                                        }
                                    </div>
                                    <div class="text-sm text-muted-color mt-1">
                                        @if (row.phone) {
                                            {{ phone(row.phone) }}
                                        } @else {
                                            Telefon yok
                                        }
                                        @if (!row.hasMobilePhone) {
                                            <span class="text-orange-600 dark:text-orange-400 ml-2" data-testid="wa-consent-no-mobile"><i class="pi pi-exclamation-triangle mr-1" aria-hidden="true"></i>Geçerli cep telefonu yok; ileti gitmez</span>
                                        }
                                    </div>
                                    @if (row.whatsAppConsentChangedAtUtc && sourceLabel(row); as source) {
                                        <div class="text-xs text-muted-color mt-1">Son değişiklik: {{ row.whatsAppConsentChangedAtUtc | trDate }} · {{ source }}</div>
                                    }
                                </div>
                                <div class="shrink-0">
                                    @if (row.remindersOptedOut) {
                                        <app-status-tag label="Hatırlatma istemiyor" severity="danger" icon="pi pi-bell-slash" />
                                    } @else if (row.whatsAppRemindersAllowed) {
                                        <app-status-tag label="İzin var" severity="success" icon="pi pi-check" />
                                    } @else {
                                        <app-status-tag label="İzin yok" severity="secondary" />
                                    }
                                </div>
                            </li>
                        }
                    </ul>
                    <p-paginator [rows]="pageSize" [totalRecords]="totalItems()" [first]="(page() - 1) * pageSize" (onPageChange)="onPage($event)" [showCurrentPageReport]="true" currentPageReportTemplate="{first} - {last} / {totalRecords}" />
                }
            </div>
        </div>

        <p-dialog header="WhatsApp izni" [modal]="true" [dismissableMask]="!submitting()" [closable]="!submitting()" [style]="{ width: 'min(37.1429rem, 95vw)' }" [(visible)]="confirmVisible">
            <p class="mt-0 text-sm">{{ selectedCount() }} müşteride WhatsApp'tan hatırlatma izni açılacak. Kim, ne zaman ve kaç müşteri işaretlediği kayda geçer.</p>
            <label for="waDeclaration" class="flex items-start gap-2 cursor-pointer text-sm" data-testid="wa-consent-declaration">
                <p-checkbox inputId="waDeclaration" [binary]="true" [ngModel]="declarationAccepted()" (ngModelChange)="declarationAccepted.set($event)" />
                <span>{{ declaration }}</span>
            </label>
            @if (submitError()) {
                <p class="text-danger text-sm mb-0" role="alert">{{ submitError() }}</p>
            }
            <ng-template #footer>
                <button pButton type="button" severity="secondary" [text]="true" [disabled]="submitting()" (click)="confirmVisible = false">Vazgeç</button>
                <button pButton type="button" [disabled]="!declarationAccepted() || submitting()" (click)="submit()" data-testid="wa-consent-confirm">
                    <i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>İşaretle
                </button>
            </ng-template>
        </p-dialog>
    `
})
export class ClientWhatsAppConsentPageComponent implements OnInit {
    private readonly clients = inject(ClientsService);
    private readonly messages = inject(MessageService);
    private readonly destroyRef = inject(DestroyRef);
    readonly ro = inject(TenantReadOnlyContextService);
    readonly canUpdate = inject(AuthService).hasOperationClaim(CLIENTS_UPDATE_CLAIM);

    readonly declaration = CLIENT_WHATSAPP_CONSENT_DECLARATION;
    readonly maxPerRequest = CLIENT_WHATSAPP_CONSENT_MAX_PER_REQUEST;
    readonly pageSize = PAGE_SIZE;
    readonly filterOptions: { label: string; value: ConsentFilter }[] = [
        { label: 'İzni olmayanlar', value: 'notAllowed' },
        { label: 'İzni olanlar', value: 'allowed' },
        { label: 'Tümü', value: 'all' }
    ];

    readonly rows = signal<ClientWhatsAppConsentListItemDto[]>([]);
    readonly totalItems = signal(0);
    readonly page = signal(1);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly filter = signal<ConsentFilter>('notAllowed');
    readonly preferredOnly = signal(false);
    readonly activeSearch = signal('');
    searchInput = '';

    readonly selected = signal<ReadonlySet<string>>(new Set());
    readonly selectedCount = computed(() => this.selected().size);
    readonly selectableOnPage = computed(() => this.rows().filter((r) => this.isSelectable(r)));
    readonly pageFullySelected = computed(() => {
        const selectable = this.selectableOnPage();

        return selectable.length > 0 && selectable.every((r) => this.selected().has(r.id));
    });

    confirmVisible = false;
    readonly declarationAccepted = signal(false);
    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        const filter = this.filter();

        this.clients
            .getWhatsAppConsentList({
                page: this.page(),
                pageSize: PAGE_SIZE,
                search: this.activeSearch() || undefined,
                allowed: filter === 'all' ? null : filter === 'allowed',
                preferredWhatsAppOnly: this.preferredOnly()
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (res) => {
                    this.rows.set(res.items);
                    this.totalItems.set(res.totalItems);
                    this.loading.set(false);
                },
                error: (e: Error) => {
                    this.error.set(e.message);
                    this.loading.set(false);
                }
            });
    }

    applySearch(): void {
        this.activeSearch.set(this.searchInput.trim());
        this.firstPage();
    }

    setFilter(value: ConsentFilter): void {
        this.filter.set(value);
        this.firstPage();
    }

    setPreferredOnly(value: boolean): void {
        this.preferredOnly.set(value);
        this.firstPage();
    }

    resetFilters(): void {
        this.searchInput = '';
        this.activeSearch.set('');
        this.filter.set('notAllowed');
        this.preferredOnly.set(false);
        this.firstPage();
    }

    isFiltered(): boolean {
        return !!this.activeSearch() || this.preferredOnly();
    }

    onPage(state: PaginatorState): void {
        this.page.set(Math.floor((state.first ?? 0) / PAGE_SIZE) + 1);
        this.load();
    }

    /** Zaten izinli ve "Hatırlatma istemiyor" müşteri seçilemez (backend de atlar). */
    isSelectable(row: ClientWhatsAppConsentListItemDto): boolean {
        return !row.whatsAppRemindersAllowed && !row.remindersOptedOut;
    }

    toggle(row: ClientWhatsAppConsentListItemDto, checked: boolean): void {
        this.updateSelection((set) => (checked ? set.add(row.id) : set.delete(row.id)));
    }

    togglePage(checked: boolean): void {
        const ids = this.selectableOnPage().map((r) => r.id);

        this.updateSelection((set) => ids.forEach((id) => (checked ? set.add(id) : set.delete(id))));
    }

    clearSelection(): void {
        this.selected.set(new Set());
    }

    openConfirm(): void {
        this.declarationAccepted.set(false);
        this.submitError.set(null);
        this.confirmVisible = true;
    }

    submit(): void {
        this.submitting.set(true);
        this.submitError.set(null);
        this.clients
            .grantWhatsAppConsent([...this.selected()])
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (result) => {
                    this.submitting.set(false);
                    this.confirmVisible = false;
                    this.clearSelection();
                    const skipped = result.skipped > 0 ? ` ${result.skipped} müşteri atlandı (zaten izinli ya da hatırlatma istemiyor).` : '';

                    this.messages.add({ severity: 'success', summary: 'WhatsApp izni işaretlendi', detail: `${result.changed} müşteride izin açıldı.${skipped}`, life: 5000 });
                    this.load();
                },
                error: (e: unknown) => {
                    this.submitting.set(false);
                    this.submitError.set(panelHttpFailureMessage(e, 'İzin işaretlenemedi.'));
                }
            });
    }

    phone(value: string): string {
        return formatClientPhoneForDisplay(value);
    }

    sourceLabel(row: ClientWhatsAppConsentListItemDto): string | null {
        return clientWhatsAppConsentSourceLabel(row.whatsAppConsentSource);
    }

    private firstPage(): void {
        this.page.set(1);
        this.load();
    }

    private updateSelection(change: (set: Set<string>) => void): void {
        const next = new Set(this.selected());

        change(next);
        this.selected.set(next);
    }
}
