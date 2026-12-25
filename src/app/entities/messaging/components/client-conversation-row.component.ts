import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MESSAGES_ROUTE } from '@/app/core/routing/panel-navigation';
import type { ClientConversation, ConversationEntry } from '@/app/entities/messaging/models/messaging.model';
import { awaitingLabel } from '@/app/entities/messaging/utils/messaging.utils';
import { TrTimePipe } from '@/app/shared/pipes/tr-date.pipe';

/** Görüşme defterindeki "Portal" satırı: konuşmanın özeti; açıksa son iki mesaj ve "Yanıtla", kapandıysa yalnız "Aç". */
@Component({
    selector: 'app-client-conversation-row',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, ButtonModule, TrTimePipe],
    template: `
        @let c = row().conversation;
        <div class="row" data-testid="contact-conversation-row">
            <span class="tabular-nums font-semibold">{{ c.lastMessageAtUtc | trTime }}</span>
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap text-teal-700 dark:text-teal-300"><i class="pi pi-comments !text-xs" aria-hidden="true"></i>Portal</span>
            <div class="row-main">
                <div>{{ c.petName ? c.petName + ' hakkında yazışma' : 'Genel yazışma' }}</div>
                <div class="text-xs text-muted-color mt-0.5">{{ meta() }}</div>
            </div>
            <div class="row-side">
                @if (c.petName) {
                    <span class="row-pet">{{ c.petName }}</span>
                }
                @if (c.status === 'Closed') {
                    <a [routerLink]="messagesRoute" [queryParams]="{ conversation: c.id }" class="text-sm font-medium" [attr.aria-label]="(c.petName || 'Genel') + ' yazışmasını aç'">Aç</a>
                } @else {
                    <span class="text-xs font-semibold" [class]="c.turn === 'Clinic' ? 'text-warn' : 'text-muted-color'">
                        @if (c.turn === 'Clinic') {
                            <i class="pi pi-clock !text-xs mr-1" aria-hidden="true"></i>
                        }
                        {{ stateText() }}
                    </span>
                }
            </div>
            @if (c.status === 'Open') {
                <div class="row-recent">
                    @for (m of row().recentMessages; track m.id) {
                        <div class="flex gap-3 min-w-0">
                            <span class="shrink-0 tabular-nums text-muted-color">{{ m.createdAtUtc | trTime }}</span>
                            <span class="min-w-0 line-clamp-2 wrap-anywhere"
                                ><b class="font-semibold">{{ author(m) }}:</b> {{ m.text || fileText(m) }}</span
                            >
                        </div>
                    }
                    <div class="flex flex-wrap gap-2 mt-1">
                        <a
                            pButton
                            size="small"
                            [severity]="canReply() ? 'primary' : 'secondary'"
                            [outlined]="!canReply()"
                            class="no-underline"
                            [routerLink]="messagesRoute"
                            [queryParams]="{ conversation: c.id }"
                            data-testid="contact-conversation-open"
                        >
                            {{ canReply() ? 'Yanıtla' : 'Yazışmayı aç' }}
                        </a>
                    </div>
                </div>
            }
        </div>
    `,
    styles: `
        .row {
            display: grid;
            grid-template-columns: 3rem 1fr;
            gap: 0.25rem 0.75rem;
            align-items: start;
            padding: 0.6rem 0;
        }

        .row-main,
        .row-side,
        .row-recent {
            grid-column: 1 / -1;
            min-width: 0;
        }

        .row-side {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 0.375rem;
        }

        .row-pet {
            padding: 0.05rem 0.45rem;
            border-radius: 0.375rem;
            background: var(--p-content-hover-background);
            font-size: 0.75rem;
            white-space: nowrap;
        }

        .row-recent {
            display: grid;
            gap: 0.4286rem;
            padding: 0.7143rem 0.8572rem;
            border-radius: 0.5714rem;
            background: var(--p-content-hover-background);
        }

        /* Defterin not satırlarıyla aynı sütunlar (kapsayıcı: görüşme defteri kartı). */
        @container (min-width: 40rem) {
            .row {
                grid-template-columns: 3rem 6rem minmax(0, 1fr) auto;
            }

            .row-main,
            .row-side {
                grid-column: auto;
            }

            .row-side {
                flex-direction: column;
                align-items: flex-end;
            }

            .row-recent {
                grid-column: 3 / -1;
            }
        }
    `
})
export class ClientConversationRowComponent {
    readonly row = input.required<ClientConversation>();
    readonly canReply = input(false);

    protected readonly messagesRoute = MESSAGES_ROUTE;

    readonly stateText = computed(() => (this.row().conversation.turn === 'Clinic' ? awaitingLabel(this.row().conversation.awaitingSinceUtc, new Date()) : 'Hasta sahibi bekleniyor'));
    readonly meta = computed(() => {
        const { conversation: c, replierNames } = this.row();
        const parts = [`${c.messageCount} mesaj`];

        if (c.status === 'Closed') {
            parts.push('kapandı');
        }

        if (replierNames.length > 0) {
            parts.push(`${replierNames.length > 1 ? 'Yanıtlayanlar' : 'Yanıtlayan'}: ${replierNames.join(', ')}`);
        }

        return parts.join(' · ');
    });

    author(m: ConversationEntry): string {
        return m.authorName ?? this.row().conversation.clientName;
    }

    fileText(m: ConversationEntry): string {
        return m.files.length > 1 ? `${m.files.length} dosya` : 'Dosya gönderildi';
    }
}
