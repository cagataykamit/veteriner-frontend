import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PopoverModule } from 'primeng/popover';
import type { Subscription } from 'rxjs';
import type { OpenItemVisitKind, OpenItemVisitsQuery, OpenItemVisitVm, OpenItemVisitsVm } from '@/app/entities/visit/models/visit-vm.model';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { careStatusLabel } from '@/app/entities/visit/utils/visit-status.utils';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { addGregorianDaysToYmd, formatUtcIsoAsLocalDateTimeDisplay, toIstanbulDateInputValue } from '@/app/shared/utils/date.utils';

/** "Ücret yok" listesinin dönemi. Sayaç hep son 30 gündür; liste dönemle tamamına ulaşır (veri gizlenmez kuralı). */
export type UnchargedPeriod = 'last30' | 'last90' | 'last365' | 'all';

export const UNCHARGED_PERIODS: readonly { value: UnchargedPeriod; label: string }[] = [
    { value: 'last30', label: 'Son 30 gün' },
    { value: 'last90', label: 'Son 90 gün' },
    { value: 'last365', label: 'Son 1 yıl' },
    { value: 'all', label: 'Tüm tarihler' }
];

/** Açık iş listesinin sayfa boyu ("Daha fazla göster" ile eklenir). */
export const OPEN_ITEMS_PAGE_SIZE = 50;

/** Dönemin istek tarihleri (İstanbul günü). Son 30 gün tarih göndermez: backend Bugün penceresini kullanır, sayaçla aynı kalır. */
export function unchargedPeriodQuery(period: UnchargedPeriod, todayYmd: string): Pick<OpenItemVisitsQuery, 'fromDate' | 'toDate'> {
    switch (period) {
        case 'last90':
            return { fromDate: addGregorianDaysToYmd(todayYmd, -89) ?? undefined, toDate: todayYmd };
        case 'last365':
            return { fromDate: addGregorianDaysToYmd(todayYmd, -364) ?? undefined, toDate: todayYmd };
        case 'all':
            return { toDate: todayYmd };
        default:
            return {};
    }
}

/** Satırın ücret ekleme adresi: ücret en son muayeneye bağlanır, böylece önceki günün ziyareti de "ücret yok"tan çıkar. */
export function chargeLinkParams(row: OpenItemVisitVm): Record<string, string> {
    return {
        clientId: row.clientId,
        petId: row.petId,
        visitId: row.visitId,
        ...(row.latestExaminationId ? { examinationId: row.latestExaminationId } : {})
    };
}

/**
 * "Açık işler" şeridinde liste sayfası olmayan sayının çipi (ücret yok, önceki günden açık geliş). Tıklanınca küçük panel
 * sayının arkasındaki ziyaretleri yükler (`OPEN_ITEMS_API_CONTRACT.md` §10, her açılışta taze); satır işin yapılacağı yere götürür:
 * ücret yok → ücret ekleme, açık geliş → Tamamla (devam ediyor) ya da geliş düzeltmesi (hiç başlamamış).
 */
