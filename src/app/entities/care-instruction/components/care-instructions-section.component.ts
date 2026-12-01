import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, signal, type TemplateRef, untracked, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { AuthService } from '@/app/core/auth/auth.service';
import { CARE_INSTRUCTIONS_CREATE_CLAIM, CARE_INSTRUCTIONS_READ_CLAIM, CARE_INSTRUCTIONS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { CARE_INSTRUCTION_TEXT_MAX, type CareInstructionVm } from '@/app/entities/care-instruction/models/care-instruction-vm.model';
import { CareInstructionsService } from '@/app/entities/care-instruction/services/care-instructions.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { messageFromHttpError, panelHttpFailureMessage, problemCodeFromHttpError } from '@/app/shared/utils/api-error.utils';
import { AppRowActionButtonComponent } from '@/app/shared/ui/row-action-button/app-row-action-button.component';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { FormErrorSummaryComponent } from '@/app/shared/forms/form-field/form-error-summary.component';
import { FormSubmitDirective } from '@/app/shared/forms/form-field/form-submit.directive';
import { ReadOnlyReasonDirective } from '@/app/shared/ui/read-only-reason/read-only-reason.directive';
import { AiDraftFlowComponent } from '@/app/entities/ai/components/ai-draft-flow.component';
import { AiDraftTextComponent } from '@/app/entities/ai/components/ai-draft-text.component';
import { AiEntryButtonComponent } from '@/app/entities/ai/components/ai-entry-button.component';
import { AiProvenanceChipComponent } from '@/app/entities/ai/components/ai-provenance-chip.component';
import { AI_FEATURE_DISCHARGE_INSTRUCTIONS } from '@/app/entities/ai/models/ai-vm.model';
import { AiService } from '@/app/entities/ai/services/ai.service';
import { injectAiDraftFlow } from '@/app/entities/ai/services/ai-draft-flow';
import { AiPanelService } from '@/app/entities/ai/services/ai-panel.service';
import { printElement } from '@/app/shared/utils/print.utils';

const CONCURRENCY_CONFLICT_CODE = 'CareInstructions.ConcurrencyConflict';

/**
 * Yatışa bağlı hasta sahibi bakım talimatları: liste, ekleme, metin düzenleme; hasta sahibine Yazdır ve E-postayla gönder (bulgu 41).
 * Okuma izni yoksa hiçbir şey çizilmez; ekle/düzenle düğmeleri izne ve salt okunur kiracı durumuna göre gizlenir.
 * "Taslak hazırla" (AI-004, `AI_DRAFTS_API_CONTRACT.md` §7.3): yatıştan taburcu / evde bakım talimatı taslağı yan panelde; kabulde talimat oluşur.
 */
@Component({
    selector: 'app-care-instructions-section',
    standalone: true,
    imports: [CommonModule, ReactiveFormsModule, ButtonModule, DialogModule, DialogUnsavedChangesDirective, DialogFocusReturnDirective, AppLoadingStateComponent, AppEmptyStateComponent, AppErrorStateComponent, AppRowActionButtonComponent, TrDateTimePipe, FormSubmitDirective, FormErrorSummaryComponent, ReadOnlyReasonDirective, AiDraftFlowComponent, AiDraftTextComponent, AiEntryButtonComponent, AiProvenanceChipComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (canRead) {
            <div class="card" data-testid="care-instructions-section">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h5 class="mt-0 mb-0">Bakım talimatları</h5>
                    @if (canAdd()) {
                        <div class="flex flex-wrap items-center gap-2">
                            <app-ai-entry-button label="Taslak hazırla" [active]="aiPanelOpen()" (pressed)="openAiPanel()" />
                            <button pButton type="button" size="small" data-testid="care-instruction-add" (click)="openCreate()"><i class="p-button-icon pi pi-plus"></i>Talimat ekle</button>
                        </div>
                    }
                </div>
                <p class="text-sm text-muted-color mt-0 mb-3">Hasta sahibine verilecek taburcu / evde bakım talimatları; yatış notundan ayrıdır.</p>

                @if (error()) {
                    <app-error-state [detail]="error()!" (retry)="reload()" />
                } @else if (loading() && rows().length === 0) {
                    <app-loading-state message="Bakım talimatları yükleniyor…" />
                } @else if (rows().length === 0) {
                    <app-empty-state message="Bu yatış için bakım talimatı yok." />
                } @else {
                    <ul class="list-none m-0 p-0" [class.opacity-60]="loading()" [attr.aria-busy]="loading()">
                        @for (row of rows(); track row.id) {
                            <li #item class="mb-4 last:mb-0 pb-4 last:pb-0 border-b last:border-b-0 border-surface-200 dark:border-surface-700" data-testid="care-instruction-row">
                                <p class="mt-0 mb-2 whitespace-pre-wrap break-words">{{ row.text }}</p>
                                <div class="flex flex-wrap items-center gap-2 print-hidden">
                                    <span class="text-sm text-muted-color mr-auto">
                                        {{ row.createdAtUtc | trDateTime }}
                                        @if (row.updatedAtUtc) {
                                            · güncellendi {{ row.updatedAtUtc | trDateTime }}
                                        }
                                        @if (row.lastEmailedAtUtc) {
                                            <span data-testid="care-instruction-emailed"> · e-postayla gönderildi {{ row.lastEmailedAtUtc | trDateTime }}</span>
                                        }
                                        @for (p of row.aiProvenance ?? []; track p.draftId) {
                                            <app-ai-provenance-chip [edited]="p.edited" [acceptedByName]="p.acceptedByName" [acceptedAtUtc]="p.acceptedAtUtc" />
                                        }
                                    </span>
                                    <button pButton type="button" size="small" class="p-button-text p-button-secondary" (click)="print(item)" data-testid="care-instruction-print"><i class="pi pi-print"></i>Yazdır</button>
                                    <button
                                        pButton
                                        type="button"
                                        size="small"
                                        class="p-button-text p-button-secondary"
                                        [disabled]="ro.mutationBlocked() || sendingEmailId() !== null"
                                        appReadOnlyReason
                                        (click)="sendEmail(row)"
                                        data-testid="care-instruction-email"
                                    >
                                        <i class="pi" [class]="sendingEmailId() === row.id ? 'pi-spin pi-spinner' : 'pi-envelope'"></i>E-postayla gönder
                                    </button>
                                    @if (canEdit()) {
                                        <app-row-action-button action="edit" testId="care-instruction-edit" (pressed)="openEdit(row)" />
                                    }
                                </div>
                                @if (emailNotice(); as n) {
                                    @if (n.id === row.id) {
                                        <p class="text-sm mt-2 mb-0 print-hidden" [class.text-danger]="n.error" [class.text-muted-color]="!n.error" role="status" data-testid="care-instruction-email-notice">{{ n.text }}</p>
                                    }
                                }
                            </li>
                        }
                    </ul>
                }
            </div>

            <p-dialog [appUnsavedChanges]="form.dirty" [header]="editing() ? 'Bakım talimatını düzenle' : 'Bakım talimatı ekle'" [modal]="true" [(visible)]="dialogVisible" [style]="{ width: 'min(36rem, 95vw)' }" [draggable]="false" [closable]="!submitting()">
                <form appFormSubmit [formGroup]="form" (ngSubmit)="onSubmit()">
                    <app-form-error-summary />
                    <label for="careInstructionText" class="block text-sm font-medium text-muted-color mb-2">Talimat metni *</label>
                    <textarea id="careInstructionText" rows="8" [attr.maxlength]="textMax" class="w-full p-inputtext p-component" formControlName="text"></textarea>
                    <div class="flex justify-between gap-2">
                        @if (form.controls.text.invalid && form.controls.text.touched) {
                            <small class="text-danger">Talimat metni zorunludur (en çok {{ textMax }} karakter).</small>
                        } @else {
                            <span></span>
                        }
                        <small class="text-muted-color">{{ form.controls.text.value.length }} / {{ textMax }}</small>
                    </div>

                    @if (conflict()) {
                        <div class="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 mt-4" role="alert" data-testid="care-instruction-conflict">
                            <p class="text-amber-800 dark:text-amber-200 m-0 font-medium">{{ submitError() }}</p>
                            <div class="mt-3">
                                <button pButton type="button" severity="secondary" size="small" (click)="discardAndReload()"><i class="p-button-icon pi pi-refresh"></i>Yazdıklarımı atıp güncel kaydı yükle</button>
                            </div>
                        </div>
                    } @else if (submitError()) {
                        <p class="text-danger mt-4 mb-0" role="alert">{{ submitError() }}</p>
                    }

                    <div class="flex flex-wrap justify-end gap-2 mt-4">
                        <button pButton type="button" severity="secondary" (click)="dialogVisible.set(false)" [disabled]="submitting()">Vazgeç</button>
                        <button pButton type="submit" [disabled]="ro.mutationBlocked() || submitting()" appReadOnlyReason><i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
                    </div>
                </form>
            </p-dialog>

            <ng-template #aiTpl>
                <app-ai-draft-flow
                    [flow]="aiFlow"
                    hint="Yatış kaydından (neden, notlar, taburcu notu ve bağlı muayenenin reçeteleri) hasta sahibine verilecek bir taburcu / evde bakım talimatı taslağı hazırlanır. İsterseniz eklenmesini istediklerinizi yazın."
                    noteLabel="Eklenecekler (isteğe bağlı)"
                    [noteMax]="2000"
                    [noteRows]="4"
                    loadingText="Talimat hazırlanıyor…"
                    noticeText="Yatış ve muayene kayıtlarına dayanır; kayıtta olmayan ilaç, doz ya da tanı eklemez. Hasta sahibine vermeden önce okuyun."
                    (accept)="acceptAiDraft()"
                >
                    @if (aiFlow.draft()) {
                        <app-ai-draft-text label="Talimat" [text]="aiDraftText()" [maxLength]="textMax" />
                    }
                </app-ai-draft-flow>
            </ng-template>
        }
    `
})
export class CareInstructionsSectionComponent {
    readonly hospitalizationId = input.required<string>();
    readonly petId = input.required<string>();

    private readonly careInstructionsService = inject(CareInstructionsService);
    private readonly auth = inject(AuthService);
    private readonly fb = inject(FormBuilder);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly canRead = this.auth.hasOperationClaim(CARE_INSTRUCTIONS_READ_CLAIM);
    private readonly canCreate = this.auth.hasOperationClaim(CARE_INSTRUCTIONS_CREATE_CLAIM);
    private readonly canUpdate = this.auth.hasOperationClaim(CARE_INSTRUCTIONS_UPDATE_CLAIM);
    readonly canAdd = computed(() => this.canCreate && !this.ro.mutationBlocked());
    readonly canEdit = computed(() => this.canUpdate && !this.ro.mutationBlocked());

    protected readonly textMax = CARE_INSTRUCTION_TEXT_MAX;

    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly rows = signal<CareInstructionVm[]>([]);

    readonly dialogVisible = signal(false);
    readonly editing = signal<CareInstructionVm | null>(null);
    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    readonly conflict = signal(false);
    readonly sendingEmailId = signal<string | null>(null);
    readonly emailNotice = signal<{ id: string; text: string; error: boolean } | null>(null);

    readonly form = this.fb.nonNullable.group({
        text: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(CARE_INSTRUCTION_TEXT_MAX)]]
    });

    private readonly ai = inject(AiService);
    private readonly aiPanel = inject(AiPanelService);
    /** AI-004 taslağı: yatıştan üretilir, kabulde talimat yatışa bağlanır. */
    readonly aiFlow = injectAiDraftFlow({
        feature: AI_FEATURE_DISCHARGE_INSTRUCTIONS,
        target: () => ({ type: 'Hospitalization', id: this.hospitalizationId() }),
        generate: (note) => this.ai.draftCareInstruction({ hospitalizationId: this.hospitalizationId() }, note)
    });
    private readonly aiTemplate = viewChild<TemplateRef<unknown>>('aiTpl');
    private readonly aiDraftEditor = viewChild(AiDraftTextComponent);
    protected readonly aiDraftText = computed(() => {
        const text = this.aiFlow.draft()?.content?.['text'];

        return typeof text === 'string' ? text : '';
    });
    protected readonly aiPanelOpen = computed(() => {
        const c = this.aiPanel.content();

        return c?.kind === 'custom' && c.owner === this;
    });

    constructor() {
        effect(() => {
            this.hospitalizationId();

            if (this.canRead) {
                untracked(() => this.reload());
            }
        });
        inject(DestroyRef).onDestroy(() => this.aiPanel.closeFor(this));
    }

    openAiPanel(): void {
        const template = this.aiTemplate();

        if (template) {
            this.aiPanel.openCustom({ title: 'Taburcu talimatı', template, owner: this });
            this.aiFlow.resumePending();
        }
    }

    /** Kabul: bakım talimatı oluşur (düzenlendiyse düzenlenmiş metinle); sonra mevcut "Düzenle" ile düzeltilebilir, iz kalır. */
    acceptAiDraft(): void {
        const edited = this.aiDraftEditor()?.editedText() ?? null;

        this.aiFlow.accept(edited !== null ? { text: edited } : undefined, () => {
            this.aiPanel.closeFor(this);
            this.aiPanel.notify('Bakım talimatı kaydedildi.');
            this.reload();
        });
    }

    reload(): void {
        this.loading.set(true);
        this.error.set(null);
        this.careInstructionsService.getCareInstructions({ hospitalizationId: this.hospitalizationId() }).subscribe({
            next: (rows) => {
                this.rows.set(rows);
                this.loading.set(false);
            },
            error: (e: Error) => {
                this.error.set(panelHttpFailureMessage(e, 'Bakım talimatları yüklenemedi.'));
                this.loading.set(false);
            }
        });
    }

    openCreate(): void {
        this.openDialog(null);
    }

    openEdit(row: CareInstructionVm): void {
        this.openDialog(row);
    }

    onSubmit(): void {
        if (this.submitting() || this.ro.mutationBlocked()) {
            return;
        }

        if (this.form.invalid) {
            this.form.markAllAsTouched();

            return;
        }

        const text = this.form.controls.text.value;
        const target = this.editing();

        this.submitError.set(null);
        this.conflict.set(false);
        this.submitting.set(true);
        const request$ = target ? this.careInstructionsService.updateCareInstruction(target.id, text, target.rowVersion) : this.careInstructionsService.createCareInstruction({ petId: this.petId(), hospitalizationId: this.hospitalizationId(), text });

        request$.subscribe({
            next: () => {
                this.submitting.set(false);
                this.dialogVisible.set(false);
                this.reload();
            },
            error: (e: unknown) => {
                this.submitting.set(false);

                if (e instanceof HttpErrorResponse) {
                    this.conflict.set(e.status === 409 && problemCodeFromHttpError(e) === CONCURRENCY_CONFLICT_CODE);
                    this.submitError.set(messageFromHttpError(e, 'Bakım talimatı kaydedilemedi.'));

                    return;
                }

                this.submitError.set(e instanceof Error ? e.message : 'Bakım talimatı kaydedilemedi.');
            }
        });
    }

    print(el: HTMLElement): void {
        printElement(el);
    }

    /** Hasta sahibinin kayıtlı e-postasına gönderir; sonuç (maskeli adres ya da e-posta yok) satırın altında yazar. */
    sendEmail(row: CareInstructionVm): void {
        if (this.sendingEmailId() !== null || this.ro.mutationBlocked()) {
            return;
        }

        this.sendingEmailId.set(row.id);
        this.emailNotice.set(null);
        this.careInstructionsService.sendCareInstructionEmail(row.id).subscribe({
            next: (r) => {
                this.sendingEmailId.set(null);
                this.emailNotice.set({ id: row.id, text: `Talimat ${r.maskedEmail} adresine gönderildi.`, error: false });
                this.rows.update((rows) => rows.map((x) => (x.id === row.id ? { ...x, lastEmailedAtUtc: r.sentAtUtc } : x)));
            },
            error: (e: unknown) => {
                this.sendingEmailId.set(null);
                this.emailNotice.set({ id: row.id, text: panelHttpFailureMessage(e, 'Bakım talimatı e-postayla gönderilemedi.'), error: true });
            }
        });
    }

    /** Çakışmada yazılan metin atılır, güncel kayıtlar yüklenir. */
    discardAndReload(): void {
        this.dialogVisible.set(false);
        this.reload();
    }

    private openDialog(row: CareInstructionVm | null): void {
        this.editing.set(row);
        this.form.reset({ text: row?.text ?? '' });
        this.submitError.set(null);
        this.conflict.set(false);
        this.dialogVisible.set(true);
    }
}
