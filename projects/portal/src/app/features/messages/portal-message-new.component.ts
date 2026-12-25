import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { portalErrorMessage } from '@portal/app/core/errors/portal-errors';
import { isDeceased, PortalPet, PortalPetsApi } from '@portal/app/features/pets/portal-pets.api';
import { PortalEmptyState } from '@portal/app/shared/ui/portal-states.component';
import { PortalEmergencyBand } from './portal-emergency-band.component';
import { PortalMessageAttachments } from './portal-message-attachments.component';
import { PortalMessageDraft } from './portal-message-draft';
import { PortalMessagesApi } from './portal-messages.api';
import { PORTAL_MESSAGE_ERRORS, PORTAL_MESSAGE_FILE_ACCEPT, PORTAL_MESSAGE_TEXT_MAX, replyExpectation } from './portal-messages.format';
import { PortalMessagingState } from './portal-messaging.state';

/** Yeni mesaj: hangi hayvan (ya da genel konu), metin, dosya. Aynı hayvanın açık yazışması varsa sunucu mesajı ona ekler. */
@Component({
    selector: 'portal-message-new',
    standalone: true,
    imports: [ButtonModule, TextareaModule, PortalEmergencyBand, PortalEmptyState, PortalMessageAttachments],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="portal-stack">
            <h1 class="portal-title">Yeni mesaj</h1>
            @if (messaging.status() && !messaging.canWrite()) {
                <portal-empty-state title="Mesaj gönderilemiyor" message="Kliniğiniz şu an portaldan mesaj almıyor. Telefonla arayabilirsiniz." icon="fa-comments" />
            } @else {
                <form class="portal-stack" (submit)="$event.preventDefault(); send()" novalidate>
                    <fieldset class="portal-choice">
                        <legend class="portal-field-label">Hangi hayvanınız için?</legend>
                        <div class="chips">
                            @for (pet of pets(); track pet.petId) {
                                <label class="chip"><input type="radio" name="message-pet" class="sr-only" [checked]="topic() === pet.petId" (change)="topic.set(pet.petId)" /><i class="fa-solid fa-paw" aria-hidden="true"></i>{{ pet.name }}</label>
                            }
                            <label class="chip"><input type="radio" name="message-pet" class="sr-only" [checked]="topic() === general" (change)="topic.set(general)" />Genel konu</label>
                        </div>
                    </fieldset>
                    @if (submitted() && topic() === null) {
                        <p class="portal-field-error" role="alert">Hayvanınızı ya da “Genel konu”yu seçin.</p>
                    }
                    <textarea
                        pTextarea
                        rows="5"
                        aria-label="Mesajınız"
                        placeholder="Sorunuzu yazın. Ör. ilacı ne zaman vermeliyim?"
                        [attr.maxlength]="textMax"
                        [value]="draft.text()"
                        (input)="draft.setText($any($event.target).value)"
                        data-testid="message-input"
                    ></textarea>
                    <div>
                        <portal-message-attachments [draft]="draft" />
                        <input #picker type="file" hidden multiple [accept]="accept" (change)="draft.addFiles(picker)" data-testid="message-file-input" />
                        <button type="button" class="portal-link-button attach" (click)="picker.click()"><i class="fa-solid fa-camera" aria-hidden="true"></i>Fotoğraf ya da dosya ekle</button>
                    </div>
                    @if (error(); as message) {
                        <p class="portal-field-error" role="alert">{{ message }}</p>
                    }
                    <button pButton type="submit" class="portal-button-block" [loading]="sending()" [disabled]="sending() || draft.isEmpty()" data-testid="message-send">
                        <i class="p-button-icon fa-solid fa-paper-plane" aria-hidden="true"></i>Gönder
                    </button>
                    @if (expectation(); as text) {
                        <p class="portal-muted portal-center">{{ text }}</p>
                    }
                </form>
                <portal-emergency-band />
            }
        </div>
    `,
    styles: `
        textarea {
            width: 100%;
            font-size: 1rem;
        }

        .attach {
            gap: 0.5rem;
            padding-inline: 0;
            text-decoration: none;
        }

        .chips {
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
            padding-top: 0.25rem;
        }

        .chip {
            position: relative;
            display: inline-flex;
            align-items: center;
            gap: 0.4375rem;
            min-height: var(--portal-touch);
            padding: 0 1rem;
            border: 1px solid var(--portal-border);
            border-radius: 999px;
            background: var(--portal-surface);
            font-size: 0.9375rem;
            font-weight: 500;
            cursor: pointer;
        }

        .chip:has(input:checked) {
            border-color: var(--vetinity-teal);
            background: var(--portal-selected-bg, #f2fbfa);
            box-shadow: inset 0 0 0 1px var(--vetinity-teal);
            font-weight: 600;
        }

        .chip:has(input:focus-visible) {
            outline: 3px solid var(--portal-focus);
            outline-offset: 2px;
        }
    `
})
export class PortalMessageNewComponent {
    private readonly session = inject(PortalSessionService);
    private readonly petsApi = inject(PortalPetsApi);
    private readonly api = inject(PortalMessagesApi);
    private readonly router = inject(Router);
    private readonly initialPetId = inject(ActivatedRoute).snapshot.queryParamMap.get('petId');
    protected readonly messaging = inject(PortalMessagingState);

    protected readonly accept = PORTAL_MESSAGE_FILE_ACCEPT;
    protected readonly textMax = PORTAL_MESSAGE_TEXT_MAX;
    protected readonly general = 'general';

    readonly draft = new PortalMessageDraft();
    readonly pets = signal<readonly PortalPet[]>([]);
    /** Hayvan kimliği ya da `general`; seçilmediyse `null`. */
    readonly topic = signal<string | null>(null);
    readonly submitted = signal(false);
    readonly sending = signal(false);
    readonly error = signal<string | null>(null);
    readonly expectation = computed(() => replyExpectation(this.messaging.status(), new Date()));

    constructor() {
        effect((onCleanup) => {
            const linkId = this.session.activeLink()?.linkId;

            untracked(() => {
                this.pets.set([]);
                this.topic.set(null);

                if (!linkId) {
                    return;
                }

                this.messaging.refresh(linkId);

                const request = this.petsApi.pets(linkId).subscribe({
                    next: (pets) => {
                        this.pets.set(pets.filter((p) => !isDeceased(p)));

                        if (this.pets().some((p) => p.petId === this.initialPetId)) {
                            this.topic.set(this.initialPetId);
                        }
                    },
                    // Hayvanlar alınamazsa genel konu yine yazılabilir.
                    error: () => undefined
                });

                onCleanup(() => request.unsubscribe());
            });
        });
    }

    send(): void {
        const linkId = this.session.activeLink()?.linkId;
        const topic = this.topic();

        this.submitted.set(true);

        if (!linkId || topic === null || this.draft.isEmpty() || this.sending()) {
            return;
        }

        this.sending.set(true);
        this.error.set(null);
        this.api.send(linkId, { petId: topic === this.general ? null : topic }, this.draft.requestId, this.draft.text(), this.draft.files()).subscribe({
            next: (detail) => void this.router.navigate(['/messages', detail.conversation.id], { replaceUrl: true }),
            error: (err: unknown) => {
                this.sending.set(false);
                this.error.set(portalErrorMessage(err, PORTAL_MESSAGE_ERRORS));
            }
        });
    }
}
