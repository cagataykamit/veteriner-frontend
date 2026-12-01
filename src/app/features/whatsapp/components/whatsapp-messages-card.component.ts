import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import type { WhatsAppMessageDto, WhatsAppMessageStatus } from '@/app/entities/whatsapp/models/whatsapp.model';
import { WhatsAppService } from '@/app/entities/whatsapp/services/whatsapp.service';
import {
    WHATSAPP_MESSAGE_STATUSES,
    whatsAppMessageKindLabel,
    whatsAppMessageStatusLabel,
    whatsAppMessageStatusSeverity
} from '@/app/entities/whatsapp/utils/whatsapp-labels';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';

const PAGE_SIZE = 20;

/**
 * WhatsApp gönderim geçmişi (ADR-057 §4.2): tür, alıcı, hayvan ve tarih, durum (Meta'nın teslim bildirimleriyle güncellenir) ve
 * başarısızlıkta Türkçe neden. Durum filtresi sunucuda uygulanır.
 */
@Component({
    selector: 'app-whatsapp-messages-card',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, RouterLink, ButtonModule, SelectModule, AppStatusTagComponent, AppLoadingStateComponent, AppErrorStateComponent, TrDateTimePipe],
    template: `
        <div class="card mb-4" data-testid="whatsapp-messages">
            <div class="flex flex-wrap items-end justify-between gap-3 mb-3">
                <div>
                    <h5 class="m-0">Gönderim geçmişi</h5>
                    <small class="text-muted-color">{{ total() }} ileti</small>
                </div>
                <div class="flex items-end gap-2">
                    <div class="min-w-[12rem]">
                        <label for="waStatusFilter" class="block text-sm font-medium text-muted-color mb-1">Durum</label>
                        <p-select inputId="waStatusFilter" class="w-full" [options]="statusOptions" optionLabel="label" optionValue="value" [ngModel]="status()" (ngModelChange)="onStatus($event)" />
                    </div>
                    <button pButton type="button" severity="secondary" [text]="true" [disabled]="loading()" (click)="load()" aria-label="Yenile"><i class="p-button-icon pi pi-refresh"></i></button>
                </div>
            </div>

            @if (loading() && items().length === 0) {
                <app-loading-state message="Gönderim geçmişi yükleniyor…" />
            } @else if (error(); as err) {
                <app-error-state [detail]="err" (retry)="load()" />
            } @else if (items().length === 0) {
                <p class="text-sm text-muted-color m-0">{{ status() ? 'Bu durumda ileti yok.' : 'Henüz WhatsApp iletisi gönderilmedi.' }}</p>
            } @else {
                <div class="overflow-x-auto">
                    <table class="w-full text-sm" data-testid="whatsapp-messages-table">
                        <thead>
                            <tr class="text-left text-muted-color">
                                <th class="py-2 pr-3 font-medium">Oluşturma</th>
                                <th class="py-2 pr-3 font-medium">İleti</th>
                                <th class="py-2 pr-3 font-medium">Alıcı</th>
                                <th class="py-2 pr-3 font-medium">Durum</th>
                                <th class="py-2 font-medium">Ayrıntı</th>
                            </tr>
                        </thead>
                        <tbody>
                            @for (m of items(); track m.id) {
                                <tr class="border-t border-surface align-top">
                                    <td class="py-2 pr-3 whitespace-nowrap">{{ m.createdAtUtc | trDateTime }}</td>
                                    <td class="py-2 pr-3">
                                        {{ kindLabel(m) }}
                                        @if (m.petName) {
                                            <span class="block text-muted-color">{{ m.petName }} · {{ m.scheduleText }}</span>
                                        }
                                    </td>
                                    <td class="py-2 pr-3 whitespace-nowrap">
                                        @if (m.clientId) {
                                            <a [routerLink]="['/panel/clients', m.clientId]">{{ phone(m.recipientPhone) }}</a>
                                        } @else {
                                            {{ phone(m.recipientPhone) }}
                                        }
                                    </td>
                                    <td class="py-2 pr-3"><app-status-tag [label]="statusLabel(m.status)" [severity]="statusSeverity(m.status)" /></td>
                                    <td class="py-2 text-muted-color">
                                        @if (m.errorMessage) {
                                            <span [class.text-danger]="m.status === 'Failed'">{{ m.errorMessage }}</span>
                                        } @else if (m.readAtUtc) {
                                            Okundu {{ m.readAtUtc | trDateTime }}
                                        } @else if (m.deliveredAtUtc) {
                                            Teslim {{ m.deliveredAtUtc | trDateTime }}
                                        } @else if (m.acceptedAtUtc) {
                                            Gönderim {{ m.acceptedAtUtc | trDateTime }}
                                        }
                                        @if (m.status === 'Pending' && m.nextAttemptAtUtc) {
                                            <span class="block">Sonraki deneme {{ m.nextAttemptAtUtc | trDateTime }}</span>
                                        }
                                    </td>
                                </tr>
                            }
                        </tbody>
                    </table>
                </div>
                @if (pageCount() > 1) {
                    <div class="flex items-center justify-end gap-2 mt-3 text-sm">
                        <button pButton type="button" severity="secondary" [text]="true" size="small" [disabled]="page() <= 1 || loading()" (click)="go(page() - 1)">Önceki</button>
                        <span>{{ page() }} / {{ pageCount() }}</span>
                        <button pButton type="button" severity="secondary" [text]="true" size="small" [disabled]="page() >= pageCount() || loading()" (click)="go(page() + 1)">Sonraki</button>
                    </div>
                }
            }
        </div>
    `
})
export class WhatsAppMessagesCardComponent implements OnInit {
    readonly clinicId = input.required<string>();

