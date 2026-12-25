import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { finalize } from 'rxjs';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { emptyMessageDraft, MessageComposerComponent } from '@/app/entities/messaging/components/message-composer.component';
import type { ConversationDetail, MessageDraft } from '@/app/entities/messaging/models/messaging.model';
import { type MessagingError, MessagingService } from '@/app/entities/messaging/services/messaging.service';
import type { PetListItemVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';

const PET_PAGE_SIZE = 50;

/** Klinikten hasta sahibine yeni mesaj: müşteri, ilgili hasta (ya da genel konu) ve metin. Aynı hasta için açık konuşma varsa mesaj ona eklenir. */
@Component({
    selector: 'app-new-message-dialog',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, RouterLink, ButtonModule, DialogModule, DialogFocusReturnDirective, DialogUnsavedChangesDirective, ClientSearchComponent, MessageComposerComponent],
    template: `
        <p-dialog header="Yeni mesaj" [(visible)]="visible" [modal]="true" [dismissableMask]="true" [appUnsavedChanges]="dirty()" [style]="{ width: 'min(37.1429rem, 95vw)' }" data-testid="new-message-dialog">
            <div class="flex flex-col gap-4">
                <div>
                    <label for="newMessageClient" class="block text-sm font-medium text-muted-color mb-2">Müşteri</label>
                    <app-client-search inputId="newMessageClient" [ngModel]="clientId()" (ngModelChange)="clientId.set($event ?? '')" />
                </div>
                @if (clientId()) {
                    <div>
                        <div id="newMessagePetLabel" class="text-sm font-medium text-muted-color mb-2">Hangi hasta için?</div>
                        <div class="flex flex-wrap gap-1.5" role="group" aria-labelledby="newMessagePetLabel">
                            @for (pet of pets(); track pet.id) {
                                <button
                                    pButton
                                    type="button"
                                    size="small"
                                    [severity]="petId() === pet.id ? 'primary' : 'secondary'"
                                    [outlined]="petId() !== pet.id"
                                    [attr.aria-pressed]="petId() === pet.id"
                                    (click)="petId.set(pet.id)"
                                    data-testid="new-message-pet"
                                >
                                    {{ pet.name }}
                                </button>
                            }
                            <button pButton type="button" size="small" [severity]="petId() === null ? 'primary' : 'secondary'" [outlined]="petId() !== null" [attr.aria-pressed]="petId() === null" (click)="petId.set(null)">Genel konu</button>
                        </div>
                    </div>
                    <app-message-composer [(draft)]="draft" placeholder="Mesajınızı yazın" [signature]="signature()" [busy]="sending()" [error]="error()?.message ?? null" (send)="send($event)" />
                    @if (error()?.code === 'Messaging.ClientNotOnPortal') {
                        <a [routerLink]="['/panel/clients', clientId()]" class="text-sm font-medium" (click)="visible.set(false)">Müşteri kartını aç</a>
                    }
                }
            </div>
        </p-dialog>
    `
})
export class NewMessageDialogComponent {
    readonly visible = model(false);
    /** Müşteri ya da hasta kartından gelindiyse seçili başlar. */
    readonly initialClientId = input<string | null>(null);
    readonly initialPetId = input<string | null>(null);
    readonly signature = input('');
    readonly sent = output<ConversationDetail>();

    private readonly messaging = inject(MessagingService);
    private readonly petsService = inject(PetsService);

    readonly clientId = signal('');
    /** `null`: genel konu. */
    readonly petId = signal<string | null>(null);
    readonly pets = signal<PetListItemVm[]>([]);
    readonly draft = signal<MessageDraft>(emptyMessageDraft());
    readonly sending = signal(false);
    readonly error = signal<MessagingError | null>(null);
    readonly dirty = computed(() => !!this.draft().text.trim() || this.draft().files.length > 0);

    constructor() {
        effect(() => {
            if (this.visible()) {
                untracked(() => {
                    this.clientId.set(this.initialClientId() ?? '');
                    this.draft.set(emptyMessageDraft());
                });
            }
        });
        effect((onCleanup) => {
            const clientId = this.clientId();

            untracked(() => {
                this.pets.set([]);
                this.error.set(null);
                this.petId.set(clientId === this.initialClientId() ? this.initialPetId() : null);
            });

            if (clientId) {
                const request = this.petsService.getPets({ page: 1, pageSize: PET_PAGE_SIZE, clientId }).subscribe({
                    next: (r) => {
                        this.pets.set(r.items.filter((p) => p.status !== 'Deceased'));

                        // Tek hastası olan müşteride seçim sorulmaz.
                        if (this.petId() === null && this.pets().length === 1) {
                            this.petId.set(this.pets()[0].id);
                        }
                    },
                    // Hasta okuma izni yoksa yalnız genel konu yazılır.
                    error: () => undefined
                });

                onCleanup(() => request.unsubscribe());
            }
        });
    }

    send(draft: MessageDraft): void {
        this.sending.set(true);
        this.error.set(null);
        this.messaging
            .start(this.clientId(), this.petId(), draft)
            .pipe(finalize(() => this.sending.set(false)))
            .subscribe({
                next: (detail) => {
                    this.draft.set(emptyMessageDraft());
                    this.visible.set(false);
                    this.sent.emit(detail);
                },
                error: (e: MessagingError) => this.error.set(e)
            });
    }
}
