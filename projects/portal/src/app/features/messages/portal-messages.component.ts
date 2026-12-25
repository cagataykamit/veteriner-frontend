import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { portalPagedLoad } from '@portal/app/shared/data/portal-load';
import { PortalErrorState, PortalSkeleton } from '@portal/app/shared/ui/portal-states.component';
import { PortalEmergencyBand } from './portal-emergency-band.component';
import { PortalConversation, PortalMessagesApi } from './portal-messages.api';
import { conversationMoment, conversationPreview, conversationTitle } from './portal-messages.format';
import { PortalMessagingState } from './portal-messaging.state';

/** Hasta sahibinin seçili klinikle yazışmaları (ADR-060): hayvana göre konuşmalar, okunmamış işareti ve "Yeni mesaj". */
@Component({
    selector: 'portal-messages',
    standalone: true,
    imports: [RouterLink, PortalEmergencyBand, PortalErrorState, PortalSkeleton],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="portal-stack">
            <div class="head">
                <h1 class="portal-title">Mesajlar</h1>
                @if (messaging.canWrite() && list.items().length) {
                    <a class="portal-action-link portal-action-link--primary" routerLink="/messages/new" data-testid="messages-new"><i class="fa-solid fa-pen" aria-hidden="true"></i>Yeni mesaj</a>
                }
            </div>
            @if (messaging.status() && !messaging.canWrite()) {
                <p class="portal-note" data-testid="messages-disabled"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>Kliniğiniz şu an portaldan mesaj almıyor. Eski yazışmalarınız burada durur.</span></p>
            }
            @switch (list.state()) {
                @case ('loading') {
                    <portal-skeleton [rows]="3" message="Mesajlarınız yükleniyor…" />
                }
                @case ('error') {
                    <portal-error-state [message]="list.error()" (retry)="list.retry()" />
                }
                @default {
                    @if (list.items().length) {
                        <ul class="list" aria-label="Yazışmalarım">
                            @for (c of list.items(); track c.id) {
                                <li>
                                    <a class="row" [class.row--unread]="c.hasUnread" [routerLink]="['/messages', c.id]" data-testid="messages-row">
                                        <span class="portal-tile-icon" aria-hidden="true"><i class="fa-solid" [class]="c.petId ? 'fa-paw' : 'fa-comment'"></i></span>
                                        <span class="row-body">
                                            <b>{{ title(c) }}</b>
                                            <span class="row-text">{{ preview(c) }}</span>
                                        </span>
                                        <span class="row-side">
                                            {{ moment(c.lastMessageAtUtc) }}
                                            @if (c.hasUnread) {
                                                <i class="dot" aria-hidden="true"></i><span class="sr-only">Yeni yanıt</span>
                                            } @else if (c.status === 'Closed') {
                                                <i class="fa-solid fa-check" aria-hidden="true"></i><span class="sr-only">Kapandı</span>
                                            }
                                        </span>
                                    </a>
                                </li>
                            }
                        </ul>
                        @if (list.hasMore()) {
                            <button type="button" class="portal-link-button" [disabled]="list.moreState() === 'loading'" (click)="list.loadMore()">{{ list.moreState() === 'loading' ? 'Yükleniyor…' : 'Daha fazla göster' }}</button>
                        }
                        @if (list.moreState() === 'error') {
                            <p class="portal-field-error" role="alert">{{ list.error() }}</p>
                        }
                        <p class="portal-muted portal-center">Bütün yazışmalarınız hayvanınıza göre burada durur.</p>
                    } @else {
                        <div class="portal-state" data-testid="messages-empty">
                            <i class="fa-solid fa-comments portal-state-icon" aria-hidden="true"></i>
                            @if (messaging.canWrite()) {
                                <p class="portal-subtitle">Kliniğinize buradan yazın</p>
                                <p class="portal-muted">Sorunuzu yazın, fotoğraf ekleyin. Yanıt gelince haber veririz.</p>
                                <a class="portal-action-link portal-action-link--primary" routerLink="/messages/new" data-testid="messages-first"><i class="fa-solid fa-pen" aria-hidden="true"></i>İlk mesajı yaz</a>
                            } @else {
                                <p class="portal-subtitle">Yazışma yok</p>
                            }
                        </div>
                    }
                    @if (messaging.canWrite() && !list.items().length) {
                        <portal-emergency-band />
                    }
                }
            }
        </div>
    `,
    styles: `
        .head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            min-height: var(--portal-touch);
        }

        .list {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        .row {
            display: grid;
            grid-template-columns: 2.5rem minmax(0, 1fr) auto;
            align-items: center;
            gap: 0 0.75rem;
            padding: 0.75rem 0.125rem;
            border-bottom: 1px solid var(--portal-border);
            color: inherit;
            text-decoration: none;
        }

        .row-body {
            display: grid;
            min-width: 0;
        }

        b {
            overflow: hidden;
            color: var(--portal-strong, var(--vetinity-navy));
            font-weight: 600;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .row-text {
            overflow: hidden;
            color: var(--portal-text-muted);
            font-size: 0.9375rem;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .row--unread .row-text {
            color: var(--portal-text);
            font-weight: 600;
        }

        .row-side {
            display: grid;
            justify-items: end;
            align-content: start;
            gap: 0.375rem;
            min-height: 2.5rem;
            color: var(--portal-text-muted);
            font-size: 0.8125rem;
        }

        .dot {
            width: 0.625rem;
            height: 0.625rem;
            border-radius: 50%;
            background: #d92d20;
        }
    `
})
export class PortalMessagesComponent {
    private readonly session = inject(PortalSessionService);
    private readonly api = inject(PortalMessagesApi);
    protected readonly messaging = inject(PortalMessagingState);

    readonly list = portalPagedLoad<PortalConversation>();

    protected readonly title = conversationTitle;
    protected readonly preview = conversationPreview;
    protected readonly moment = (utc: string) => conversationMoment(utc, new Date());

    constructor() {
        effect(() => {
            const linkId = this.session.activeLink()?.linkId;

            untracked(() => {
                if (linkId) {
                    this.messaging.refresh(linkId);
                    this.list.run((page) => this.api.conversations(linkId, page));
                }
            });
        });
    }
}
