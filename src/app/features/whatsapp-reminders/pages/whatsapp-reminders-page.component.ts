import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { AuthService } from '@/app/core/auth/auth.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { appointmentTypeLabel } from '@/app/entities/appointment/utils/appointment-type.utils';
import { remindViaWhatsApp } from '@/app/entities/whatsapp-reminder/components/whatsapp-remind-action.component';
import type {
    WhatsAppOverdueScope,
    WhatsAppReminderItemDto,
    WhatsAppReminderListDto,
    WhatsAppReminderSentDto
} from '@/app/entities/whatsapp-reminder/models/whatsapp-reminder.model';
import { WhatsAppReminderService } from '@/app/entities/whatsapp-reminder/services/whatsapp-reminder.service';
import { whatsAppReminderAutoSentText, whatsAppReminderBlockLabel, whatsAppReminderSentText } from '@/app/entities/whatsapp-reminder/utils/whatsapp-reminder.utils';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { FilterFieldComponent } from '@/app/shared/ui/filter-field/filter-field.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { formatUtcIsoAsLocalDateDisplay, formatUtcIsoAsLocalTimeDisplay, formatWeekdayDayMonthDisplay } from '@/app/shared/utils/date.utils';

type OverdueFilter = WhatsAppOverdueScope | 'None';

const DAY_OPTIONS: { label: string; value: number }[] = [
    { label: 'Önümüzdeki 7 gün', value: 7 },
    { label: 'Önümüzdeki 14 gün', value: 14 },
    { label: 'Önümüzdeki 30 gün', value: 30 }
];

/** Gecikmiş aşı: varsayılan son 1 ay (uyarı penceresi); "Tümü" eski gecikmişleri de getirir (ADR-028 eki: veri gizlenmez). */
const OVERDUE_OPTIONS: { label: string; value: OverdueFilter }[] = [
    { label: 'Son 1 ay', value: 'Recent' },
    { label: 'Tümü', value: 'All' },
    { label: 'Gösterme', value: 'None' }
];

/**
 * Randevular > Hatırlatmalar (Veteriner `docs/WHATSAPP_REMINDERS_API_CONTRACT.md`): seçilen gündeki randevular (varsayılan yarın) ve
 * yaklaşan aşılar. "WhatsApp'tan gönder" hazır metni personelin WhatsApp'ında açar; gönderen ve saat satırda kalır ki aynı kişiye
 * iki kez gönderilmesin. Telefonu olmayan ya da hatırlatma istemeyen müşteride düğme pasiftir, neden yazılır.
 */
