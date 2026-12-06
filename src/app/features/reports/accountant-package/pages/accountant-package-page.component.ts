import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '@/app/core/auth/auth.service';
import { REPORTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { ExpensesService } from '@/app/entities/expense/services/expenses.service';
import { DateRangeInputComponent } from '@/app/shared/forms/date-range-input/date-range-input.component';
import { type DateRange, formatDateRangeDisplay, istanbulTodayYmd, resolveDateRangePresets } from '@/app/shared/forms/date-range-input/date-range-presets';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { fileNameFromContentDisposition, triggerBlobDownload } from '@/app/shared/utils/file-download.utils';

/** Dosyanın sayfaları (sunucudaki sırayla, `ACCOUNTANT_PACKAGE_API_CONTRACT.md` §2). */
const SHEETS: readonly { readonly name: string; readonly icon: string; readonly text: string }[] = [
    { name: 'Özet', icon: 'pi pi-list', text: 'Bölüm toplamları: türe göre e-belge, KDV oranına göre matrah ve KDV, yönteme göre tahsilat, türe göre gider, hesap bakiyeleri.' },
    { name: 'e-Belgeler', icon: 'pi pi-file', text: 'Dönemde kesilen e-Fatura, e-Arşiv ve e-SMM; belge no, ETTN, alıcı, matrah, KDV, toplam. İptal edilenler durumuyla.' },
    { name: 'Tahsilatlar', icon: 'pi pi-wallet', text: 'Tahsilat, iptal ve kredi iadesi; ödeme yöntemi ve hesapla. İptal ve iade eksi yazılır.' },
    { name: 'Giderler', icon: 'pi pi-receipt', text: 'Gider kayıtları: tür, belge no, ödeme yöntemi, hesap ve tutar.' },
    { name: 'Kasa ve Banka', icon: 'pi pi-building-columns', text: 'Kasa, banka ve POS hareketleri; devreden ve dönem sonu bakiyesiyle.' }
];

/**
 * Raporlar › Muhasebe › Muhasebeci dökümü (M6, `ACCOUNTANT_PACKAGE_API_CONTRACT.md`): seçilen dönemin e-belgeleri, tahsilatları, giderleri
 * ve kasa/banka hareketleri tek Excel'de; mali müşavire gönderilir. Dosya sunucuda üretilir, ekranda önizleme yok. Klinik panelin aktif
 * klinik bağlamıdır. Varsayılan dönem geçen ay (ay sonu kapanışı).
 */
@Component({
    selector: 'app-accountant-package-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ButtonModule, AppPageHeaderComponent, FilterFieldComponent, DateRangeInputComponent],
    template: `
        <app-page-header
            [categoryLink]="reportsRoute"
            categoryLinkLabel="Raporlar"
            title="Muhasebeci dökümü"
            description="Dönemin e-belgeleri, tahsilatları, giderleri ve kasa hareketleri tek Excel dosyasında; mali müşavirinize gönderin."
        />

        <section class="card mb-4" aria-labelledby="accountantPackagePeriodTitle">
            <h5 id="accountantPackagePeriodTitle" class="mt-0 mb-3">Dönem</h5>
            <div class="flex flex-wrap items-end gap-3">
                <app-filter-field label="Tarih aralığı" labelFor="apDate" width="range">
                    <app-date-range-input inputId="apDate" [from]="from()" [to]="to()" limit="past" [clearable]="false" (rangeChange)="setRange($event)" />
                </app-filter-field>
                <button pButton type="button" class="mb-px" (click)="download()" [disabled]="downloading()" data-testid="accountant-package-download">
                    <i class="p-button-icon" [class]="downloading() ? 'pi pi-spin pi-spinner' : 'pi pi-file-excel'"></i>Excel indir
                </button>
            </div>
            @if (error(); as err) {
                <p class="text-danger text-sm mt-3 mb-0" role="alert">{{ err }}</p>
            } @else if (downloaded(); as d) {
                <p class="text-sm text-muted-color mt-3 mb-0" role="status" data-testid="accountant-package-done">{{ d }} indirildi.</p>
            }
        </section>

        <section class="card" aria-labelledby="accountantPackageSheetsTitle">
            <h5 id="accountantPackageSheetsTitle" class="mt-0 mb-3">Dosyada neler var</h5>
            <ul class="list-none m-0 p-0 flex flex-col gap-3" data-testid="accountant-package-sheets">
                @for (s of sheets; track s.name) {
                    <li class="flex gap-3">
                        <i [class]="s.icon + ' text-muted-color mt-1'" aria-hidden="true"></i>
                        <div>
                            <div class="font-medium">{{ s.name }}</div>
                            <div class="text-sm text-muted-color">{{ s.text }}</div>
                        </div>
                    </li>
                }
            </ul>
            <p class="text-sm text-muted-color mt-4 mb-0">
                Yönetim dökümüdür; resmî defter (yevmiye, mizan) yerine geçmez. e-Belgelerin resmî hâli e-belge sağlayıcınızdadır. Görme yetkiniz olmayan bölüm dosyaya girmez.
            </p>
        </section>
    `
})
export class AccountantPackagePageComponent {
    private readonly service = inject(ExpensesService);
    private readonly auth = inject(AuthService);

    readonly reportsRoute = REPORTS_ROUTE;
    readonly sheets = SHEETS;
    private readonly clinicId = this.auth.getClinicId()?.trim() || null;

    /** Varsayılan dönem: geçen ay (muhasebeciye ay sonu verilir). */
    private readonly defaultRange = lastMonthRange();
    readonly from = signal(this.defaultRange.from);
    readonly to = signal(this.defaultRange.to);
    readonly downloading = signal(false);
    readonly error = signal<string | null>(null);
    /** Son indirilen dönem (ekranda kısa onay). */
    readonly downloaded = signal<string | null>(null);

    setRange(range: DateRange): void {
        this.from.set(range.from);
        this.to.set(range.to);
        this.downloaded.set(null);
    }

    download(): void {
        const range = { from: this.from(), to: this.to() };

        this.downloading.set(true);
        this.error.set(null);
        this.downloaded.set(null);
        this.service.exportAccountantPackage(range.from, range.to, this.clinicId).subscribe({
            next: (res) => {
                this.downloading.set(false);

                if (res.body) {
                    triggerBlobDownload(res.body, fileNameFromContentDisposition(res.headers.get('Content-Disposition')) ?? 'muhasebeci-dokumu.xlsx');
                    this.downloaded.set(`${formatDateRangeDisplay(range)} dökümü`);
                }
            },
            error: (err: unknown) => {
                this.downloading.set(false);
                this.error.set(panelHttpFailureMessage(err, 'Döküm indirilemedi.'));
            }
        });
    }
}

function lastMonthRange(today: string = istanbulTodayYmd()): DateRange {
    const { from, to } = resolveDateRangePresets(['lastMonth'], today)[0];

    return { from, to };
}