    private readonly service = inject(WhatsAppService);
    private readonly destroyRef = inject(DestroyRef);

    protected readonly statusOptions: { value: WhatsAppMessageStatus | null; label: string }[] = [
        { value: null, label: 'Tümü' },
        ...WHATSAPP_MESSAGE_STATUSES.map((s) => ({ value: s, label: whatsAppMessageStatusLabel(s) }))
    ];

    readonly items = signal<WhatsAppMessageDto[]>([]);
    readonly total = signal(0);
    readonly page = signal(1);
    readonly status = signal<WhatsAppMessageStatus | null>(null);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / PAGE_SIZE)));

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.error.set(null);
        this.service
            .getMessages(this.clinicId(), this.page(), PAGE_SIZE, this.status())
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (p) => {
                    this.items.set(p.items);
                    this.total.set(p.totalCount);
                    this.loading.set(false);
                },
                error: (e: unknown) => {
                    this.loading.set(false);
                    this.error.set(panelHttpFailureMessage(e, 'Gönderim geçmişi yüklenemedi.'));
                }
            });
    }

    onStatus(status: WhatsAppMessageStatus | null): void {
        this.status.set(status);
        this.page.set(1);
        this.load();
    }

    go(page: number): void {
        this.page.set(page);
        this.load();
    }

    kindLabel(m: WhatsAppMessageDto): string {
        return whatsAppMessageKindLabel(m.kind);
    }

    statusLabel(s: WhatsAppMessageStatus): string {
        return whatsAppMessageStatusLabel(s);
    }

    statusSeverity(s: WhatsAppMessageStatus) {
        return whatsAppMessageStatusSeverity(s);
    }

    /** 905321112233 → +90 532 111 22 33; anonimleştirilmiş satırda boş. */
    phone(value: string): string {
        if (!value) {
            return '—';
        }

        return /^90\d{10}$/.test(value) ? `+90 ${value.slice(2, 5)} ${value.slice(5, 8)} ${value.slice(8, 10)} ${value.slice(10)}` : `+${value}`;
    }
}
