import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXPENSES_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { EXPENSES_ROUTE, REPORTS_ROUTE } from '@/app/core/routing/panel-navigation';
import type { IncomeExpenseReportDto } from '@/app/entities/expense/models/expense.model';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { IncomeExpenseSummaryComponent } from '@/app/features/reports/income-expense/components/income-expense-summary.component';
import { ymdToDisplay } from '@/app/features/reports/performance/utils/performance.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { DateRangeInputComponent } from '@/app/shared/forms/date-range-input/date-range-input.component';
import { type DateRange, monthToDateRange } from '@/app/shared/forms/date-range-input/date-range-presets';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppListFilterToggleComponent } from '@/app/shared/ui/list-filters/app-list-filter-toggle.component';
import { AppListFiltersComponent } from '@/app/shared/ui/list-filters/app-list-filters.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { fileNameFromContentDisposition, triggerBlobDownload } from '@/app/shared/utils/file-download.utils';


/**
 * Raporlar › Gelir-gider (M2, `EXPENSES_API_CONTRACT.md` §5): dönemin tahsilatı, gideri ve neti; türe ve yönteme göre gider, önceki
 * dönemle fark; Excel ve PDF. Hesap sunucudadır; işletme performansındaki bölümle aynı bileşen. Klinik panelin aktif klinik bağlamıdır
 * (yoksa erişilebilen klinikler). Yönetim raporudur, resmî kâr-zarar değildir.
 */
@Component({
    selector: 'app-income-expense-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        FormsModule,
        RouterLink,
        ButtonModule,
        MenuModule,
        ToggleSwitchModule,
        AppPageHeaderComponent,
        AppListFiltersComponent,
        AppListFilterToggleComponent,
        FilterFieldComponent,
        DateRangeInputComponent,
        IncomeExpenseSummaryComponent
    ],
    template: `
        <app-page-header [categoryLink]="reportsRoute" categoryLinkLabel="Raporlar" title="Gelir-gider" description="Dönemin tahsilatı eksi gideri; türe ve ödeme yöntemine göre gider, önceki dönemle karşılaştırma." />
        <p class="m-0 mb-4 text-sm text-muted-color" data-testid="income-expense-where">
            Giderler <a [routerLink]="expensesRoute" class="text-primary font-medium hover:underline">Muhasebe › Giderler</a> sekmesinde girilir. Yönetim raporudur, resmî kâr-zarar değildir.
        </p>

        <section class="card mb-4" aria-labelledby="incomeExpenseFilterTitle">
            <h5 id="incomeExpenseFilterTitle" class="mt-0 mb-3">Dönem</h5>
            <form (ngSubmit)="load()">
                <div class="sm:hidden flex justify-end"><app-list-filter-toggle [filters]="filters" /></div>
                <app-list-filters #filters [showClear]="false">
                    <app-filter-field label="Tarih aralığı" labelFor="ieDate" [active]="from() !== defaultRange.from || to() !== defaultRange.to" width="range">
                        <app-date-range-input inputId="ieDate" [from]="from()" [to]="to()" limit="past" [clearable]="false" (rangeChange)="setRange($event)" />
                    </app-filter-field>
                    <label class="flex items-center gap-2 text-sm pb-2" for="ieCompare">
                        <p-toggleswitch inputId="ieCompare" name="compare" [ngModel]="compare()" (ngModelChange)="compare.set($event); load()" />
                        Önceki dönemle karşılaştır
                    </label>
                </app-list-filters>
                <div class="mt-4 flex flex-wrap items-center gap-2">
                    <button pButton type="submit" [disabled]="loading()"><i class="p-button-icon pi pi-filter"></i>{{ copy.reportsApplyFilter }}</button>
                    <button pButton type="button" severity="secondary" [text]="true" (click)="reset()" [disabled]="loading()">{{ copy.buttonClear }}</button>
                    <button pButton type="button" severity="secondary" [outlined]="true" class="ml-auto" aria-haspopup="menu" (click)="exportMenu.toggle($event)" [disabled]="!report() || exporting()" data-testid="income-expense-export">
                        <i class="p-button-icon" [class]="exporting() ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>{{ copy.reportsExport }}<i class="pi pi-chevron-down text-xs" aria-hidden="true"></i>
                    </button>
                    <p-menu #exportMenu [popup]="true" [model]="exportItems" appendTo="body" />
                </div>
            </form>
        </section>

        @if (error(); as err) {
            <section class="card"><p class="text-danger text-sm m-0" role="alert">{{ err }}</p></section>
        } @else if (report(); as r) {
            <section class="card" [class.opacity-60]="loading()" aria-labelledby="incomeExpenseTitle" data-testid="income-expense-report">
                <h5 id="incomeExpenseTitle" class="mt-0 mb-1">{{ display(r.current.from) }} – {{ display(r.current.to) }}</h5>
                @if (r.previous; as prev) {
                    <p class="text-sm text-muted-color mt-0 mb-4">Karşılaştırılan dönem: {{ display(prev.from) }} – {{ display(prev.to) }}</p>
                } @else {
                    <div class="mb-4"></div>
                }
                <app-income-expense-summary [current]="r.current" [previous]="r.previous" [currency]="r.currency" [expensesRoute]="canCreateExpense ? expensesRoute : null" />
            </section>
        } @else if (loading()) {
            <section class="card"><p class="text-muted-color m-0" role="status">Yükleniyor…</p></section>
        }
    `
})
export class IncomeExpensePageComponent implements OnInit {
    private readonly service = inject(ExpensesService);
    private readonly auth = inject(AuthService);

