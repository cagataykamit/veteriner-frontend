import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { ToastModule } from 'primeng/toast';
import { AuthService } from '@/app/core/auth/auth.service';
import { CASH_MOVEMENTS_CREATE_CLAIM, CASH_MOVEMENTS_VOID_CLAIM, CASH_REGISTERS_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { CASH_REGISTER_DEFINITIONS_ROUTE, REPORTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { CashReportRowsComponent } from '@/app/entities/cash-register/components/cash-report-rows.component';
import {
    CASH_REGISTER_KIND_LABELS,
    type CashMovementCategoryDto,
    type CashMovementDirection,
    type CashRegisterDto,
    type CashRegisterKind,
    type CashRegisterReportDto,
    type CashReportRowTotals,
    cashReportRowTotals
} from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';
import { AppPlanUpgradeNoticeComponent } from '@/app/entities/subscription/components/app-plan-upgrade-notice.component';
import { type CashFormKind, CashMovementFormsComponent } from '@/app/features/cash-registers/components/cash-movement-forms.component';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppListHeaderComponent } from '@/app/shared/ui/list-header/app-list-header.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatDayMonthYearDisplay, formatWeekdayDisplay, localDateYyyyMmDd } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

/** Kasa kutusu: gün başı ve şu anki bakiye (sunucu hesaplar), bugünün girişi ve çıkışı (rapor satırlarından, aktarım dahil). */
interface RegisterBalance {
    register: CashRegisterDto;
    opening: number;
    balance: number;
    today: CashReportRowTotals;
}

/** Kutu simgesi kasa türüne göre. */
const KIND_ICONS: Readonly<Record<CashRegisterKind, string>> = { Cash: 'pi pi-money-bill', Bank: 'pi pi-building-columns', Pos: 'pi pi-credit-card' };

type FormOpen = { kind: CashFormKind; direction: CashMovementDirection } | null;

/**
 * Muhasebe › Kasa sekmesi (S-05 A, TIER-008): kasa bakiyeleri, para girişi / çıkışı / kasalar arası aktarım (form pencerede) ve bugünün
 * hareketleri. Bakiye için yeni uç nokta yok: kasa başına bugünün raporu (`GET cash-registers/report`, dönem sonu bakiye) ve tüm kasalar
 * için bir rapor (bugünün satırları ve toplam). Dönem raporu Raporlar › Kasa hareketleri'nde, tanımlar Ayarlar › Tanımlar'da.
 * İzin ve paket kilidi eski Raporlar › Kasa sayfasıyla aynı: okuma `CashRegisters.Read`, giriş `CashMovements.Create`, iptal
 * `CashMovements.Void`; Temel pakette "üst pakete geç" kutusu, paket düşmüşse bakiyeler okunur, işlem girilmez.
 */
@Component({
    selector: 'app-cash-register-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        NgTemplateOutlet,
        RouterLink,
        ButtonModule,
        DialogModule,
        ToastModule,
        MoneyPipe,
        AppListHeaderComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppPlanUpgradeNoticeComponent,
        CashMovementFormsComponent,
        CashReportRowsComponent
    ],
    providers: [MessageService],
    // Yalnız genel stilde karşılığı olmayan ölçüler burada; gerisi mevcut Tailwind sınıfları (genel styles.css ilk yük bütçesine sayılır).
    styles: `
        .cash-grid {
            display: grid;
            gap: 1rem;
        }

        /* Tek kasa: telefonda alt alta, geniş ekranda solda bakiye, sağda günün sütunları. */
        .cash-wide {
            display: flex;
            flex-direction: column;
            gap: 1.25rem 3rem;
        }

        .cash-amount {
            display: block;
            font-size: 1.9rem;
            font-weight: 600;
            line-height: 1.15;
            letter-spacing: -0.02em;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
        }

        .cash-stats dd {
            margin: 0;
            font-size: 1.125rem;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
        }

        @media (min-width: 640px) {
            /* auto-fit: kutular satırı doldurur, boş sütun açılmaz (auto-fill geniş ekranda tek kutuyu solda bırakıyordu). */
            .cash-grid {
                grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
            }

            .cash-wide {
                flex-direction: row;
                flex-wrap: wrap;
                align-items: center;
            }

            .cash-amount {
                font-size: 2rem;
            }

            .cash-amount-wide {
                font-size: 2.75rem;
            }

            .cash-wide-main {
                min-width: 16rem;
            }

            .cash-stats {
                grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
                column-gap: 2rem;
            }

            .cash-stats dd {
                font-size: 1.35rem;
            }
        }
    `,
    template: `
        <p-toast position="top-right" />
        <div class="card mb-4">
            <div class="flex flex-col gap-4 mb-6 sm:flex-row sm:items-start sm:justify-between">
                <app-list-header class="min-w-0" title="Kasa">
                    @if (clinicId && showBalances()) {
                        <p hint class="m-0 text-sm text-muted-color">{{ todayLabel }} · bakiyeler şu ana kadar</p>
                    }
                </app-list-header>
                @if (clinicId && canCreate() && activeRegisters().length > 0) {
                    <div class="grid grid-cols-1 gap-2 shrink-0 sm:flex sm:flex-wrap sm:justify-end" data-testid="cash-actions">
                        <button pButton type="button" (click)="openForm('movement', 'In')" data-testid="cash-open-in"><i class="pi pi-arrow-down"></i>Para girişi</button>
                        <button pButton type="button" severity="secondary" [outlined]="true" (click)="openForm('movement', 'Out')" data-testid="cash-open-out"><i class="pi pi-arrow-up"></i>Para çıkışı</button>
                        @if (activeRegisters().length > 1) {
                            <button pButton type="button" severity="secondary" [outlined]="true" (click)="openForm('transfer', 'Out')" data-testid="cash-open-transfer"><i class="pi pi-arrow-right-arrow-left"></i>Aktarım</button>
                        }
                    </div>
                }
            </div>

            @if (!clinicId) {
                <p class="text-sm text-muted-color m-0">Kasa tek klinik için tutulur. Bir klinik seçerek girin.</p>
            } @else {
                @if (planLocked()) {
                    <app-plan-upgrade-notice
                        class="block mb-4"
                        feature="CashManagement"
                        detail="Birden fazla kasa, banka ve POS hesabı tanımlayın; nakit, kart ve havale tahsilatını ilgili hesaba yazın, giriş/çıkış ve hesaplar arası aktarımı (POS'tan bankaya, kasadan bankaya) kaydedin, hesap bazında kasa hareketleri raporu alın. Bugünkü ödeme ve gün sonu her pakette aynen çalışır."
                    />
                }

                @if (showBalances()) {
                    @if (loading() && balances().length === 0) {
                        <app-loading-state message="Kasa bakiyeleri yükleniyor…" />
                    } @else if (error(); as err) {
                        <app-error-state [detail]="err" (retry)="load()" />
                    } @else if (balances().length === 1) {
                        @let b = balances()[0];
                        <div data-testid="cash-balances">
                            <div class="cash-wide p-4 sm:p-6 rounded-lg border border-surface" [attr.data-testid]="'cash-balance-' + b.register.id">
                                <div class="cash-wide-main flex flex-col gap-3 min-w-0">
                                    <ng-container *ngTemplateOutlet="registerTitle; context: { $implicit: b.register, icon: kindIcons[b.register.kind], kind: kindLabels[b.register.kind] }" />
                                    <b class="cash-amount cash-amount-wide">{{ b.balance | money }}</b>
                                </div>
                                <dl class="cash-stats grid grid-cols-2 gap-4 flex-1 m-0">
                                    <div class="border-l border-surface pl-4">
                                        <dt class="text-xs text-muted-color mb-1">Gün başı</dt>
                                        <dd>{{ b.opening | money }}</dd>
                                    </div>
                                    <div class="border-l border-surface pl-4">
                                        <dt class="text-xs text-muted-color mb-1">Bugün giriş</dt>
                                        <dd [class]="inClass(b.today.inAmount)">{{ signedIn(b.today.inAmount) }}</dd>
                                    </div>
                                    <div class="border-l border-surface pl-4">
                                        <dt class="text-xs text-muted-color mb-1">Bugün çıkış</dt>
                                        <dd [class]="outClass(b.today.outAmount)">{{ signedOut(b.today.outAmount) }}</dd>
                                    </div>
                                    <div class="border-l border-surface pl-4">
                                        <dt class="text-xs text-muted-color mb-1">Hareket</dt>
                                        <dd>{{ b.today.count }}</dd>
                                    </div>
                                </dl>
                            </div>
                        </div>
                    } @else {
                        <!-- Önce toplam, sonra her kasa/hesap; auto-fit: kutular satırı doldurur, boş sütun açılmaz. -->
                        <div class="cash-grid" data-testid="cash-balances">
                            @if (today(); as t) {
                                <div class="flex flex-col gap-4 min-w-0 p-4 sm:p-5 rounded-lg border border-primary bg-primary-50 dark:bg-primary-950/40" data-testid="cash-balance-total">
                                    <span class="flex items-center gap-3 min-w-0">
                                        <span class="grid place-items-center shrink-0 w-9 h-9 rounded-lg bg-surface-100 dark:bg-surface-800 text-primary" aria-hidden="true"><i class="pi pi-wallet"></i></span>
                                        <span class="min-w-0">
                                            <span class="block font-semibold">{{ hasAccounts() ? 'Toplam' : 'Toplam nakit' }}</span>
                                            <span class="block text-xs text-muted-color">{{ balances().length }} {{ hasAccounts() ? 'kasa ve hesap' : 'kasa' }}</span>
                                        </span>
                                    </span>
                                    <span>
                                        <span class="block text-xs text-muted-color mb-1">Bakiye</span>
                                        <b class="cash-amount">{{ t.closingBalance | money }}</b>
                                    </span>
                                    <span class="flex flex-wrap gap-x-5 gap-y-1 mt-auto pt-3 border-t border-surface text-sm">
                                        <span class="whitespace-nowrap">Bugün net <b class="tabular-nums">{{ signed(t.totals.netAmount) }}</b></span>
                                        <span class="whitespace-nowrap">{{ todayTotals().count }} hareket{{ todayTotals().transferCount ? ' · ' + todayTotals().transferCount + ' aktarım' : '' }}</span>
                                    </span>
                                </div>
                            }
                            @for (b of balances(); track b.register.id) {
                                <div class="flex flex-col gap-4 min-w-0 p-4 sm:p-5 rounded-lg border border-surface" [attr.data-testid]="'cash-balance-' + b.register.id">
                                    <ng-container *ngTemplateOutlet="registerTitle; context: { $implicit: b.register, icon: kindIcons[b.register.kind], kind: kindLabels[b.register.kind] }" />
                                    <span>
                                        <span class="block text-xs text-muted-color mb-1">Bakiye</span>
                                        <b class="cash-amount">{{ b.balance | money }}</b>
                                    </span>
                                    <span class="flex flex-wrap gap-x-5 gap-y-1 mt-auto pt-3 border-t border-surface text-sm">
                                        <span class="whitespace-nowrap">Giriş <b class="tabular-nums" [class]="inClass(b.today.inAmount)">{{ signedIn(b.today.inAmount) }}</b></span>
                                        <span class="whitespace-nowrap">Çıkış <b class="tabular-nums" [class]="outClass(b.today.outAmount)">{{ signedOut(b.today.outAmount) }}</b></span>
                                    </span>
                                </div>
                            }
                        </div>
                    }
                }
            }
        </div>

        <ng-template #registerTitle let-r let-icon="icon" let-kind="kind">
            <span class="flex items-center gap-3 min-w-0">
                <span class="grid place-items-center shrink-0 w-9 h-9 rounded-lg bg-surface-100 dark:bg-surface-800 text-muted-color" aria-hidden="true"><i [class]="icon"></i></span>
                <span class="min-w-0">
                    <span class="flex items-center gap-2 min-w-0">
                        <span class="truncate font-semibold">{{ r.name }}</span>
                        @if (r.isMain && r.name !== 'Ana kasa') {
                            <span class="shrink-0 rounded px-1.5 text-xs font-semibold bg-surface-100 dark:bg-surface-800 text-color">Ana kasa</span>
                        }
                    </span>
                    <span class="block text-xs text-muted-color" data-testid="cash-balance-kind">{{ kind }}</span>
                </span>
            </span>
        </ng-template>

        @if (clinicId && showBalances()) {
            <section class="card mb-0" aria-labelledby="cashTodayTitle" data-testid="cash-today">
                <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 mb-4">
                    <h5 id="cashTodayTitle" class="m-0">Bugünkü hareketler</h5>
                    @if (today()?.rows?.length) {
                        <span class="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-color" data-testid="cash-today-summary">
                            <span><b class="text-color">{{ todayTotals().count }}</b> hareket</span>
                            <span class="whitespace-nowrap">Giriş <b class="tabular-nums" [class]="inClass(todayTotals().inAmount)">{{ signedIn(todayTotals().inAmount) }}</b></span>
                            <span class="whitespace-nowrap">Çıkış <b class="tabular-nums" [class]="outClass(todayTotals().outAmount)">{{ signedOut(todayTotals().outAmount) }}</b></span>
                        </span>
                    }
                </div>
                @if (today(); as t) {
                    @if (t.rows.length === 0) {
                        <div class="flex items-center gap-4 p-4 sm:p-6 rounded-lg border border-dashed border-surface text-sm text-muted-color">
                            <span class="grid place-items-center shrink-0 w-11 h-11 rounded-full bg-surface-100 dark:bg-surface-800" aria-hidden="true"><i class="pi pi-inbox"></i></span>
                            <span><b class="block text-color font-semibold mb-1">Bugün kasa hareketi yok.</b>Tahsilat, para girişi ya da çıkışı girildiğinde burada saat sırasıyla görünür.</span>
                        </div>
                    } @else {
                        <app-cash-report-rows [rows]="t.rows" [timeOnly]="true" [canVoid]="canVoid()" label="Bugünkü kasa hareketleri" (voided)="load()" />
                    }
                }
                <div class="flex flex-wrap gap-x-6 mt-2 text-sm">
                    <a [routerLink]="reportRoute" class="inline-flex items-center min-h-11 text-primary font-medium hover:underline">Tarih aralığı ve dışa aktarma: Kasa hareketleri raporu</a>
                    @if (canManage()) {
                        <a [routerLink]="definitionsRoute" class="inline-flex items-center min-h-11 text-primary font-medium hover:underline">Kasaları ve türleri düzenle</a>
                    }
                </div>
            </section>
        }

        <p-dialog [visible]="!!form()" (visibleChange)="$event || form.set(null)" [header]="formTitle()" [modal]="true" [dismissableMask]="true" [draggable]="false" [style]="{ width: 'min(40rem, 96vw)' }">
            @if (form(); as f) {
                <app-cash-movement-forms
                    [clinicId]="clinicId!"
                    [registers]="activeRegisters()"
                    [categories]="categories()"
                    [kind]="f.kind"
                    [direction]="f.direction"
                    (saved)="onSaved($event)"
                    (cancelled)="form.set(null)"
                />
            }
        </p-dialog>
    `
})
export class CashRegisterPageComponent implements OnInit {
    private readonly service = inject(CashRegistersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    private readonly router = inject(Router);
    private readonly messages = inject(MessageService);

    protected readonly reportRoute = `${REPORTS_ROUTE}/cash-registers`;
    protected readonly definitionsRoute = CASH_REGISTER_DEFINITIONS_ROUTE;
    readonly clinicId = this.auth.getClinicId()?.trim() || null;

    readonly registers = signal<CashRegisterDto[]>([]);
    readonly categories = signal<CashMovementCategoryDto[]>([]);
    readonly activeRegisters = computed(() => this.registers().filter((r) => r.isActive));
    /** Banka ya da POS hesabı varsa toplam yalnız nakit değildir (M3). */
    readonly hasAccounts = computed(() => this.activeRegisters().some((r) => r.kind !== 'Cash'));
    protected readonly kindLabels = CASH_REGISTER_KIND_LABELS;
    protected readonly kindIcons = KIND_ICONS;
    /** Başlık altındaki gün: "8 Aralık 2026 Salı". */
    protected readonly todayLabel = `${formatDayMonthYearDisplay(new Date())} ${formatWeekdayDisplay(new Date())}`;
    readonly balances = signal<RegisterBalance[]>([]);
    /** Tüm kasa ve hesaplar için bugünün raporu: satırlar ve toplam. */
    readonly today = signal<CashRegisterReportDto | null>(null);
    /** Tüm kasaların bugünkü girişi/çıkışı; aktarım iki kasa arasında el değiştirdiği için dışarıda (sayısı ayrı). */
    readonly todayTotals = computed(() => cashReportRowTotals(this.today()?.rows ?? [], false));
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly form = signal<FormOpen>(null);
    readonly formTitle = computed(() => {
        const f = this.form();

        return !f ? '' : f.kind === 'transfer' ? (this.hasAccounts() ? 'Hesaplar arası aktarım' : 'Kasalar arası aktarım') : f.direction === 'In' ? 'Para girişi' : 'Para çıkışı';
    });

    readonly planLocked = computed(() => this.ro.lockedPlanFeature('CashManagement') !== null);
    private readonly writable = computed(() => !this.planLocked() && !this.ro.mutationBlocked());
    readonly canCreate = computed(() => this.writable() && this.auth.hasOperationClaim(CASH_MOVEMENTS_CREATE_CLAIM));
    readonly canVoid = computed(() => this.writable() && this.auth.hasOperationClaim(CASH_MOVEMENTS_VOID_CLAIM));
    readonly canManage = computed(() => this.writable() && this.auth.hasOperationClaim(CASH_REGISTERS_MANAGE_CLAIM));
    /** Temel'de bakiye yalnız paket düşmüş ve Ana kasa dışında kasası olan kiracıda okunur (eski sayfanın rapor kuralı). */
    readonly showBalances = computed(() => !this.planLocked() || this.registers().length > 1);

    private seq = 0;

    ngOnInit(): void {
        if (!this.clinicId) {
            return;
        }

        this.service.listCategories(false).subscribe({ next: (rows) => this.categories.set(rows), error: () => this.categories.set([]) });
        this.load();
    }

    /** Kasalar, kasa başına bugünkü bakiye ve tüm kasaların bugünkü hareketleri; işlem ve iptal sonrası yeniden. */
    load(): void {
        const clinicId = this.clinicId;

        if (!clinicId) {
            return;
        }

        const seq = ++this.seq;
        const day = localDateYyyyMmDd();

        this.loading.set(true);
        this.error.set(null);
        this.service.list(clinicId, true).subscribe({
            next: (registers) => {
                if (seq !== this.seq) {
                    return;
                }

                this.registers.set(registers);
                const active = registers.filter((r) => r.isActive);

                forkJoin([this.service.report(day, day, clinicId, null), ...active.map((r) => this.service.report(day, day, clinicId, r.id))]).subscribe({
                    next: ([all, ...each]) => {
                        if (seq === this.seq) {
                            this.today.set(all);
                            this.balances.set(
                                active.map((register, i) => ({ register, opening: each[i].openingBalance, balance: each[i].closingBalance, today: cashReportRowTotals(each[i].rows, true) }))
                            );
                            this.loading.set(false);
                        }
                    },
                    error: (err: unknown) => this.fail(seq, err)
                });
            },
            error: (err: unknown) => this.fail(seq, err)
        });
    }

    openForm(kind: CashFormKind, direction: CashMovementDirection): void {
        this.form.set({ kind, direction });
    }

    onSaved(text: string): void {
        this.form.set(null);
        addTracedToast(this.messages, 'CashRegisterPage', this.router.url, { severity: 'success', summary: 'Tamam', detail: text });
        this.load();
    }

    /** Net tutar: sıfır işaretsiz, değilse + / −. */
    signed(n: number): string {
        return n === 0 ? formatMoney(0) : `${n > 0 ? '+' : '−'}${formatMoney(Math.abs(n))}`;
    }

    signedIn(n: number): string {
        return n ? `+${formatMoney(n)}` : formatMoney(0);
    }

    signedOut(n: number): string {
        return n ? `−${formatMoney(n)}` : formatMoney(0);
    }

    /** Sıfır tutar soluk; giriş yeşil, çıkış kırmızı. */
    inClass(n: number): string {
        return n ? 'text-green-700 dark:text-green-400' : 'text-muted-color';
    }

    outClass(n: number): string {
        return n ? 'text-red-700 dark:text-red-400' : 'text-muted-color';
    }

    private fail(seq: number, err: unknown): void {
        if (seq === this.seq) {
            this.loading.set(false);
            this.error.set(panelHttpFailureMessage(err, 'Kasa bakiyeleri yüklenemedi.'));
        }
    }
}
