import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { Popover, PopoverModule } from 'primeng/popover';
import { finalize, type Observable } from 'rxjs';
import { FOLLOW_UP_QUICK_OPTIONS, followUpYmd } from '@/app/entities/client-contact-note/utils/client-contact-note.utils';
import type { ConversationListItem, MessagingAssignee } from '@/app/entities/messaging/models/messaging.model';
import { MessagingService } from '@/app/entities/messaging/services/messaging.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { DateInputComponent } from '@/app/shared/forms/date-input/date-input.component';
import { joinPresent } from '@/app/shared/utils/labels.utils';

/** `veterinarian`: "Hekime sor"; `assignee`: "Devret" (kliniğin yanıtlayabilen herkesi). */
export type ConversationActionPopoverMode = 'veterinarian' | 'assignee' | 'followUp' | 'pet';

interface PickOption {
    readonly id: string;
    readonly name: string;
    readonly detail: string;
}

const TITLES: Record<ConversationActionPopoverMode, string> = {
    veterinarian: 'Hangi hekime sorulsun?',
    assignee: 'Kime devredilsin?',
    followUp: 'Ne zaman tekrar aransın?',
    pet: 'Hangi hasta?'
};

/** Müşteri başına hasta sayısı küçüktür; tek sayfa yeterli. */
const PET_PAGE_SIZE = 50;
/** "Bugün" zaten konuşuluyor; hatırlatma yarından başlar. */
const FOLLOW_UP_OPTIONS = FOLLOW_UP_QUICK_OPTIONS.filter((o) => o.days > 0);

/** Konuşma eylemlerinin küçük seçim paneli: devretme, tekrar arama günü ve hasta bağlama. Seçim yapılınca kapanır; kaydı sayfa yapar. */
@Component({
    selector: 'app-conversation-action-popover',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, PopoverModule, DateInputComponent],
    template: `
        <p-popover #panel styleClass="w-72 max-w-[calc(100vw-2rem)]" [ariaLabel]="title()">
            <div role="dialog" [attr.aria-label]="title()" data-testid="conversation-action-popover">
                <div class="font-semibold mb-2">{{ title() }}</div>
                @if (mode() === 'followUp') {
                    <div class="flex flex-wrap gap-1.5 mb-3">
                        @for (o of followUpOptions; track o.days) {
                            <button pButton type="button" size="small" severity="secondary" [outlined]="true" (click)="pickFollowUp(ymd(o.days))">{{ o.label }}</button>
                        }
                    </div>
                    <label for="conversationFollowUpDate" class="block mb-1 text-sm text-muted-color">Başka gün</label>
                    <div class="flex gap-2">
                        <app-date-input class="flex-1 min-w-0" inputId="conversationFollowUpDate" name="conversationFollowUpDate" [ngModel]="date()" (ngModelChange)="date.set($event ?? '')" limit="planned" />
                        <button pButton type="button" size="small" [disabled]="!date()" (click)="pickFollowUp(date())">Kaydet</button>
                    </div>
                    <p class="m-0 mt-2 text-xs text-muted-color">Müşterinin görüşme defterine “Tekrar ara” olarak yazılır; günü gelince Bugün’de görünür.</p>
                } @else if (loading()) {
                    <p class="m-0 py-2 text-sm text-muted-color">Yükleniyor…</p>
                } @else if (error(); as message) {
                    <p class="m-0 py-2 text-sm text-danger" role="alert">{{ message }}</p>
                } @else {
                    <ul class="list-none m-0 p-0 max-h-72 overflow-y-auto">
                        @for (o of options(); track o.id) {
                            <li>
                                <button type="button" class="pick" (click)="pick(o.id)" data-testid="conversation-action-option">
                                    <span class="min-w-0 truncate font-medium">{{ o.name }}</span>
                                    <span class="shrink-0 text-xs text-muted-color">{{ o.detail }}</span>
                                </button>
                            </li>
                        } @empty {
                            <li class="py-2 text-sm text-muted-color">{{ emptyText() }}</li>
                        }
                    </ul>
                }
            </div>
        </p-popover>
    `,
    styles: `
        .pick {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 0.5714rem;
            width: 100%;
            min-height: 2.4286rem;
            padding: 0.5rem 0.5714rem;
            border: 0;
            border-radius: var(--p-content-border-radius);
            background: none;
            color: inherit;
            font: inherit;
            text-align: left;
            cursor: pointer;
        }

        .pick:hover,
        .pick:focus-visible {
            background: var(--p-content-hover-background);
        }

        @media (pointer: coarse) {
            .pick {
                min-height: 2.75rem;
            }
        }
    `
})
export class ConversationActionPopoverComponent {
    readonly conversation = input.required<ConversationListItem>();
    readonly assign = output<string>();
    readonly followUp = output<string>();
    readonly linkPet = output<string>();

    private readonly messaging = inject(MessagingService);
    private readonly pets = inject(PetsService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly injector = inject(Injector);
    private readonly panel = viewChild.required<Popover>('panel');

    protected readonly followUpOptions = FOLLOW_UP_OPTIONS;
    protected readonly ymd = (days: number) => followUpYmd(days);

    readonly mode = signal<ConversationActionPopoverMode>('assignee');
    readonly title = computed(() => TITLES[this.mode()]);
    readonly options = signal<PickOption[]>([]);
    readonly loading = signal(false);
    readonly error = signal<string | null>(null);
    readonly date = signal('');
    readonly emptyText = computed(() => (this.mode() === 'pet' ? 'Bu müşterinin kayıtlı hastası yok.' : this.mode() === 'veterinarian' ? 'Bu klinikte mesaj yanıtlayabilen başka hekim yok.' : 'Devredilecek başka çalışan yok.'));

    open(mode: ConversationActionPopoverMode, event: Event): void {
        this.mode.set(mode);
        this.options.set([]);
        this.error.set(null);
        this.date.set('');
        this.panel().show(event);

        if (mode === 'pet') {
            this.load(this.pets.getPets({ page: 1, pageSize: PET_PAGE_SIZE, clientId: this.conversation().clientId }), (r) =>
                r.items.filter((p) => p.status !== 'Deceased').map((p) => ({ id: p.id, name: p.name, detail: joinPresent([p.speciesName, p.breed], ' · ') }))
            );
        } else if (mode !== 'followUp') {
            this.load(this.messaging.assignees(), (list) => this.assigneeOptions(list, mode));
        }
    }

    pick(id: string): void {
        this.panel().hide();
        (this.mode() === 'pet' ? this.linkPet : this.assign).emit(id);
    }

    pickFollowUp(ymd: string): void {
        this.panel().hide();
        this.followUp.emit(ymd);
    }

    private assigneeOptions(list: readonly MessagingAssignee[], mode: ConversationActionPopoverMode): PickOption[] {
        const current = this.conversation().assignedUserId;

        return list.filter((a) => a.userId !== current && (mode === 'assignee' || a.isVeterinarian)).map((a) => ({ id: a.userId, name: a.name, detail: a.title ?? '' }));
    }

    /** Liste gelince panel uzar; altta yer kalmadıysa düğmenin üstüne alınır. */
    private showOptions(options: PickOption[]): void {
        this.options.set(options);
        afterNextRender(() => this.panel().align(), { injector: this.injector });
    }

    private load<T>(source: Observable<T>, map: (value: T) => PickOption[]): void {
        this.loading.set(true);
        source
            .pipe(
                finalize(() => this.loading.set(false)),
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({ next: (value) => this.showOptions(map(value)), error: (e: Error) => this.error.set(e.message) });
    }
}