@Component({
    selector: 'app-whatsapp-reminders-page',
    providers: [MessageService],
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        NgTemplateOutlet,
        FormsModule,
        RouterLink,
        ButtonModule,
        SelectModule,
        ToastModule,
        DateInputComponent,
        FilterFieldComponent,
        AppPageHeaderComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AppEmptyStateComponent,
        AppStatusTagComponent
    ],
    template: `
        <p-toast position="top-right" />
        <app-page-header
            title="Hatırlatmalar"
            description="Randevuları ve yaklaşan aşıları WhatsApp'tan hatırlatın. Mesaj kendi WhatsApp'ınızda hazır açılır, siz gönderirsiniz; kimin ne zaman gönderdiği satırda kalır."
        />

        @if (!clinicId) {
            <div class="card"><app-empty-state message="Önce bir klinik seçin." /></div>
        } @else {
            <div class="card">
                <div class="flex flex-col md:flex-row md:items-end gap-3 mb-4">
                    <app-filter-field label="Randevu günü" labelFor="waAppointmentDate" width="date">
                        <app-date-input inputId="waAppointmentDate" type="date" min="1900-01-01" [ngModel]="appointmentDate()" (ngModelChange)="onAppointmentDateChange($event)" />
                    </app-filter-field>
                    <app-filter-field label="Aşılar" labelFor="waVaccinationDays" width="select">
                        <p-select inputId="waVaccinationDays" [options]="dayOptions" optionLabel="label" optionValue="value" [ngModel]="vaccinationDays()" (ngModelChange)="onDaysChange($event)" class="w-full" data-testid="wa-days-filter" />
                    </app-filter-field>
                    <app-filter-field label="Gecikmiş aşılar" labelFor="waOverdue" width="select">
                        <p-select inputId="waOverdue" [options]="overdueOptions" optionLabel="label" optionValue="value" [ngModel]="overdue()" (ngModelChange)="onOverdueChange($event)" class="w-full" data-testid="wa-overdue-filter" />
                    </app-filter-field>
                </div>

                @if (loading() && !data()) {
                    <app-loading-state message="Hatırlatmalar yükleniyor…" />
                } @else if (error(); as e) {
                    <app-error-state [detail]="e" (retry)="load()" />
                } @else if (data(); as d) {
                    @if (d.truncated) {
                        <p class="m-0 mb-3 text-sm text-muted-color" data-testid="wa-truncated"><i class="pi pi-info-circle mr-1" aria-hidden="true"></i>Liste uzun; ilk 500 satır gösteriliyor. Aralığı daraltın.</p>
                    }

                    @if (d.appointments; as rows) {
                        <section class="mb-6" aria-labelledby="wa-appointments-title" data-testid="wa-appointments">
                            <h2 id="wa-appointments-title" class="text-lg font-semibold m-0 mb-1">Randevular · {{ dayTitle(d.appointmentDate) }}</h2>
                            <p class="m-0 mb-2 text-sm text-muted-color">{{ summary(rows, 'randevu') }}</p>
                            @if (rows.length === 0) {
                                <app-empty-state message="Bu gün için planlı randevu yok." iconClass="pi pi-calendar" />
                            } @else {
                                <ul class="list-none m-0 p-0">
                                    @for (row of rows; track row.targetId) {
                                        <ng-container *ngTemplateOutlet="rowTpl; context: { $implicit: row }" />
                                    }
                                </ul>
                            }
                        </section>
                    }

                    @if (d.vaccinations; as rows) {
                        <section aria-labelledby="wa-vaccinations-title" data-testid="wa-vaccinations">
                            <h2 id="wa-vaccinations-title" class="text-lg font-semibold m-0 mb-1">Aşılar · {{ dayTitle(d.vaccinationsFrom) }} – {{ dayTitle(d.vaccinationsTo) }}</h2>
                            <p class="m-0 mb-2 text-sm text-muted-color">{{ summary(rows, 'aşı') }}</p>
                            @if (rows.length === 0) {
                                <app-empty-state message="Bu aralıkta hatırlatılacak aşı yok." iconClass="pi pi-shield" />
                            } @else {
                                <ul class="list-none m-0 p-0">
                                    @for (row of rows; track row.targetId) {
                                        <ng-container *ngTemplateOutlet="rowTpl; context: { $implicit: row }" />
                                    }
                                </ul>
                            }
                        </section>
                    }

                    @if (d.appointments === null && d.vaccinations === null) {
                        <app-empty-state message="Randevu ve aşı kayıtlarını görme yetkiniz yok." iconClass="pi pi-lock" />
                    }
                }
            </div>
        }

        <ng-template #rowTpl let-row>
            <li class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 border-b border-surface-200 dark:border-surface-700 last:border-b-0" data-testid="wa-row">
                <div class="w-28 shrink-0">
                    <div class="font-semibold">{{ when(row) }}</div>
                    @if (row.isOverdue) {
                        <app-status-tag label="Gecikmiş" severity="warn" />
                    }
                </div>
                <div class="min-w-0 grow basis-48">
                    <div class="break-words">
                        <a [routerLink]="['/panel/pets', row.petId]" class="text-primary font-semibold no-underline">{{ row.petName }}</a>
                        <span class="text-muted-color"> · </span>
                        <a [routerLink]="['/panel/clients', row.clientId]" class="text-color no-underline">{{ row.clientName }}</a>
                    </div>
                    <div class="text-sm text-muted-color break-words">{{ subject(row) }}</div>
                </div>
                <div class="flex flex-col items-stretch sm:items-end gap-1 w-full sm:w-auto sm:ml-auto">
                    <!-- ADR-057: otomatik gönderilen satır elle ikinci kez gönderilmez; başarısızsa elle gönderilebilir. -->
                    @if (autoText(row.autoSent); as auto) {
                        <span
                            class="text-sm"
                            [class.text-green-700]="row.autoSent?.status !== 'Failed'"
                            [class.dark:text-green-400]="row.autoSent?.status !== 'Failed'"
                            [class.text-orange-600]="row.autoSent?.status === 'Failed'"
                            data-testid="wa-auto-sent"
                            ><i class="pi pi-whatsapp mr-1" aria-hidden="true"></i>{{ auto }}</span
                        >
                    }
                    @if (row.blocked === 'AutoSent') {
                        <!-- Neden yukarıdaki otomatik gönderim satırında yazılı. -->
                    } @else if (blockReason(row); as reason) {
                        <span class="text-sm text-muted-color" data-testid="wa-blocked"><i class="pi pi-info-circle mr-1" aria-hidden="true"></i>{{ reason }}</span>
                    } @else if (sentText(row.lastSent); as sent) {
                        <span class="text-sm text-green-700 dark:text-green-400" data-testid="wa-sent"><i class="pi pi-check-circle mr-1" aria-hidden="true"></i>{{ sent }}</span>
                    }
                    <button
                        pButton
                        type="button"
                        size="small"
                        [outlined]="!!row.lastSent"
                        [severity]="row.lastSent ? 'secondary' : 'success'"
                        [disabled]="!!row.blocked || sendingId() !== null || ro.mutationBlocked()"
                        [attr.title]="blockReason(row)"
                        (click)="send(row)"
                        data-testid="wa-send"
                    >
                        <i [class]="sendingId() === row.targetId ? 'pi pi-spin pi-spinner' : 'pi pi-whatsapp'"></i>{{ row.lastSent ? 'Yeniden gönder' : "WhatsApp'tan gönder" }}
                    </button>
                </div>
            </li>
        </ng-template>
    `
})
export class WhatsAppRemindersPageComponent implements OnInit {
    private readonly api = inject(WhatsAppReminderService);
    private readonly auth = inject(AuthService);
    private readonly messages = inject(MessageService);
    /** Salt okunur kiracıda gönderim (kayıt yazar) kapalıdır; liste okunur. */
    protected readonly ro = inject(TenantReadOnlyContextService);