@Component({
    selector: 'app-today-open-visits-chip',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, ButtonModule, PopoverModule],
    template: `
        <button
            type="button"
            [class]="chipClass()"
            [attr.title]="title()"
            aria-haspopup="dialog"
            [attr.aria-expanded]="open()"
            (click)="panel.toggle($event)"
            [attr.data-testid]="'open-items-chip-' + kind()"
        >
            @if (icon()) {
                <i [class]="icon()" aria-hidden="true"></i>
            }
            {{ label() }}
            @if (value()) {
                <b class="tabular-nums">{{ value() }}</b>
            }
            <i class="pi text-[0.65rem]" [class]="open() ? 'pi-chevron-up' : 'pi-chevron-down'" aria-hidden="true"></i>
        </button>

        <p-popover #panel styleClass="w-[28rem] max-w-[calc(100vw-2rem)]" (onShow)="onShow()" (onHide)="open.set(false)">
            <div role="dialog" [attr.aria-labelledby]="titleId()" [attr.data-testid]="'open-items-panel-' + kind()">
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span [id]="titleId()" class="font-semibold">{{ heading() }}</span>
                    @if (data(); as d) {
                        <span class="text-xs text-muted-color">{{ d.totalCount }} geliş</span>
                    }
                </div>
                <p class="m-0 mb-1 text-xs text-muted-color">{{ hint() }}</p>
                @if (kind() === 'Uncharged') {
                    <div class="flex flex-wrap gap-1 mb-1" role="group" aria-label="Dönem" data-testid="open-items-period">
                        @for (p of periods; track p.value) {
                            <button
                                pButton
                                type="button"
                                size="small"
                                [text]="period() !== p.value"
                                [outlined]="period() === p.value"
                                [attr.aria-pressed]="period() === p.value"
                                (click)="setPeriod(p.value)"
                                [attr.data-testid]="'open-items-period-' + p.value"
                            >
                                {{ p.label }}
                            </button>
                        }
                    </div>
                }

                @if (loading()) {
                    <p class="m-0 py-3 text-sm text-muted-color"><i class="pi pi-spin pi-spinner mr-1" aria-hidden="true"></i>Yükleniyor…</p>
                } @else if (error(); as message) {
                    <p class="m-0 py-3 text-sm text-red-700 dark:text-red-300" role="alert">{{ message }}</p>
                } @else if (data(); as d) {
                    @if (d.items.length === 0) {
                        <p class="m-0 py-3 text-sm text-muted-color">Açık kayıt kalmadı.</p>
                    } @else {
                        <ul class="list-none m-0 p-0 max-h-80 overflow-y-auto flex flex-col divide-y divide-surface-200 dark:divide-surface-700">
                            @for (r of d.items; track r.visitId) {
                                <li class="flex items-center gap-2 py-1 min-h-(--touch-target)" data-testid="open-items-row">
                                    <span class="flex-1 min-w-0 text-sm leading-tight">
                                        <span class="block truncate font-medium">{{ r.petName }} · {{ r.clientName }}</span>
                                        <span class="block truncate text-xs text-muted-color">{{ detail(r) }}</span>
                                    </span>
                                    @if (kind() === 'Uncharged') {
                                        @if (canAddCharge()) {
                                            <a pButton size="small" [text]="true" class="shrink-0 touch:min-h-(--touch-target)" [routerLink]="chargeRoute" [queryParams]="chargeParams(r)" (click)="panel.hide()" data-testid="open-items-add-charge">Ücret ekle</a>
                                        }
                                        @if (canCompleteVisit() && r.careStatus === 'Completed') {
                                            <button pButton type="button" size="small" [text]="true" severity="secondary" class="shrink-0 touch:min-h-(--touch-target)" title="Gerçekten ücretsiz bir gelişse listeden çıkar" (click)="panel.hide(); markNoCharge.emit(r)" data-testid="open-items-mark-no-charge">Ücretsiz</button>
                                        }
                                    } @else if (r.careStatus === 'InProgress' && canCompleteVisit()) {
                                        <button pButton type="button" size="small" [text]="true" class="shrink-0 touch:min-h-(--touch-target)" (click)="panel.hide(); complete.emit(r)" data-testid="open-items-complete">Tamamla</button>
                                    } @else if (r.careStatus !== 'InProgress' && canCorrectVisit()) {
                                        <button pButton type="button" size="small" [text]="true" class="shrink-0 touch:min-h-(--touch-target)" title="Tamamlandı ya da yanlış geliş olarak düzelt" (click)="panel.hide(); correct.emit(r)" data-testid="open-items-correct">Düzelt</button>
                                    }
                                </li>
                            }
                        </ul>
                        @if (d.totalCount > d.items.length) {
                            <div class="flex items-center justify-between gap-2 pt-2">
                                <span class="text-xs text-muted-color">{{ d.totalCount }} gelişten {{ d.items.length }} tanesi gösteriliyor.</span>
                                <button pButton type="button" size="small" [text]="true" [loading]="loadingMore()" (click)="loadMore()" data-testid="open-items-more">Daha fazla göster</button>
                            </div>
                        }
                        @if (moreError(); as message) {
                            <p class="m-0 pt-1 text-xs text-red-700 dark:text-red-300" role="alert">{{ message }}</p>
                        }
                    }
                }
            </div>
        </p-popover>
    `
})
export class TodayOpenVisitsChipComponent {
    private readonly visits = inject(VisitsService);
    private readonly destroyRef = inject(DestroyRef);

