import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConversationFileCardComponent } from '@/app/entities/messaging/components/conversation-file-card.component';
import type { ConversationEntry } from '@/app/entities/messaging/models/messaging.model';
import { conversationEventView, groupEntriesByDay, isMessage } from '@/app/entities/messaging/utils/messaging.utils';
import { TrDateTimePipe, TrTimePipe } from '@/app/shared/pipes/tr-date.pipe';

/**
 * Yazışma: bilgisayarda görüşme defterinin dili (gün başlığı, saat sütunu, sol çizgi; klinik satırı ana renkli), telefonda baloncuklar
 * (klinik sağda). Aynı kayıtlar ve aynı işaretleme; görünüm yalnız stil ile değişir.
 */
@Component({
    selector: 'app-conversation-thread',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, ConversationFileCardComponent, TrDateTimePipe, TrTimePipe],
    template: `
        @if (hasEarlier()) {
            <div class="text-center pt-3">
                <button type="button" class="border-0 bg-transparent p-2 text-sm font-semibold text-primary cursor-pointer hover:underline" [disabled]="loadingEarlier()" (click)="loadEarlier.emit()" data-testid="thread-earlier">
                    {{ loadingEarlier() ? 'Yükleniyor…' : 'Önceki mesajlar' }}
                </button>
            </div>
        }
        @for (day of days(); track day.key) {
            <div class="day">{{ day.label }}</div>
            <ol class="list-none m-0 p-0" [attr.aria-label]="day.label">
                @for (entry of day.entries; track entry.id) {
                    @if (isMessage(entry)) {
                        <li class="message" [class.message--clinic]="entry.kind === 'ClinicMessage'" data-testid="thread-message">
                            <span class="message-time tabular-nums">{{ entry.createdAtUtc | trTime }}</span>
                            <div class="message-body">
                                <div class="message-head">
                                    @if (entry.kind === 'ClinicMessage') {
                                        <b class="text-primary">{{ entry.authorName || 'Klinik' }}</b
                                        >&ngsp;<span class="text-muted-color">{{ entry.authorTitle }}</span>
                                    } @else {
                                        <b>{{ clientName() }}</b
                                        >&ngsp;<span class="text-muted-color">hasta sahibi</span>
                                    }
                                    <span class="message-inline-time text-muted-color tabular-nums" aria-hidden="true">{{ entry.createdAtUtc | trTime }}</span>
                                </div>
                                @if (entry.text) {
                                    <p class="m-0 whitespace-pre-line wrap-anywhere">{{ entry.text }}</p>
                                }
                                @for (file of entry.files; track file.id) {
                                    <app-conversation-file-card [conversationId]="conversationId()" [file]="file" [canSave]="canSaveFiles()" />
                                }
                                @if (entry.sequence === readSequence()) {
                                    <div class="mt-1 text-xs text-muted-color" data-testid="thread-read"><i class="pi pi-check !text-xs mr-1" aria-hidden="true"></i>Hasta sahibi okudu</div>
                                }
                            </div>
                        </li>
                    } @else if (entry.kind === 'AppointmentCreated') {
                        <li class="event" data-testid="thread-event">
                            <i class="pi pi-calendar-plus" aria-hidden="true"></i>
                            <span
                                >{{ entry.authorName || 'Klinik' }} randevu oluşturdu:
                                <a [routerLink]="['/panel/appointments', entry.relatedId]" class="font-semibold text-primary no-underline hover:underline">{{ entry.eventAtUtc | trDateTime }}</a></span
                            >
                        </li>
                    } @else {
                        @let event = eventView(entry);
                        <li class="event" data-testid="thread-event">
                            <i [class]="event.icon" aria-hidden="true"></i><span>{{ event.text }}</span>
                        </li>
                    }
                }
            </ol>
        }
    `,
    styles: `
        :host {
            display: block;
            padding: 0 1.4286rem 0.8572rem;
            line-height: 1.5;
        }

        .day {
            padding: 1rem 0 0.4286rem;
            border-bottom: 1px solid var(--p-content-border-color);
            color: var(--p-text-muted-color);
            font-size: 0.8215rem;
            font-weight: 700;
            letter-spacing: 0.05em;
            text-transform: uppercase;
        }

        .message {
            display: grid;
            grid-template-columns: 3.1429rem minmax(0, 1fr);
            gap: 0 0.8572rem;
            padding: 0.7143rem 0;
            border-bottom: 1px solid var(--p-content-border-color);
        }

        .message-time {
            font-weight: 600;
        }

        .message-body {
            min-width: 0;
            padding-left: 0.8572rem;
            border-left: 3px solid var(--p-content-border-color);
        }

        .message--clinic .message-body {
            border-left-color: var(--p-primary-color);
        }

        .message-head {
            margin-bottom: 0.1429rem;
            font-size: 0.8929rem;
        }

        .message-inline-time {
            display: none;
        }

        .event {
            display: flex;
            gap: 0.7143rem;
            padding: 0.5rem 0 0.5rem 5.0715rem;
            border-bottom: 1px solid var(--p-content-border-color);
            color: var(--p-text-muted-color);
            font-size: 0.8929rem;
        }

        .event i {
            margin-top: 0.2857rem;
            font-size: 0.8572rem;
        }

        @media (max-width: 639px) {
            :host {
                padding: 0 0.75rem 0.75rem;
            }

            .day {
                border: 0;
                text-align: center;
            }

            .message {
                display: block;
                width: fit-content;
                max-width: 84%;
                margin-bottom: 0.625rem;
                padding: 0;
                border: 0;
            }

            .message--clinic {
                margin-left: auto;
            }

            .message-time {
                display: none;
            }

            .message-inline-time {
                display: inline;
                margin-left: 0.5em;
            }

            .message-body {
                padding: 0.5rem 0.75rem 0.625rem;
                border: 1px solid transparent;
                border-radius: 0.125rem 0.75rem 0.75rem 0.75rem;
                background: var(--p-content-hover-background);
            }

            .message--clinic .message-body {
                border-color: color-mix(in srgb, var(--p-primary-color) 35%, transparent);
                border-radius: 0.75rem 0.125rem 0.75rem 0.75rem;
                background: var(--p-highlight-background);
            }

            .event {
                padding: 0 0.75rem 0.625rem;
                border: 0;
            }
        }
    `
})
export class ConversationThreadComponent {
    readonly conversationId = input.required<string>();
    readonly clientName = input.required<string>();
    readonly entries = input.required<readonly ConversationEntry[]>();
    /** Hasta sahibinin okuduğu son kayıt; altında "Hasta sahibi okudu" yazar. */
    readonly ownerLastReadSequence = input(0);
    readonly hasEarlier = input(false);
    readonly loadingEarlier = input(false);
    readonly canSaveFiles = input(false);
    readonly loadEarlier = output<void>();

    protected readonly isMessage = isMessage;
    protected readonly eventView = conversationEventView;

    readonly days = computed(() => groupEntriesByDay(this.entries(), new Date()));
    /** Okunan son klinik mesajı; yalnız onun altında gösterilir. */
    readonly readSequence = computed(
        () =>
            this.entries()
                .filter((e) => e.kind === 'ClinicMessage' && e.sequence <= this.ownerLastReadSequence())
                .at(-1)?.sequence ?? null
    );
}
