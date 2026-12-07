import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, input, output, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TagModule } from 'primeng/tag';
import type { CardEntry } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { ExternalLinkComponent } from '@/app/shared/ui/external-link/external-link.component';

/** Kartın durum etiketi ve isteğe bağlı bağ satırı (ör. "Sitenizdeki düğme buradan çalışıyor"). */
export interface NavigationCardStatus {
    readonly label: string;
    readonly severity: 'success' | 'secondary' | 'warn';
    readonly note?: string;
    /** Kartın altında yeni sekmede açılan bağlantı (ör. yayındaki site için "Siteyi aç"); kart bağlantısının dışındadır. */
    readonly link?: { readonly href: string; readonly label: string };
}

/**
 * Ayarlar, Tanımlar ve Rapor Merkezi sayfalarında ortak kart ızgarası. `favoriteRoutes` verilirse (Rapor Merkezi) her kartın
 * köşesinde yıldız düğmesi görünür ve `favoriteToggle` kartın adresini yayar; düğme bağlantının dışındadır (iç içe etkileşim yok).
 * Paket dışı kart (`planFeature`) adının yanında kilit ve "Üst pakette" ile görünür; açılınca sayfa "üst pakete geç" der.
 * `statuses` verilirse (Ayarlar) kartın adının yanında durum etiketi ve açıklamanın altında bağ satırı görünür; paket dışı kartta
 * durum gösterilmez. Durumda `link` varsa kartın altında dış bağlantı görünür; iç içe bağlantı olmasın diye kart bağlantısının
 * dışında, kartın üstüne konumlanır.
 */
@Component({
    selector: 'app-navigation-cards',
    standalone: true,
    imports: [RouterLink, NgTemplateOutlet, TagModule, ExternalLinkComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <ng-template #card let-entry let-padded="padded" let-linked="linked">
            <a
                [routerLink]="entry.route"
                class="card !mb-0 flex items-start gap-4 no-underline text-color hover:bg-emphasis transition-colors"
                [class.h-full]="padded || linked"
                [class.pr-12]="padded"
                [class.link-room]="linked"
            >
                <i [class]="entry.icon + ' text-2xl text-primary'"></i>
                <div class="min-w-0">
                    <div class="font-medium">
                        {{ entry.label }}
                        @if (ro.planLockHint(entry.planFeature); as hint) {
                            <span class="ml-1 inline-flex items-center gap-1 text-sm font-normal text-muted-color whitespace-nowrap" data-testid="plan-lock-hint"><i class="pi pi-lock text-sm" aria-hidden="true"></i>{{ hint }}</span>
                        } @else if (statuses()?.get(entry.route); as status) {
                            <p-tag [value]="status.label" [severity]="status.severity" styleClass="ml-1 align-middle" data-testid="card-status" />
                        }
                    </div>
                    <p class="text-muted-color mt-1 mb-0">{{ entry.description }}</p>
                    @if (!ro.planLockHint(entry.planFeature) && statuses()?.get(entry.route)?.note; as note) {
                        <p class="flex items-start gap-2 text-sm text-muted-color mt-3 mb-0 pt-3 border-t border-dashed border-surface" data-testid="card-status-note">
                            <i class="pi pi-link text-sm mt-0.5" aria-hidden="true"></i><span>{{ note }}</span>
                        </p>
                    }
                </div>
            </a>
        </ng-template>

        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            @for (entry of entries(); track entry.route) {
                @if (favoriteRoutes(); as favorites) {
                    @let isFavorite = favorites.has(entry.route);
                    <div class="relative">
                        <ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{ $implicit: entry, padded: true }" />
                        <button
                            type="button"
                            class="touch:touch-hit absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-full border-0 bg-transparent cursor-pointer hover:bg-emphasis"
                            [class.text-amber-500]="isFavorite"
                            [class.text-muted-color]="!isFavorite"
                            [attr.aria-pressed]="isFavorite"
                            [attr.aria-label]="(isFavorite ? favoriteRemoveLabel : favoriteAddLabel) + ': ' + entry.label"
                            [title]="isFavorite ? favoriteRemoveLabel : favoriteAddLabel"
                            data-testid="favorite-toggle"
                            (click)="favoriteToggle.emit(entry.route)"
                        >
                            <i [class]="isFavorite ? 'pi pi-star-fill' : 'pi pi-star'" aria-hidden="true"></i>
                        </button>
                    </div>
                } @else if (cardLink(entry); as link) {
                    <div class="relative">
                        <ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{ $implicit: entry, padded: false, linked: true }" />
                        <div class="card-link flex items-center gap-4">
                            <i [class]="entry.icon + ' text-2xl invisible'" aria-hidden="true"></i>
                            <app-external-link class="text-primary" [href]="link.href" [label]="link.label" data-testid="card-status-link" />
                        </div>
                    </div>
                } @else {
                    <ng-container [ngTemplateOutlet]="card" [ngTemplateOutletContext]="{ $implicit: entry, padded: false }" />
                }
            }
        </div>
    `,
    styles: `
        /* Kartın altında bağlantıya yer. Satır kartın iç boşluğunu ve görünmez simgeyi taşır; bağlantı metin sütunuyla hizalanır. */
        .link-room {
            padding-bottom: 4.75rem;
        }

        .card-link {
            position: absolute;
            bottom: 1.25rem;
            left: 0;
            padding-left: calc(2rem + 1px);
        }

        /* Bağlantının kendi iç boşluğu (8 px) kadar sola: yazı açıklamayla aynı hizada. */
        .card-link app-external-link {
            margin-left: -0.5715rem;
        }

        @media (max-width: 575px) {
            .link-room {
                padding-bottom: 3.75rem;
            }

            .card-link {
                bottom: 0.5rem;
                padding-left: calc(1rem + 1px);
            }
        }
    `
})
export class NavigationCardsComponent {
    protected readonly ro = inject(TenantReadOnlyContextService);

    readonly entries = input.required<readonly CardEntry[]>();

    /** Favori kartların adresleri; `null` ise yıldız düğmesi yok (Ayarlar, Tanımlar). */
    readonly favoriteRoutes = input<ReadonlySet<string> | null>(null);

    /** Kart adresine göre durum; `null` ise etiket yok (Tanımlar, Rapor Merkezi) ya da henüz yüklenmedi. */
    readonly statuses = input<ReadonlyMap<string, NavigationCardStatus> | null>(null);

    readonly favoriteToggle = output<string>();

    /** Paket dışı kartta durum gibi bağlantı da gösterilmez. */
    protected cardLink(entry: CardEntry): NavigationCardStatus['link'] | null {
        return this.ro.planLockHint(entry.planFeature) ? null : (this.statuses()?.get(entry.route)?.link ?? null);
    }

    protected readonly favoriteAddLabel = PANEL_COPY.reportsFavoriteAdd;
    protected readonly favoriteRemoveLabel = PANEL_COPY.reportsFavoriteRemove;
}