    protected readonly clinicId = this.auth.getClinicId() ?? '';
    protected readonly dayOptions = DAY_OPTIONS;
    protected readonly overdueOptions = OVERDUE_OPTIONS;
    protected readonly blockReason = (row: WhatsAppReminderItemDto) => whatsAppReminderBlockLabel(row.blocked);
    protected readonly sentText = whatsAppReminderSentText;
    protected readonly autoText = whatsAppReminderAutoSentText;
    protected readonly dayTitle = formatWeekdayDayMonthDisplay;

    readonly data = signal<WhatsAppReminderListDto | null>(null);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly sendingId = signal<string | null>(null);
    /** `yyyy-MM-dd`; ilk yüklemede sunucunun varsayılanı (yarın) gelir. */
    readonly appointmentDate = signal<string | null>(null);
    readonly vaccinationDays = signal(7);
    readonly overdue = signal<OverdueFilter>('Recent');

    ngOnInit(): void {
        if (this.clinicId) {
            this.load();
        }
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        const overdue = this.overdue();

        this.api
            .list({
                clinicId: this.clinicId,
                appointmentDate: this.appointmentDate(),
                vaccinationDays: this.vaccinationDays(),
                overdueScope: overdue === 'None' ? null : overdue
            })
            .subscribe({
                next: (d) => {
                    this.data.set(d);
                    this.appointmentDate.set(d.appointmentDate);
                    this.loading.set(false);
                },
                error: (err: unknown) => {
                    this.error.set(panelHttpFailureMessage(err, 'Hatırlatma listesi yüklenemedi.'));
                    this.loading.set(false);
                }
            });
    }

    onAppointmentDateChange(value: string | null): void {
        if (value && value !== this.appointmentDate()) {
            this.appointmentDate.set(value);
            this.load();
        }
    }

    onDaysChange(value: number): void {
        this.vaccinationDays.set(value);
        this.load();
    }

    onOverdueChange(value: OverdueFilter): void {
        this.overdue.set(value);
        this.load();
    }

    when(row: WhatsAppReminderItemDto): string {
        return row.targetType === 'Appointment' ? formatUtcIsoAsLocalTimeDisplay(row.atUtc) : formatUtcIsoAsLocalDateDisplay(row.atUtc);
    }

    subject(row: WhatsAppReminderItemDto): string {
        return row.targetType === 'Vaccination' ? `${row.title ?? 'Aşı'} aşısı` : appointmentTypeLabel(row.appointmentType);
    }

    /** "5 randevu · 2 otomatik · 2 gönderildi · 1 gönderilemez"; sıfır olan kısım yazılmaz. */
    summary(rows: readonly WhatsAppReminderItemDto[], noun: string): string {
        const auto = rows.filter((r) => r.blocked === 'AutoSent').length;
        const sent = rows.filter((r) => r.lastSent && r.blocked !== 'AutoSent').length;
        const blocked = rows.filter((r) => r.blocked && r.blocked !== 'AutoSent').length;

        return [`${rows.length} ${noun}`, auto ? `${auto} otomatik` : '', sent ? `${sent} gönderildi` : '', blocked ? `${blocked} gönderilemez` : '']
            .filter(Boolean)
            .join(' · ');
    }

    send(row: WhatsAppReminderItemDto): void {
        if (row.blocked || this.sendingId() !== null) {
            return;
        }

        this.sendingId.set(row.targetId);
        remindViaWhatsApp(this.api, this.messages, { clientId: row.clientId, targetType: row.targetType, targetId: row.targetId }, row.petName).subscribe((sent) => {
            this.sendingId.set(null);

            if (sent) {
                this.markSent(row, sent);
            } else {
                // Ret: kayıt değişmiş olabilir (iptal, telefon, tercih); satırlar sunucudan yeniden okunur.
                this.load();
            }
        });
    }

    private markSent(row: WhatsAppReminderItemDto, sent: WhatsAppReminderSentDto): void {
        const d = this.data();

        if (!d) {
            return;
        }

        const patch = (rows: WhatsAppReminderItemDto[] | null) => rows?.map((r) => (r.targetId === row.targetId ? { ...r, lastSent: sent } : r)) ?? null;
        this.data.set({ ...d, appointments: patch(d.appointments), vaccinations: patch(d.vaccinations) });
    }
}