    readonly copy = PANEL_COPY;
    readonly reportsRoute = REPORTS_ROUTE;
    readonly expensesRoute = EXPENSES_ROUTE;
    readonly canCreateExpense = this.auth.hasOperationClaim(EXPENSES_CREATE_CLAIM);
    private readonly clinicId = this.auth.getClinicId()?.trim() || null;

    /** Varsayılan dönem: ayın 1'i – bugün. */
    readonly defaultRange = monthToDateRange();
    readonly from = signal(this.defaultRange.from);
    readonly to = signal(this.defaultRange.to);
    readonly compare = signal(true);
    readonly report = signal<IncomeExpenseReportDto | null>(null);
    readonly loading = signal(false);
    readonly exporting = signal(false);
    readonly error = signal<string | null>(null);
    readonly exportItems: MenuItem[] = [
        { label: PANEL_COPY.reportsExportPdf, icon: 'pi pi-file-pdf', command: () => this.export('pdf') },
        { label: PANEL_COPY.reportsExportXlsx, icon: 'pi pi-file-excel', command: () => this.export('xlsx') }
    ];
    protected readonly display = ymdToDisplay;
    private seq = 0;

    ngOnInit(): void {
        this.load();
    }

    /** Tarih aralığı seçimi hemen uygulanır. */
    setRange(range: DateRange): void {
        this.from.set(range.from);
        this.to.set(range.to);
        this.load();
    }

    reset(): void {
        this.compare.set(true);
        this.setRange(this.defaultRange);
    }

    load(): void {
        const from = this.from();
        const to = this.to();

        if (!from || !to) {
            return;
        }

        const seq = ++this.seq;

        this.loading.set(true);
        this.error.set(null);
        this.service.incomeExpense(from, to, this.compare(), this.clinicId).subscribe({
            next: (r) => {
                if (seq === this.seq) {
                    this.loading.set(false);
                    this.report.set(r);
                }
            },
            error: (err: unknown) => {
                if (seq === this.seq) {
                    this.loading.set(false);
                    this.report.set(null);
                    this.error.set(panelHttpFailureMessage(err, 'Gelir-gider raporu yüklenemedi.'));
                }
            }
        });
    }

    /** Görünen dönemin dosyası; filtre değişip uygulanmadıysa ekrandaki rapor indirilir. */
    export(format: 'xlsx' | 'pdf'): void {
        const r = this.report();

        if (!r) {
            return;
        }

        this.exporting.set(true);
        this.service.exportIncomeExpense(format, r.current.from, r.current.to, this.clinicId).subscribe({
            next: (res) => {
                this.exporting.set(false);

                if (res.body) {
                    triggerBlobDownload(res.body, fileNameFromContentDisposition(res.headers.get('Content-Disposition')) ?? `gelir-gider-raporu.${format}`);
                }
            },
            error: (err: unknown) => {
                this.exporting.set(false);
                this.error.set(panelHttpFailureMessage(err, 'Dosya indirilemedi.'));
            }
        });
    }
}