    readonly kind = input.required<OpenItemVisitKind>();
    readonly label = input.required<string>();
    /** Sayı ve birimi ("11 geliş"); kalın yazılır. */
    readonly value = input.required<string>();
    readonly title = input('');
    readonly icon = input('');
    /** Çipin bütün görünümü şeridin tek ton kuralından gelir (`today-open-items`). */
    readonly chipClass = input('');
    /** Ücret oluşturma yetkisi var ve işletme salt okunur değil. */
    readonly canAddCharge = input(false);
    /** Devam eden gelişi tamamlama (`Visits.Update`) ve işletme salt okunur değil. */
    readonly canCompleteVisit = input(false);
    /** Hiç başlamamış gelişi düzeltme (`Visits.Correct`) ve işletme salt okunur değil. */
    readonly canCorrectVisit = input(false);
    /** Ücret yok listesinin açılış dönemi (son 30 günde kayıt yokken eski gelişler doğrudan "Tüm tarihler" ile açılır). */
    readonly initialPeriod = input<UnchargedPeriod>('last30');
    /** Devam eden açık gelişi tamamla (Bugün'deki Tamamla ile aynı akış). */
    readonly complete = output<OpenItemVisitVm>();
    /** Hiç başlamamış açık gelişi düzeltme diyaloğunda kapat (Tamamlandı ya da yanlış geliş). */
    readonly correct = output<OpenItemVisitVm>();
    /** "Ücret yok" listesinde tamamlanmış gelişi bilinçli ücretsiz işaretle (onay sayfada sorulur). */
    readonly markNoCharge = output<OpenItemVisitVm>();

    readonly chargeRoute = '/panel/charges/new';
    readonly chargeParams = chargeLinkParams;
    readonly open = signal(false);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly data = signal<OpenItemVisitsVm | null>(null);
    readonly loadingMore = signal(false);
    readonly moreError = signal<string | null>(null);
    readonly periods = UNCHARGED_PERIODS;
    /** Yalnız ücret yok listesinde; panel kapanıp açılınca seçim korunur. */
    readonly period = linkedSignal<UnchargedPeriod>(() => this.initialPeriod());
    private loadSub?: Subscription;

    readonly titleId = computed(() => `openItemsPanelTitle-${this.kind()}`);
    readonly heading = computed(() => (this.kind() === 'Uncharged' ? 'Ücret kaydı olmayan gelişler' : 'Önceki günden açık gelişler'));
    readonly hint = computed(() =>
        this.kind() === 'Uncharged'
            ? 'İşlem yapılmış, ücret yazılmamış. En eski önce. Çipteki sayı son 30 gündür; daha eskisi için dönemi değiştirin.'
            : 'Bugünden önce gelmiş, tamamlanmamış. En eski önce.'
    );

    detail(r: OpenItemVisitVm): string {
        const parts = [formatUtcIsoAsLocalDateTimeDisplay(r.arrivedAtUtc)];

        if (this.kind() === 'Incomplete') {
            parts.push(careStatusLabel(r.careStatus));
        }

        if (r.responsibleVeterinarianName) {
            parts.push(r.responsibleVeterinarianName);
        }

        if ((r.chargeableWorkCount ?? 0) > 0) {
            parts.push(`${r.chargeableWorkCount} işlem`);
        }

        return parts.join(' · ');
    }

    /** Her açılışta yeniden yüklenir: sayı ile liste aynı anda okunur, kapatılan kayıt listede kalmaz. */
    onShow(): void {
        this.open.set(true);
        this.loadFirstPage();
    }

    setPeriod(period: UnchargedPeriod): void {
        if (period === this.period()) {
            return;
        }

        this.period.set(period);
        this.loadFirstPage();
    }

    /** Sonraki sayfayı listenin sonuna ekler; hata yüklenmiş satırları silmez. */
    loadMore(): void {
        const current = this.data();

        if (!current || this.loadingMore() || current.items.length >= current.totalCount) {
            return;
        }

        this.loadSub?.unsubscribe();
        this.loadingMore.set(true);
        this.moreError.set(null);
        this.loadSub = this.visits
            .getOpenItemVisits(this.kind(), this.query(current.page + 1))
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (d) => {
                    this.data.set({ ...d, items: [...current.items, ...d.items] });
                    this.loadingMore.set(false);
                },
                error: (e: unknown) => {
                    this.moreError.set(panelHttpFailureMessage(e, 'Sonraki gelişler yüklenemedi.'));
                    this.loadingMore.set(false);
                }
            });
    }

    private loadFirstPage(): void {
        this.loadSub?.unsubscribe();
        this.loading.set(true);
        this.loadingMore.set(false);
        this.error.set(null);
        this.moreError.set(null);
        this.loadSub = this.visits
            .getOpenItemVisits(this.kind(), this.query(1))
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (d) => {
                    this.data.set(d);
                    this.loading.set(false);
                },
                error: (e: unknown) => {
                    this.data.set(null);
                    this.error.set(panelHttpFailureMessage(e, 'Açık iş listesi yüklenemedi.'));
                    this.loading.set(false);
                }
            });
    }

    private query(page: number): OpenItemVisitsQuery {
        const range = this.kind() === 'Uncharged' ? unchargedPeriodQuery(this.period(), toIstanbulDateInputValue(new Date().toISOString())) : {};

        return { ...range, page, pageSize: OPEN_ITEMS_PAGE_SIZE };
    }
}
