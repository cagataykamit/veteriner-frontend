import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { type ExpenseDto, expenseMethodLabel } from '@/app/entities/expense/models/expense.model';
import { StoredFileGalleryComponent } from '@/app/shared/files/stored-file-gallery.component';
import type { StoredFileVm } from '@/app/shared/files/stored-file.model';
import { StoredFileUploadComponent } from '@/app/shared/files/stored-file-upload.component';
import { StoredFilesService } from '@/app/shared/files/stored-files.service';
import { MoneyPipe } from '@/app/shared/pipes/money.pipe';
import { formatDateDisplay, formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';

/**
 * Gider ayrıntısı (Muhasebe › Giderler penceresi): alanlar, belgeler ve iptal. Kayıt ezilmez; iptal edilen giderin alanları ve belgesi
 * kalır, yeni belge eklenmez (`EXPENSES_API_CONTRACT.md` §1).
 */
@Component({
    selector: 'app-expense-detail',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, ButtonModule, MoneyPipe, StoredFileGalleryComponent, StoredFileUploadComponent],
    template: `
        @let e = expense();
        <div class="flex flex-col gap-4" data-testid="expense-detail">
            @if (e.isVoided) {
                <div class="rounded-lg border border-red-200 dark:border-red-800 px-3 py-2 text-sm" role="status" data-testid="expense-voided-note">
                    <b>İptal edildi</b> · {{ when(e.voidedAtUtc) }}{{ e.voidedByName ? ' · ' + e.voidedByName : '' }}
                    @if (e.voidReason) {
                        <div class="text-muted-color mt-1">Gerekçe: {{ e.voidReason }}</div>
                    }
                </div>
            }
            <dl class="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2 m-0 text-sm">
                <dt class="text-muted-color">Tarih</dt>
                <dd class="m-0">{{ day(e.expenseDate) }}</dd>
                <dt class="text-muted-color">Tür</dt>
                <dd class="m-0">{{ e.categoryName || '—' }}</dd>
                <dt class="text-muted-color">Tutar</dt>
                <dd class="m-0 font-semibold tabular-nums">{{ e.amount | money: e.currency }}</dd>
                <dt class="text-muted-color">Ödeme yöntemi</dt>
                <dd class="m-0">{{ methodLabel(e.method) }}{{ e.cashRegisterName ? ' · ' + e.cashRegisterName + ' çıkışı' : '' }}</dd>
                @if (e.supplierId) {
                    <dt class="text-muted-color">Tedarikçi</dt>
                    <dd class="m-0">
                        <a [routerLink]="['/panel/suppliers', e.supplierId]" class="text-primary font-medium no-underline" data-testid="expense-detail-supplier">{{ e.supplierName || 'Tedarikçi' }}</a>
                        <span class="text-muted-color"> · borçtan düşüldü</span>
                    </dd>
                }
                @if (e.documentNumber) {
                    <dt class="text-muted-color">Belge no</dt>
                    <dd class="m-0">{{ e.documentNumber }}</dd>
                }
                @if (e.description) {
                    <dt class="text-muted-color">Açıklama</dt>
                    <dd class="m-0 break-words">{{ e.description }}</dd>
                }
                <dt class="text-muted-color">Kaydeden</dt>
                <dd class="m-0">{{ e.createdByName || '—' }} · {{ when(e.createdAtUtc) }}</dd>
            </dl>

            <section aria-labelledby="expenseFilesTitle">
                <h6 id="expenseFilesTitle" class="mt-0 mb-2">Belgeler</h6>
                @if (filesError(); as err) {
                    <p class="text-danger text-sm m-0" role="alert">{{ err }}</p>
                } @else {
                    <app-stored-file-gallery [ownerPath]="ownerPath()" [files]="files()" altBase="Gider belgesi" emptyText="Belge eklenmemiş." />
                }
                @if (canAddFiles() && !e.isVoided) {
                    <div class="mt-3">
                        <app-stored-file-upload [ownerPath]="ownerPath()" [autoUpload]="true" (uploaded)="onUploaded($event)" />
                    </div>
                }
            </section>

            @if (canVoid() && !e.isVoided) {
                <div class="flex justify-end">
                    <button pButton type="button" severity="danger" [outlined]="true" (click)="voidRequested.emit()" data-testid="expense-void"><i class="pi pi-ban"></i>Gideri iptal et</button>
                </div>
            }
        </div>
    `
})
export class ExpenseDetailComponent implements OnInit {
    readonly expense = input.required<ExpenseDto>();
    readonly canAddFiles = input(false);
    readonly canVoid = input(false);
    readonly voidRequested = output<void>();
    /** Belge eklenince listedeki belge sayısı yenilenir. */
    readonly filesChanged = output<void>();

    private readonly filesService = inject(StoredFilesService);

    readonly ownerPath = computed(() => ApiEndpoints.expenses.filesOwner(this.expense().id));
    readonly files = signal<StoredFileVm[]>([]);
    readonly filesError = signal<string | null>(null);

    protected readonly methodLabel = expenseMethodLabel;
    protected readonly day = (ymd: string) => formatDateDisplay(ymd);
    protected readonly when = (utc: string | null) => formatUtcIsoAsLocalDateTimeDisplay(utc);

    ngOnInit(): void {
        if (this.expense().fileCount === 0) {
            return;
        }

        this.filesService.list(this.ownerPath()).subscribe({ next: (files) => this.files.set(files), error: (e: Error) => this.filesError.set(e.message) });
    }

    onUploaded(file: StoredFileVm): void {
        this.files.update((f) => [...f, file]);
        this.filesChanged.emit();
    }
}
