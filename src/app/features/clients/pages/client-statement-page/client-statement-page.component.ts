import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { formatDueDate } from '@/app/entities/charge/utils/charge-due-date.utils';
import type { ClientStatementDto, ClientStatementLineDto, ClientStatementPeriod } from '@/app/entities/client/models/client-statement-api.model';
import type { ClientDetailVm } from '@/app/entities/client/models/client-vm.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import {
    CLIENT_STATEMENT_DEFAULT_PRESET,
    CLIENT_STATEMENT_KIND_LABELS,
    CLIENT_STATEMENT_PRESET_OPTIONS,
    clientStatementBalanceText,
    clientStatementLegacyNote,
    clientStatementPeriodText,
    clientStatementPresetPeriod,
    type ClientStatementPreset
} from '@/app/features/clients/utils/client-statement.utils';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppListFilterToggleComponent } from '@/app/shared/ui/list-filters/app-list-filter-toggle.component';
import { AppListFiltersComponent } from '@/app/shared/ui/list-filters/app-list-filters.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatDateDisplay, formatUtcIsoAsLocalDateDisplay } from '@/app/shared/utils/date.utils';
import { triggerBlobDownload } from '@/app/shared/utils/file-download.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';

/**
 * Müşteri kartından "Hesap ekstresi" (muhasebe M4, `CLIENT_STATEMENT_API_CONTRACT.md`): seçilen dönemin ücret, tahsilat, kredi ve
 * iade satırları, yürüyen bakiye; açılış bakiyesi dönem öncesidir. Hesap sunucudadır. PDF indirilir ya da müşterinin e-postasına
 * ekli gönderilir (ekrandaki dönem); WhatsApp bugünkü bakiye özetini hazır metinle açar, gönderimi personel yapar.
 */
