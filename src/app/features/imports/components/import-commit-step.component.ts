import { Component, computed, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ImportJobProgressComponent } from '@/app/features/imports/components/import-job-progress.component';
import type { ImportBalanceDifferenceMode, ImportBatchDto, ImportCommitProgressDto, ImportFileFormat, ImportOnErrors, ImportPreviewDto, ImportTable } from '@/app/features/imports/models/import-api.model';
import { IMPORTS_ROUTE } from '@/app/core/routing/panel-navigation';
import { ImportsService } from '@/app/features/imports/services/imports.service';
import { saveDownload } from '@/app/features/imports/utils/import-download.utils';
import { canStartRollback, importCommitBlockers, importErrorCode, importErrorMessage, importIssueLabel, importStatusLabel, isEndpointUnavailable, reminderEmailTotal, reminderImpactCurrentCount } from '@/app/features/imports/utils/import-labels.utils';
import { rollbackWindowBeforeCommitText, rollbackWindowSentence, rollbackWindowState } from '@/app/features/imports/utils/import-rollback-window.utils';
import { IMPORT_TABLE_LABELS, IMPORT_TABLES } from '@/app/features/imports/utils/import-schema.utils';
import { formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

/** Aktarılan kayıtların panel listeleri; listesi olmayan tablolar (klinik geçmiş, hesap hareketleri) bağlantı almaz. */
const RECORD_LIST_ROUTES: Partial<Record<ImportTable, string>> = {
    customers: '/panel/clients',
    pets: '/panel/pets',
    vaccinations: '/panel/vaccinations',
    appointments: '/panel/appointments',
    products: '/panel/products'
};

/**
 * Adım 4: onay, ilerleme ve sonuç (B4 uçları). "Henüz etkin değil" yedeği yalnız uç gerçekten dağıtılmamışsa
 * (gövdesiz 404 / 405 / 501) gösterilir; başarı hiçbir koşulda varsayılmaz, durum yalnız sunucu yanıtından gelir.
 */
@Component({
    selector: 'app-import-commit-step',
    standalone: true,
    imports: [NgTemplateOutlet, RouterLink, FormsModule, ButtonModule, CheckboxModule, MessageModule, SelectModule, ImportJobProgressComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @switch (batch().status) {
            @case ('Validated') {
                <p class="mt-0">Onayladığınızda yukarıdaki doğrulama sonucuna göre kayıtlar oluşturulur. İşlem arka planda sürer; sekmeyi kapatsanız da devam eder.</p>

                <dl class="grid grid-cols-2 sm:grid-cols-4 gap-3 m-0 mb-4 text-sm">
                    <div>
                        <dt class="text-muted-color">Oluşturulacak</dt>
                        <dd class="m-0 text-xl font-medium">{{ totals().willCreate }}</dd>
                    </div>
                    <div>
                        <dt class="text-muted-color">Mevcutla eşleşecek</dt>
                        <dd class="m-0 text-xl font-medium">{{ totals().willMatch }}</dd>
                    </div>
                    <div>
                        <dt class="text-muted-color">Atlanacak</dt>
                        <dd class="m-0 text-xl font-medium">{{ totals().willSkip }}</dd>
                    </div>
                    <div>
                        <dt class="text-muted-color">Aktarılmayacak (eksik bilgi)</dt>
                        <dd class="m-0 text-xl font-medium">{{ totals().error }}</dd>
                    </div>
                </dl>

                @if (totals().error > 0) {
                    <div class="flex flex-col gap-1 mb-4">
                        <label for="importOnErrors" class="text-sm font-medium">Eksik bilgili satırlar</label>
                        <p-select inputId="importOnErrors" [options]="onErrorsOptions" optionLabel="label" optionValue="value" [(ngModel)]="onErrors" class="w-full md:w-[28rem]" />
                        <small class="text-muted-color">Bu satırlar indirilebilir listede kalır; eski programda düzeltip sonradan yeni içe aktarma olarak yükleyebilirsiniz.</small>
                    </div>
                }

                @if (openingBalances(); as o) {
                    <p class="mt-0 mb-4 text-sm" data-testid="import-opening-balances">
                        <i class="pi pi-wallet mr-1" aria-hidden="true"></i>Devir: {{ o.debtCount }} müşteriye toplam <strong>{{ money(o.debtTotal) }}</strong> borç@if (o.creditCount > 0) {, {{ o.creditCount }} müşteriye toplam
                        <strong>{{ money(o.creditTotal) }}</strong> alacak} açılacak. Eski programdaki borç listesinin toplamıyla karşılaştırın; devir ciroya ve kasaya girmez.
                    </p>
                }

                @if (balanceDifferences(); as d) {
                    <section class="rounded-border border border-surface-200 dark:border-surface-700 p-4 mb-4" aria-labelledby="import-balance-title" data-testid="import-balance-differences">
                        <h6 id="import-balance-title" class="mt-0 mb-1">Bakiye farkı: {{ d.count }} müşteri</h6>
                        <p class="mt-0 mb-3 text-sm text-muted-color">
                            Bu müşteriler sistemde zaten var, ama eski programdaki bakiyeleri sistemdekinden farklı. Bakiyeler kendiliğinden değişmez. Farkı devir olarak açarsanız artı fark devir borcu, eksi fark devir alacağı olur; ciroya,
                            gün sonuna ve kasaya girmez.
                        </p>
                        <div class="overflow-x-auto mb-3">
                            <table class="w-full text-sm">
                                <thead>
                                    <tr class="text-left text-muted-color">
                                        <th class="font-normal py-1 pr-3">Müşteri</th>
                                        <th class="font-normal py-1 pr-3 text-right">Sistemde</th>
                                        <th class="font-normal py-1 pr-3 text-right">Dosyada</th>
                                        <th class="font-normal py-1 text-right">Fark</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    @for (i of d.items; track i.rowNumber) {
                                        <tr class="border-t border-surface-200 dark:border-surface-700">
                                            <td class="py-1 pr-3">{{ i.clientName ?? 'Satır ' + i.rowNumber }}</td>
                                            <td class="py-1 pr-3 text-right tabular-nums">{{ money(i.currentBalance) }}</td>
                                            <td class="py-1 pr-3 text-right tabular-nums">{{ money(i.fileBalance) }}</td>
                                            <td class="py-1 text-right tabular-nums font-medium">{{ i.difference > 0 ? '+' : '' }}{{ money(i.difference) }}</td>
                                        </tr>
                                    }
                                </tbody>
                            </table>
                        </div>
                        @if (d.truncated) {
                            <p class="mt-0 mb-3 text-sm text-muted-color">İlk {{ d.items.length }} müşteri gösteriliyor (en büyük farklar).</p>
                        }
                        <div class="flex flex-col gap-1">
                            <label for="importBalanceDifferences" class="text-sm font-medium">Farklar</label>
                            <p-select inputId="importBalanceDifferences" [options]="balanceOptions()" optionLabel="label" optionValue="value" [(ngModel)]="balanceMode" class="w-full md:w-[28rem]" />
                        </div>
                    </section>
                }

                <p-message severity="info" class="w-full mb-4">
                    İçe aktarılan aşılar ve randevular için hatırlatma e-postası gönderilmez. Hatırlatmaları aktarım bittikten sonra, sayıyı görerek siz açarsınız. Açık bakiye devir ücreti olarak müşterinin hesabına yazılır; ciroya,
                    gün sonuna ve kasaya girmez.
                </p-message>

                @if (unavailable()) {
                    <p-message severity="warn" class="w-full mb-4" role="status"> Uygulama henüz etkin değil. Doğrulama sonucunuz korunuyor ve hiçbir kayıt oluşturulmadı. Özellik açıldığında bu sayfadan devam edebilirsiniz. </p-message>
                }
                @if (error()) {
                    <p-message severity="error" class="w-full mb-4" role="alert">
                        {{ error() }}
                        @if (blockers().length) {
                            <ul class="mt-2 mb-0 pl-4">
                                @for (b of blockers(); track b) {
                                    <li>{{ issueLabel(b) }}</li>
                                }
                            </ul>
                        }
                    </p-message>
                }

                @if (!canCommitClaim()) {
                    <p-message severity="info" class="w-full">Aktarmayı başlatmak için aktarma yetkisi gerekir.</p-message>
                } @else {
                    @if (beforeCommitText(); as t) {
                        <p class="mt-0 mb-3 text-sm text-muted-color" data-testid="import-commit-rollback-window"><i class="pi pi-undo mr-2" aria-hidden="true"></i>{{ t }}</p>
                    }
                    <div class="flex items-start gap-2 mb-4">
                        <p-checkbox inputId="importConfirm" [binary]="true" [(ngModel)]="confirmed" />
                        <label for="importConfirm" class="cursor-pointer">Özeti inceledim; kayıtların yukarıdaki gibi oluşturulmasını onaylıyorum.</label>
                    </div>
                    <button pButton type="button" [disabled]="!confirmed || !preview()?.canCommit || busy()" (click)="commit()"><i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : 'pi pi-play'"></i>Aktarmayı başlat</button>
                }
            }
            @case ('Committing') {
                <p class="mt-0">Kayıtlar oluşturuluyor. Bu sayfayı kapatabilirsiniz; işlem arka planda sürer.</p>
                <app-import-job-progress [progress]="progress() ?? batch().progress ?? null" [stalled]="stalled()" />
            }
            @case ('CommitFailed') {
                <p-message severity="error" class="w-full mb-4" role="alert"
                    >Aktarma sırasında beklenmeyen bir sorun oluştu ve işlem durdu. Şimdiye dek oluşan kayıtlar korunur; aşağıdaki sayılar nelerin aktarıldığını gösterir. Lütfen destek ekibiyle iletişime geçin.</p-message
                >
                <ng-container *ngTemplateOutlet="result" />
            }
            @case ('Committed') {
                <p-message severity="success" class="w-full mb-4">Aktarma tamamlandı{{ batch().committedAtUtc ? ' · ' + date(batch().committedAtUtc!) : '' }}.</p-message>
                @if (afterCommitText(); as t) {
                    <p-message [severity]="afterCommitWarn() ? 'warn' : 'info'" class="w-full mb-4" role="status" data-testid="import-committed-rollback-window"><i class="pi pi-undo mr-2" aria-hidden="true"></i>{{ t }}</p-message>
                }
                @if (recordLinks().length > 0 || canRollbackNow()) {
                    <div class="flex flex-wrap gap-2 mb-4" data-testid="import-committed-actions">
                        @for (link of recordLinks(); track link.route) {
                            <a pButton size="small" severity="secondary" [routerLink]="link.route"><i class="p-button-icon pi pi-list"></i>{{ link.label }}</a>
                        }
                        @if (canRollbackNow()) {
                            <a pButton size="small" severity="danger" [outlined]="true" [routerLink]="[importsRoute, batch().id, 'rollback']" data-testid="import-committed-rollback"><i class="p-button-icon pi pi-undo"></i>Geri al</a>
                        }
                    </div>
                }
                <ng-container *ngTemplateOutlet="result" />

                @if (batch().summary.vaccinations.created > 0) {
                    <section class="rounded-border border border-surface-200 dark:border-surface-700 p-4 mt-4" data-testid="import-overdue-vaccinations">
                        <h6 class="mt-0 mb-2"><i class="pi pi-clock mr-2"></i>Eski programdan gelen gecikmiş aşılar</h6>
                        <p class="mt-0 text-sm">
                            Vadesi geçmiş ve yapılmamış aşıların listesi (müşteri, telefon, hasta, aşı, vade, gecikme günü); sahipleri bu listeyle arayabilirsiniz. Bu aşılar hasta kartında ve
                            aşı listesinde ("1 aydan eski gecikmişleri de göster") görünür; pano ve Bugün uyarıları yalnız son 1 ayı sayar.
                        </p>
                        <div class="flex flex-wrap gap-2">
                            <button pButton type="button" size="small" severity="secondary" [disabled]="overdueBusy() === 'xlsx'" (click)="downloadOverdue('xlsx')"><i class="p-button-icon" [class]="overdueBusy() === 'xlsx' ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>Listeyi indir (Excel)</button>
                            <button pButton type="button" size="small" severity="secondary" [text]="true" [disabled]="overdueBusy() === 'csv'" (click)="downloadOverdue('csv')">CSV</button>
                        </div>
                        @if (overdueError()) {
                            <p-message severity="error" class="w-full mt-2" role="alert">{{ overdueError() }}</p-message>
                        }
                    </section>
                }

                @if (preview(); as p) {
                    @if (p.summary.vaccinations.total > 0 || p.summary.appointments.total > 0) {
                        <section class="rounded-border border border-surface-200 dark:border-surface-700 p-4 mt-4">
                            <h6 class="mt-0 mb-2"><i class="pi pi-bell mr-2"></i>Aşı ve randevu hatırlatmaları</h6>
                            @if (batch().remindersReleasedAtUtc) {
                                <p class="m-0">Hatırlatmalar {{ date(batch().remindersReleasedAtUtc!) }} tarihinde açıldı. Bu işlem geri alınamaz.</p>
                                @if (releaseNote()) {
                                    <p-message severity="info" class="w-full mt-2" role="status">{{ releaseNote() }}</p-message>
                                }
                            } @else {
                                <p class="mt-0">
                                    Şu an hatırlatmalar <strong>kapalıdır</strong>; hiçbir e-posta gitmedi. Açarsanız, yakın zamanda vadesi gelen aşı ve başlayan randevular için müşterilere
                                    <strong>{{ releaseCount(p) }}</strong> e-posta gidebilir ({{ p.reminderImpact.emailsWithinReminderWindow }} aşı, {{ p.reminderImpact.reminderWindowDays }} gün içinde; {{ p.reminderImpact.appointmentEmailsWithinReminderWindow ?? 0 }} randevu,
                                    {{ p.reminderImpact.appointmentReminderWindowHours ?? 0 }} saat içinde). Tarihler yaklaştıkça yenileri de oluşur. Gönderilen e-postalar geri alınamaz; hatırlatmaları açmak da geri alınamaz.
                                </p>
                                @if (!p.reminderImpact.tenantRemindersEnabled) {
                                    <p-message severity="info" class="w-full mb-2" role="status">Kliniğinizin aşı hatırlatma ayarı kapalı; açsanız da ayar açılana kadar aşı e-postası gitmez.</p-message>
                                }
                                @if (p.summary.appointments.total > 0 && p.reminderImpact.tenantAppointmentRemindersEnabled === false) {
                                    <p-message severity="info" class="w-full mb-2" role="status">Kliniğinizin randevu hatırlatma ayarı kapalı; açsanız da ayar açılana kadar randevu e-postası gitmez.</p-message>
                                }
                                @if (releaseUnavailable()) {
                                    <p-message severity="warn" class="w-full" role="status">Hatırlatmaları açma özelliği henüz etkin değil.</p-message>
                                } @else if (!canCommitClaim()) {
                                    <small class="text-muted-color">Hatırlatmaları açmak için aktarma yetkisi gerekir.</small>
                                } @else if (!confirmingRelease()) {
                                    <button pButton type="button" size="small" severity="secondary" (click)="confirmingRelease.set(true)"><i class="p-button-icon pi pi-bell"></i>Hatırlatmaları aç…</button>
                                } @else {
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="text-sm">{{ releaseCount(p) }} e-postalık hatırlatma açılsın mı? Bu işlem geri alınamaz.</span>
                                        <button pButton type="button" size="small" [disabled]="releaseBusy()" (click)="release(p)">@if (releaseBusy()) {<i class="p-button-icon pi pi-spin pi-spinner"></i>}Evet, aç</button>
                                        <button pButton type="button" size="small" severity="secondary" (click)="confirmingRelease.set(false)">Vazgeç</button>
                                    </div>
                                }
                                @if (releaseError()) {
                                    <p-message severity="error" class="w-full mt-2" role="alert">{{ releaseError() }}</p-message>
                                }
                            }
                        </section>
                    }
                }
            }
            @default {
                <p-message severity="info" class="w-full mb-4">Bu içe aktarmanın durumu: {{ statusLabel(batch().status) }}.</p-message>
                <ng-container *ngTemplateOutlet="result" />
            }
        }

        <ng-template #result>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                @for (t of resultTables(); track t.key) {
                    <div class="rounded-border border border-surface-200 dark:border-surface-700 p-4">
                        <div class="font-medium mb-2">{{ t.label }}</div>
                        <dl class="grid grid-cols-2 gap-x-3 gap-y-1 m-0 text-sm">
                            <dt class="text-muted-color">Oluşturuldu</dt>
                            <dd class="m-0 text-right">{{ t.s.created }}</dd>
                            <dt class="text-muted-color">Mevcutla eşleşti</dt>
                            <dd class="m-0 text-right">{{ t.s.matched }}</dd>
                            <dt class="text-muted-color">Atlandı</dt>
                            <dd class="m-0 text-right">{{ t.s.skipped }}</dd>
                            <dt class="text-muted-color">Başarısız</dt>
                            <dd class="m-0 text-right" [class.text-danger]="t.s.failed > 0">{{ t.s.failed }}</dd>
                        </dl>
                    </div>
                }
            </div>

            @if (applyIssues().length) {
                <ul class="mt-3 mb-0 pl-4 text-sm">
                    @for (i of applyIssues(); track i.code) {
                        <li>{{ issueLabel(i.code) }} · {{ i.rowCount }} satır</li>
                    }
                </ul>
            }

            @if (hasProblemRows()) {
                <div class="flex flex-wrap items-center gap-2 mt-3">
                    <span class="text-sm text-muted-color">Aktarılamayan satırların nedenleri hata raporunda:</span>
                    <button pButton type="button" size="small" severity="secondary" [disabled]="reportBusy() === 'xlsx'" (click)="downloadReport('xlsx')"><i class="p-button-icon" [class]="reportBusy() === 'xlsx' ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>Hata raporu (Excel)</button>
                    <button pButton type="button" size="small" severity="secondary" [disabled]="reportBusy() === 'csv'" (click)="downloadReport('csv')"><i class="p-button-icon" [class]="reportBusy() === 'csv' ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>CSV</button>
                </div>
                @if (reportError()) {
                    <p-message severity="error" class="w-full mt-2" role="alert">{{ reportError() }}</p-message>
                }
            }
        </ng-template>
    `
})
export class ImportCommitStepComponent {
    private readonly imports = inject(ImportsService);

    readonly batch = input.required<ImportBatchDto>();
    readonly preview = input<ImportPreviewDto | null>(null);
    readonly canCommitClaim = input(false);
    /** Sayfanın yoklama yanıtı (`Committing` iken); yoksa partinin kendi `progress` alanı kullanılır. */
    readonly progress = input<ImportCommitProgressDto | null>(null);
    /** Yoklama: iş uzun süredir işçi bekliyor. */
    readonly stalled = input(false);
    readonly batchChange = output<ImportBatchDto>();
    /** Onaylanan e-posta sayısı eskidiyse önizlemenin yeniden okunması istenir. */
    readonly previewStale = output<void>();

    protected readonly onErrorsOptions: { label: string; value: ImportOnErrors }[] = [
        { label: 'Eksik bilgili satırları atla, kalanını aktar (önerilen)', value: 'SkipErrorRows' },
        { label: 'Eksik bilgili satır varsa hiçbir şey aktarma', value: 'FailIfAny' }
    ];
    protected onErrors: ImportOnErrors = 'SkipErrorRows';
    /** Bakiye farkları kendiliğinden uygulanmaz (ADR-051); kullanıcı tek seçimle açar. */
    protected balanceMode: ImportBalanceDifferenceMode = 'Skip';
    protected confirmed = false;

    /** Eşleşen müşterilerin bakiye farkları; yoksa (ya da eski sunucu) null. */
    /** Yeni müşterilere açılacak devir toplamı (K-26); devir yoksa gösterilmez. */
    protected readonly openingBalances = computed(() => {
        const o = this.preview()?.openingBalances;

        return o && (o.debtCount > 0 || o.creditCount > 0) ? o : null;
    });

    protected readonly balanceDifferences = computed(() => {
        const d = this.preview()?.balanceDifferences;

        return d && d.count > 0 ? d : null;
    });

    protected readonly balanceOptions = computed<{ label: string; value: ImportBalanceDifferenceMode }[]>(() => {
        const d = this.balanceDifferences();
        const totals = d ? [d.totalIncrease > 0 ? `+${formatMoney(d.totalIncrease)} borç` : null, d.totalDecrease > 0 ? `${formatMoney(d.totalDecrease)} alacak` : null].filter(Boolean).join(', ') : '';

        return [
            { label: 'Atla; bakiyeler değişmesin', value: 'Skip' },
            { label: `Farkları devir olarak aç${totals ? ` (${totals})` : ''}`, value: 'Apply' }
        ];
    });

    protected readonly busy = signal(false);
    protected readonly error = signal<string | null>(null);
    protected readonly unavailable = signal(false);
    protected readonly confirmingRelease = signal(false);
    protected readonly releaseBusy = signal(false);
    protected readonly releaseError = signal<string | null>(null);
    protected readonly releaseUnavailable = signal(false);
    protected readonly releaseNote = signal<string | null>(null);
    /** 409 sonrası sunucunun verdiği güncel sayı; kullanıcı bunu görüp yeniden onaylar. */
    private readonly releaseCountOverride = signal<number | null>(null);
    protected readonly blockers = signal<string[]>([]);
    protected readonly reportBusy = signal<ImportFileFormat | null>(null);
    protected readonly overdueBusy = signal<ImportFileFormat | null>(null);
    protected readonly overdueError = signal<string | null>(null);
    protected readonly reportError = signal<string | null>(null);

    protected readonly totals = computed(() => {
        const s = this.batch().summary;

        return IMPORT_TABLES.reduce(
            (acc, t) => ({
                willCreate: acc.willCreate + s[t].willCreate,
                willMatch: acc.willMatch + s[t].willMatch,
                willSkip: acc.willSkip + s[t].willSkip,
                error: acc.error + s[t].error
            }),
            { willCreate: 0, willMatch: 0, willSkip: 0, error: 0 }
        );
    });

    protected readonly resultTables = computed(() => IMPORT_TABLES.filter((t) => this.batch().summary[t].total > 0).map((t) => ({ key: t, label: IMPORT_TABLE_LABELS[t], s: this.batch().summary[t] })));

    /** Uygulama anında doğan satır sorunları (önizleme sayımlarından). */
    protected readonly applyIssues = computed(() => (this.preview()?.issueCounts ?? []).filter((i) => ['Imports.OwnerUnitFailed', 'Imports.MatchedAtCommit', 'Imports.ApplyFailed'].includes(i.code)));

    /** Onaydan önce: aktarma geri alınabilir ama süreyle (sözleşme 9.1; süre sunucudan). */
    protected readonly beforeCommitText = computed(() => rollbackWindowBeforeCommitText(this.batch().rollbackWindowDays));

    /** Aktarma bittiğinde: kalan gün ve son an; süre dolduysa gösterilmez. */
    private readonly windowState = computed(() => rollbackWindowState(this.batch()));
    protected readonly afterCommitText = computed(() => {
        const w = this.windowState();

        return w && w.kind !== 'final' ? rollbackWindowSentence(w, 'Bir sorun görürseniz bu aktarmayı') : null;
    });
    protected readonly afterCommitWarn = computed(() => this.windowState()?.kind === 'lastDay');

    /** Aktarma bittiğinde geri alma sonuç ekranından da başlatılır (süreç denetimi 63); kural sunucuda (`canRollback`). */
    protected readonly canRollbackNow = computed(() => this.canCommitClaim() && canStartRollback(this.batch()));
    protected readonly importsRoute = IMPORTS_ROUTE;
    /** Kayıt oluşan tabloların listeleri (süreç denetimi 63). */
    protected readonly recordLinks = computed(() =>
        IMPORT_TABLES.filter((t) => !!RECORD_LIST_ROUTES[t] && this.batch().summary[t].created > 0).map((t) => ({ label: `${IMPORT_TABLE_LABELS[t]} listesi`, route: RECORD_LIST_ROUTES[t]! }))
    );

    /** Hata raporu: doğrulamada hatalı veya uygulamada başarısız satır varsa anlamlıdır. */
    protected readonly hasProblemRows = computed(() => IMPORT_TABLES.some((t) => this.batch().summary[t].failed > 0 || this.batch().summary[t].error > 0));

    protected statusLabel = importStatusLabel;
    protected issueLabel = importIssueLabel;
    protected date = formatUtcIsoAsLocalDateTimeDisplay;
    protected money = (amount: number): string => formatMoney(amount);

    protected commit(): void {
        const validationId = this.batch().validationId ?? this.preview()?.validationId;

        if (!validationId || !this.confirmed) {
            return;
        }

        this.busy.set(true);
        this.error.set(null);
        this.blockers.set([]);
        this.unavailable.set(false);
        const body = this.balanceDifferences() ? { validationId, onErrors: this.onErrors, balanceDifferences: this.balanceMode } : { validationId, onErrors: this.onErrors };

        this.imports.commit(this.batch().id, body).subscribe({
            next: (batch) => {
                this.busy.set(false);
                this.batchChange.emit(batch);
            },
            error: (e: unknown) => {
                this.busy.set(false);

                if (isEndpointUnavailable(e)) {
                    this.unavailable.set(true);
                } else {
                    this.error.set(importErrorMessage(e, 'Aktarma başlatılamadı.'));
                    const code = importErrorCode(e);

                    if (code === 'Imports.CommitBlocked') {
                        this.blockers.set(importCommitBlockers(e));
                        this.previewStale.emit();
                    } else if (code === 'Imports.ValidationStale') {
                        this.previewStale.emit();
                    }
                }
            }
        });
    }

    protected releaseCount(p: ImportPreviewDto): number {
        return this.releaseCountOverride() ?? reminderEmailTotal(p.reminderImpact);
    }

    protected release(p: ImportPreviewDto): void {
        this.releaseBusy.set(true);
        this.releaseError.set(null);
        this.imports.releaseReminders(this.batch().id, this.releaseCount(p)).subscribe({
            next: (res) => {
                this.releaseBusy.set(false);
                this.confirmingRelease.set(false);
                this.releaseCountOverride.set(null);
                this.releaseNote.set(res.note);
                this.batchChange.emit(res.batch);
            },
            error: (e: unknown) => {
                this.releaseBusy.set(false);

                if (isEndpointUnavailable(e)) {
                    this.releaseUnavailable.set(true);

                    return;
                }

                this.releaseError.set(importErrorMessage(e, 'Hatırlatmalar açılamadı.'));

                if (importErrorCode(e) === 'Imports.ReminderImpactChanged') {
                    // Onay açık kalır; güncel sayı görünür ve kullanıcı yeniden onaylar.
                    const current = reminderImpactCurrentCount(e);

                    if (current !== null) {
                        this.releaseCountOverride.set(current);
                    } else {
                        this.confirmingRelease.set(false);
                    }

                    this.previewStale.emit();
                }
            }
        });
    }

    /** Eski programdan gelen gecikmiş aşılar (ADR-028 eki; sözleşme 7.16). */
    protected downloadOverdue(format: ImportFileFormat): void {
        this.overdueBusy.set(format);
        this.overdueError.set(null);
        this.imports.downloadOverdueVaccinations(this.batch().id, format).subscribe({
            next: (res) => {
                this.overdueBusy.set(null);
                saveDownload(res, `vetinity-eski-programdan-gecikmis-asilar.${format}`);
            },
            error: (e: unknown) => {
                this.overdueBusy.set(null);
                this.overdueError.set(importErrorMessage(e, 'Liste indirilemedi.'));
            }
        });
    }

    protected downloadReport(format: ImportFileFormat): void {
        this.reportBusy.set(format);
        this.reportError.set(null);
        this.imports.downloadErrorReport(this.batch().id, format).subscribe({
            next: (res) => {
                this.reportBusy.set(null);
                saveDownload(res, `vetinity-iceaktar-hatalar.${format}`);
            },
            error: (e: unknown) => {
                this.reportBusy.set(null);
                this.reportError.set(importErrorMessage(e, 'Hata raporu indirilemedi.'));
            }
        });
    }
}
