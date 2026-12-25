import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import type { ClientBalanceVm } from '@/app/entities/client/models/client-balance-vm.model';
import type { ConversationDetail } from '@/app/entities/messaging/models/messaging.model';
import { PetCardDataService } from '@/app/entities/patient/services/pet-card-data.service';
import { okData, petAgeLabel, type PetCardSection } from '@/app/entities/patient/utils/pet-card.utils';
import type { PetOpenItemsVm } from '@/app/entities/pet/models/pet-open-items-vm.model';
import type { PetSummaryVm } from '@/app/entities/pet/models/pet-summary-vm.model';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { PetAlertBadgesComponent } from '@/app/shared/pet-alerts/pet-alert-badges.component';
import { formatUtcIsoAsLocalDateDisplay, formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { joinPresent } from '@/app/shared/utils/labels.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { clientPhoneTelHref, formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';

/**
 * Konuşmanın yan fişi: hasta (uyarı, son geliş, sıradaki randevu, yaklaşan aşı), müşteri (telefon, açık borç, portal) ve konuşma. Hasta
 * ve borç bilgisi hasta kartının uçlarından okunur; izin yoksa satır hiç çizilmez.
 */
@Component({
    selector: 'app-conversation-info',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink, ButtonModule, PetAlertBadgesComponent],
    template: `
        @let d = detail();
        @let c = d.conversation;
        <section aria-label="Hasta" data-testid="conversation-info-pet">
            @if (c.petId) {
                <a [routerLink]="['/panel/pets', c.petId]" class="text-base font-semibold text-primary no-underline hover:underline">{{ c.petName }}</a>
                <div class="text-muted-color">{{ petLine() }}</div>
                @if (summary(); as s) {
                    @if (s.petAlerts.flags.length > 0) {
                        <div class="mt-1.5"><app-pet-alert-badges [alerts]="s.petAlerts" /></div>
                    }
                    @if (s.petAlerts.note; as note) {
                        <div class="mt-1 text-danger">{{ note }}</div>
                    }
                }
                <dl>
                    @for (row of petRows(); track row.label) {
                        <dt>{{ row.label }}</dt>
                        <dd>{{ row.value }}</dd>
                    }
                </dl>
                <div class="grid gap-1.5 mt-2.5">
                    @if (canCreateAppointment()) {
                        <button pButton type="button" size="small" (click)="createAppointment.emit()"><i class="p-button-icon pi pi-calendar-plus" aria-hidden="true"></i>Randevu oluştur</button>
                    }
                    <a pButton size="small" severity="secondary" [outlined]="true" class="no-underline justify-center" [routerLink]="['/panel/pets', c.petId]">Hasta kartını aç</a>
                </div>
            } @else {
                <h6>Hasta seçilmemiş</h6>
                <p class="m-0 text-muted-color">Konuşma genel bir konuda. Hastaya bağlarsanız hastanın bilgileri burada görünür.</p>
                @if (canReply()) {
                    <button pButton type="button" size="small" severity="secondary" [outlined]="true" class="w-full mt-2.5" (click)="linkPet.emit($event)"><i class="p-button-icon pi pi-link" aria-hidden="true"></i>Hasta bağla</button>
                }
            }
        </section>

        <section aria-label="Müşteri">
            <h6>Müşteri</h6>
            <dl>
                <dt>Ad</dt>
                <dd>
                    <a [routerLink]="['/panel/clients', c.clientId]" class="text-color no-underline hover:underline">{{ c.clientName }}</a>
                </dd>
                @if (phone(); as p) {
                    <dt>Telefon</dt>
                    <dd>
                        @if (phoneHref(); as href) {
                            <a [href]="href" class="text-color no-underline hover:underline tabular-nums">{{ p }}</a>
                        } @else {
                            {{ p }}
                        }
                    </dd>
                }
                @if (debt(); as amount) {
                    <dt>Açık borç</dt>
                    <dd class="tabular-nums" data-testid="conversation-info-debt">{{ amount }}</dd>
                }
                <dt>Portal</dt>
                <dd>{{ portalText() }}</dd>
            </dl>
        </section>

        <section aria-label="Bu konuşma">
            <h6>Bu konuşma</h6>
            <dl>
                <dt>Yanıtlayan</dt>
                <dd>{{ c.assignedName || 'Henüz kimse' }}</dd>
                <dt>Mesaj</dt>
                <dd>{{ c.messageCount }}</dd>
            </dl>
            @if (canReply()) {
                <button pButton type="button" size="small" severity="secondary" [outlined]="true" class="w-full mt-2.5" (click)="assign.emit($event)" data-testid="conversation-assign">
                    <i class="p-button-icon pi pi-user" aria-hidden="true"></i>Devret
                </button>
            }
        </section>
    `,
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            gap: 0.7143rem;
            font-size: 0.9286rem;
        }

        section {
            padding: 0.7143rem 0.8572rem;
            border: 1px dashed var(--p-content-border-color);
            border-radius: 0.5714rem;
        }

        h6 {
            margin: 0 0 0.4286rem;
            color: var(--p-text-muted-color);
            font-size: 0.8215rem;
            font-weight: 700;
            letter-spacing: 0.05em;
            text-transform: uppercase;
        }

        dl {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr);
            gap: 0.2857rem 0.7143rem;
            margin: 0;
        }

        a + div + dl,
        div + dl {
            margin-top: 0.4286rem;
        }

        dt {
            color: var(--p-text-muted-color);
            white-space: nowrap;
        }

        dd {
            min-width: 0;
            margin: 0;
            font-weight: 500;
            text-align: right;
        }
    `
})
export class ConversationInfoComponent {
    readonly detail = input.required<ConversationDetail>();
    /** Konuşmaya yazabilir: devretme ve hasta bağlama. */
    readonly canReply = input(false);
    readonly canCreateAppointment = input(false);
    readonly createAppointment = output<void>();
    readonly linkPet = output<Event>();
    readonly assign = output<Event>();

    private readonly pets = inject(PetsService);
    private readonly cards = inject(PetCardDataService);

    readonly summary = signal<PetSummaryVm | null>(null);
    private readonly openItems = signal<PetCardSection<PetOpenItemsVm>>(null);
    private readonly balance = signal<PetCardSection<ClientBalanceVm>>(null);

    private readonly petId = computed(() => this.detail().conversation.petId);
    private readonly clientId = computed(() => this.detail().conversation.clientId);

    readonly petLine = computed(() => {
        const d = this.detail();

        return joinPresent([d.conversation.speciesName, d.petBreed, petAgeLabel(d.petBirthDate)], ' · ');
    });
    readonly phone = computed(() => formatClientPhoneForDisplay(this.detail().clientPhone));
    readonly phoneHref = computed(() => clientPhoneTelHref(this.detail().clientPhone));
    readonly debt = computed(() => {
        const b = okData(this.balance());

        return b ? formatMoney(b.outstandingAmount, b.currency) : null;
    });
    readonly portalText = computed(() => {
        const seen = this.detail().ownerLastSeenAtUtc;

        return seen ? `Son giriş ${formatUtcIsoAsLocalDateDisplay(seen)}` : this.detail().writeBlockedReason === 'ClientNotOnPortal' ? 'Erişimi yok' : 'Henüz girmedi';
    });
    /** Yalnız okunabilen bölümler; "kayıt yok" ile "yetki yok" karışmasın diye yetkisiz satır çizilmez. */
    readonly petRows = computed(() => {
        const rows: { label: string; value: string }[] = [];
        const s = this.summary();
        const open = okData(this.openItems());

        if (s && (s.lastVisit.state === 'Ok' || s.lastVisit.state === 'Empty')) {
            rows.push({ label: 'Son geliş', value: s.lastVisit.data?.arrivedAtUtc ? formatUtcIsoAsLocalDateDisplay(s.lastVisit.data.arrivedAtUtc) : 'Yok' });
        }

        if (open && (open.nextAppointment.state === 'Ok' || open.nextAppointment.state === 'Empty')) {
            const at = open.nextAppointment.data?.scheduledAtUtc;

            rows.push({ label: 'Sıradaki randevu', value: at ? formatUtcIsoAsLocalDateTimeDisplay(at) : 'Yok' });
        }

        if (s && (s.vaccinations.state === 'Ok' || s.vaccinations.state === 'Empty')) {
            const due = s.vaccinations.data?.nextDue;

            rows.push({ label: due?.isOverdue ? 'Geciken aşı' : 'Yaklaşan aşı', value: due ? joinPresent([due.vaccineName, due.dueAtUtc ? formatUtcIsoAsLocalDateDisplay(due.dueAtUtc) : ''], ' · ') : 'Yok' });
        }

        return rows;
    });

    constructor() {
        effect((onCleanup) => {
            const petId = this.petId();

            untracked(() => {
                this.summary.set(null);
                this.openItems.set(null);
            });

            if (petId) {
                const requests = [this.pets.getPetSummary(petId).subscribe({ next: (s) => this.summary.set(s), error: () => undefined }), this.cards.openItems(petId).subscribe((s) => this.openItems.set(s))];

                onCleanup(() => requests.forEach((r) => r.unsubscribe()));
            }
        });
        effect((onCleanup) => {
            const request = this.cards.ownerBalance(this.clientId()).subscribe((b) => this.balance.set(b));

            onCleanup(() => request.unsubscribe());
        });
    }
}