@Component({
    selector: 'app-client-statement-page',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, ConfirmDialogModule, SelectModule, ToastModule, AppPageHeaderComponent, AppListFiltersComponent, AppListFilterToggleComponent, FilterFieldComponent, DateInputComponent],
    providers: [ConfirmationService, MessageService],
    template: `
        <app-page-header [categoryLink]="['/panel/clients', clientId]" categoryLinkLabel="Müşteri kartına dön" title="Hesap ekstresi" [titleNote]="clientName()">
            <ng-container actions>
                <button pButton type="button" severity="secondary" [outlined]="true" (click)="downloadPdf()" [disabled]="!statement() || busy()" data-testid="statement-pdf">
                    <i class="p-button-icon" [class]="busy() === 'pdf' ? 'pi pi-spin pi-spinner' : 'pi pi-file-pdf'"></i>PDF indir
                </button>
                <button
                    pButton
                    type="button"
                    severity="secondary"
                    [outlined]="true"
                    (click)="confirmEmail()"
                    [disabled]="!statement() || !clientEmail() || busy()"
                    [attr.title]="clientEmail() ? null : 'Müşterinin kayıtlı e-postası yok.'"
                    data-testid="statement-email"
                >
                    <i class="p-button-icon" [class]="busy() === 'email' ? 'pi pi-spin pi-spinner' : 'pi pi-envelope'"></i>E-postayla gönder
                </button>
                <button
                    pButton
                    type="button"
                    severity="secondary"
                    [outlined]="true"
                    (click)="openWhatsApp()"
                    [disabled]="!clientPhone() || busy()"
                    [attr.title]="clientPhone() ? 'Bugünkü bakiye özeti; PDF eklenmez.' : 'Müşterinin kayıtlı telefonu yok.'"
                    data-testid="statement-whatsapp"
                >
                    <i class="p-button-icon" [class]="busy() === 'whatsapp' ? 'pi pi-spin pi-spinner' : 'pi pi-whatsapp'"></i>WhatsApp'ta bakiye
                </button>
            </ng-container>
        </app-page-header>

        <section class="card mb-4" aria-labelledby="statementFilterTitle">
            <h5 id="statementFilterTitle" class="mt-0 mb-3">Dönem</h5>
            <form (ngSubmit)="load()">
                <div class="sm:hidden flex justify-end"><app-list-filter-toggle [filters]="filters" /></div>
                <app-list-filters #filters [showClear]="false">
                    <app-filter-field label="Dönem" labelId="stPresetLabel" [active]="preset() !== defaultPreset" width="select">
                        <p-select ariaLabelledBy="stPresetLabel" inputId="stPreset" name="preset" [options]="presetOptions" optionLabel="label" optionValue="value" [ngModel]="preset()" (ngModelChange)="selectPreset($event)" class="w-full" />
                    </app-filter-field>
                    <app-filter-field label="Başlangıç" labelFor="stFrom" [active]="preset() === 'custom'" width="date">
                        <app-date-input inputId="stFrom" name="from" [ngModel]="from()" (ngModelChange)="setCustom('from', $event)" limit="past" />
                    </app-filter-field>
                    <app-filter-field label="Bitiş" labelFor="stTo" [active]="preset() === 'custom'" width="date">
                        <app-date-input inputId="stTo" name="to" [ngModel]="to()" (ngModelChange)="setCustom('to', $event)" limit="past" />
                    </app-filter-field>
                </app-list-filters>
                <div class="mt-4 flex flex-wrap items-center gap-2">
                    <button pButton type="submit" [disabled]="loading()" data-testid="statement-apply"><i class="p-button-icon pi pi-filter"></i>{{ copy.reportsApplyFilter }}</button>
                    <button pButton type="button" severity="secondary" [text]="true" (click)="selectPreset(defaultPreset)" [disabled]="loading()">{{ copy.buttonClear }}</button>
                </div>
                <p class="m-0 mt-3 text-sm text-muted-color">Başlangıçtan önceki hareketler açılış bakiyesine yazılır. Başlangıç boşsa ilk hareketten başlanır.</p>
            </form>
        </section>

        @if (error(); as err) {
            <section class="card">
                <p class="text-danger text-sm m-0" role="alert" data-testid="statement-error">{{ err }}</p>
            </section>
        } @else if (statement(); as s) {
            <section class="card" [class.opacity-60]="loading()" aria-labelledby="statementTitle" data-testid="statement">
                <h5 id="statementTitle" class="mt-0 mb-4" data-testid="statement-period">{{ periodText(s) }}</h5>

                <dl class="grid grid-cols-2 lg:grid-cols-4 gap-3 m-0 mb-5" data-testid="statement-summary">
                    <div class="rounded-border border border-surface p-3">
                        <dt class="text-sm text-muted-color">Açılış bakiyesi</dt>
                        <dd class="m-0 mt-1 text-lg font-semibold tabular-nums">{{ balanceText(s.openingBalance, s.currency) }}</dd>
                    </div>
                    <div class="rounded-border border border-surface p-3">
                        <dt class="text-sm text-muted-color">Borç (dönem)</dt>
                        <dd class="m-0 mt-1 text-lg font-semibold tabular-nums">{{ money(s.debitTotal, s.currency) }}</dd>
                    </div>
                    <div class="rounded-border border border-surface p-3">
                        <dt class="text-sm text-muted-color">Alacak (dönem)</dt>
                        <dd class="m-0 mt-1 text-lg font-semibold tabular-nums">{{ money(s.creditTotal, s.currency) }}</dd>
                    </div>
                    <div class="rounded-border border border-surface p-3 bg-surface-50 dark:bg-surface-800">
                        <dt class="text-sm text-muted-color">Dönem sonu bakiyesi</dt>
                        <dd class="m-0 mt-1 text-lg font-semibold tabular-nums" data-testid="statement-closing">{{ balanceText(s.closingBalance, s.currency) }}</dd>
                    </div>
                </dl>

                @if (!s.lines.length) {
                    <p class="m-0 mb-4 text-sm text-muted-color" data-testid="statement-empty">Bu dönemde hesap hareketi yok.</p>
                } @else {
                    <div class="hidden md:block overflow-x-auto" data-testid="statement-table">
                        <table class="w-full text-sm border-collapse">
                            <thead>
                                <tr class="text-left text-muted-color">
                                    <th class="font-semibold px-2 py-2 border-b border-surface whitespace-nowrap">Tarih</th>
                                    <th class="font-semibold px-2 py-2 border-b border-surface">İşlem</th>
                                    <th class="font-semibold px-2 py-2 border-b border-surface">Açıklama</th>
                                    <th class="font-semibold px-2 py-2 border-b border-surface text-right">Borç</th>
                                    <th class="font-semibold px-2 py-2 border-b border-surface text-right">Alacak</th>
                                    <th class="font-semibold px-2 py-2 border-b border-surface text-right">Bakiye</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr class="text-muted-color">
                                    <td class="px-2 py-2 border-b border-surface whitespace-nowrap">{{ s.from ? display(s.from) : '' }}</td>
                                    <td class="px-2 py-2 border-b border-surface" colspan="4">Açılış bakiyesi</td>
                                    <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ balanceText(s.openingBalance, s.currency) }}</td>
                                </tr>
                                @for (line of s.lines; track line.referenceId + line.kind) {
                                    <tr>
                                        <td class="px-2 py-2 border-b border-surface whitespace-nowrap">{{ lineDate(line) }}</td>
                                        <td class="px-2 py-2 border-b border-surface whitespace-nowrap">{{ kindLabel(line) }}</td>
                                        <td class="px-2 py-2 border-b border-surface">
                                            {{ line.description }}
                                            @if (line.petName) {
                                                <span class="text-muted-color"> · {{ line.petName }}</span>
                                            }
                                            @if (line.dueDate) {
                                                <span class="text-muted-color" data-testid="statement-due-date"> · Vade {{ dueDateText(line) }}</span>
                                            }
                                        </td>
                                        <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ line.debit ? money(line.debit, s.currency) : '' }}</td>
                                        <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ line.credit ? money(line.credit, s.currency) : '' }}</td>
                                        <td class="px-2 py-2 border-b border-surface text-right tabular-nums whitespace-nowrap">{{ balanceText(line.balance, s.currency) }}</td>
                                    </tr>
                                }
                            </tbody>
                            <tfoot>
                                <tr class="font-semibold">
                                    <td class="px-2 py-2" colspan="3">Dönem toplamı</td>
                                    <td class="px-2 py-2 text-right tabular-nums whitespace-nowrap">{{ money(s.debitTotal, s.currency) }}</td>
                                    <td class="px-2 py-2 text-right tabular-nums whitespace-nowrap">{{ money(s.creditTotal, s.currency) }}</td>
                                    <td class="px-2 py-2 text-right tabular-nums whitespace-nowrap">{{ balanceText(s.closingBalance, s.currency) }}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    <ul class="md:hidden list-none m-0 p-0" data-testid="statement-list">
                        @for (line of s.lines; track line.referenceId + line.kind) {
                            <li class="py-3 border-b border-surface">
                                <div class="flex items-baseline justify-between gap-3">
                                    <span class="font-medium">{{ kindLabel(line) }}</span>
                                    <span class="tabular-nums font-medium whitespace-nowrap">{{ line.debit ? money(line.debit, s.currency) : '−' + money(line.credit, s.currency) }}</span>
                                </div>
                                <div class="text-sm">
                                    {{ line.description }}
                                    @if (line.petName) {
                                        <span class="text-muted-color"> · {{ line.petName }}</span>
                                    }
                                    @if (line.dueDate) {
                                        <span class="text-muted-color"> · Vade {{ dueDateText(line) }}</span>
                                    }
                                </div>
                                <div class="flex justify-between gap-3 text-sm text-muted-color">
                                    <span>{{ lineDate(line) }}</span>
                                    <span class="tabular-nums whitespace-nowrap">Bakiye {{ balanceText(line.balance, s.currency) }}</span>
                                </div>
                            </li>
                        }
                    </ul>
                }

                <p class="m-0 mt-4 text-sm text-muted-color">Bakiye artı ise borç, eksi ise alacaktır. Krediden ücrete mahsup satır üretmez; iptal edilen kayıtlar ekstreye girmez.</p>
                @if (legacyNote(); as note) {
                    <p class="m-0 mt-3 p-3 text-sm rounded-border bg-surface-50 dark:bg-surface-800" role="note" data-testid="statement-legacy-note"><i class="pi pi-info-circle mr-1" aria-hidden="true"></i>{{ note }}</p>
                }
            </section>
        } @else if (loading()) {
            <section class="card"><p class="text-muted-color m-0" role="status">Yükleniyor…</p></section>
        }

        <p-toast position="top-right" />
        <p-confirmdialog key="client-statement" [style]="{ width: 'min(32.1429rem, 95vw)' }" />
    `
})
export class ClientStatementPageComponent implements OnInit {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly clients = inject(ClientsService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly messages = inject(MessageService);

    readonly copy = PANEL_COPY;
    readonly presetOptions = CLIENT_STATEMENT_PRESET_OPTIONS;
    readonly defaultPreset = CLIENT_STATEMENT_DEFAULT_PRESET;
    readonly clientId = this.route.snapshot.paramMap.get('id') ?? '';

    readonly preset = signal<ClientStatementPreset>(CLIENT_STATEMENT_DEFAULT_PRESET);
    readonly from = signal<string | null>(clientStatementPresetPeriod(CLIENT_STATEMENT_DEFAULT_PRESET)!.from);
    readonly to = signal<string | null>(clientStatementPresetPeriod(CLIENT_STATEMENT_DEFAULT_PRESET)!.to);
    readonly statement = signal<ClientStatementDto | null>(null);
    readonly client = signal<ClientDetailVm | null>(null);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly busy = signal<'pdf' | 'email' | 'whatsapp' | null>(null);

    readonly clientName = computed(() => this.statement()?.clientName ?? this.client()?.fullName ?? '');
    readonly clientEmail = computed(() => this.client()?.email?.trim() || null);
    readonly clientPhone = computed(() => this.client()?.phone?.trim() || null);
    readonly legacyNote = computed(() => {
        const s = this.statement();

        return s ? clientStatementLegacyNote(s.legacyEntries, s.currency) : null;
    });

    protected readonly money = formatMoney;
    protected readonly balanceText = clientStatementBalanceText;
    protected readonly display = formatDateDisplay;
    private seq = 0;

    ngOnInit(): void {
        // Kart bilgisi yalnız e-posta ve telefon düğmeleri için; okunamazsa ekstre yine gösterilir.
        this.clients.getClientById(this.clientId).subscribe({ next: (c) => this.client.set(c), error: () => this.client.set(null) });
        this.load();
    }

    selectPreset(preset: ClientStatementPreset): void {
        this.preset.set(preset);
        const period = clientStatementPresetPeriod(preset);

        if (period) {
            this.from.set(period.from);
            this.to.set(period.to);
            this.load();
        }
    }

    setCustom(which: 'from' | 'to', value: string | null): void {
        this.preset.set('custom');
        this[which].set(value || null);
    }

    load(): void {
        const seq = ++this.seq;

        this.loading.set(true);
        this.error.set(null);
        this.clients.getStatement(this.clientId, { from: this.from(), to: this.to() }).subscribe({
            next: (s) => {
                if (seq === this.seq) {
                    this.loading.set(false);
                    this.statement.set(s);
                }
            },
            error: (err: unknown) => {
                if (seq === this.seq) {
                    this.loading.set(false);
                    this.statement.set(null);
                    this.error.set(panelHttpFailureMessage(err, 'Hesap ekstresi yüklenemedi.'));
                }
            }
        });
    }

    periodText(s: ClientStatementDto): string {
        return clientStatementPeriodText(s.from, s.to);
    }

    kindLabel(line: ClientStatementLineDto): string {
        return CLIENT_STATEMENT_KIND_LABELS[line.kind] ?? line.kind;
    }

    lineDate(line: ClientStatementLineDto): string {
        return formatUtcIsoAsLocalDateDisplay(line.occurredAtUtc);
    }

    dueDateText(line: ClientStatementLineDto): string {
        return formatDueDate(line.dueDate);
    }

    /** Ekrandaki ekstrenin dönemi; filtre değişip uygulanmadıysa görünen ekstre indirilir. */
    downloadPdf(): void {
        const period = this.shownPeriod();

        if (!period || this.busy()) {
            return;
        }

        this.busy.set('pdf');
        this.clients.exportStatementPdf(this.clientId, period).subscribe({
            next: ({ blob, fileName }) => {
                this.busy.set(null);
                triggerBlobDownload(blob, fileName);
            },
            error: (err: unknown) => this.fail(err, 'PDF indirilemedi', 'Ekstre PDF olarak indirilemedi.')
        });
    }

    confirmEmail(): void {
        const s = this.statement();
        const email = this.clientEmail();

        if (!s || !email || this.busy()) {
            return;
        }

        this.confirmation.confirm({
            key: 'client-statement',
            header: 'Ekstreyi e-postayla gönder',
            message: `${clientStatementPeriodText(s.from, s.to)} dönemi ekstresi PDF olarak ${email} adresine gönderilecek. Dönem sonu bakiyesi: ${clientStatementBalanceText(s.closingBalance, s.currency)}.`,
            icon: 'pi pi-envelope',
            acceptLabel: 'Gönder',
            rejectLabel: 'Vazgeç',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () => this.sendEmail({ from: s.from, to: s.to })
        });
    }

    /** Bugünkü bakiye özeti (§6); sistem göndermez, personel kendi WhatsApp'ından gönderir. */
    openWhatsApp(): void {
        if (this.busy()) {
            return;
        }

        this.busy.set('whatsapp');
        this.clients.getWhatsAppLink(this.clientId, 'BalanceSummary').subscribe({
            next: (link) => {
                this.busy.set(null);
                window.open(link.url, '_blank', 'noopener');
            },
            error: (err: unknown) => this.fail(err, 'WhatsApp açılamadı', 'WhatsApp bağlantısı oluşturulamadı.')
        });
    }

    private sendEmail(period: ClientStatementPeriod): void {
        this.busy.set('email');
        this.clients.sendStatementEmail(this.clientId, period).subscribe({
            next: (result) => {
                this.busy.set(null);
                addTracedToast(this.messages, 'ClientStatementPage', this.router.url, {
                    severity: 'success',
                    summary: 'Ekstre gönderildi',
                    detail: `PDF ekli e-posta ${result.maskedEmail} adresine gönderim sırasına alındı.`,
                    life: 5000
                });
            },
            error: (err: unknown) => this.fail(err, 'E-posta gönderilemedi', 'Ekstre e-postayla gönderilemedi.')
        });
    }

    private shownPeriod(): ClientStatementPeriod | null {
        const s = this.statement();

        return s ? { from: s.from, to: s.to } : null;
    }

    private fail(err: unknown, summary: string, fallback: string): void {
        this.busy.set(null);
        addTracedToast(this.messages, 'ClientStatementPage', this.router.url, {
            severity: 'error',
            summary,
            detail: panelHttpFailureMessage(err, fallback),
            life: 7000
        });
    }
}
