import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { AuthService } from '@/app/core/auth/auth.service';
import { OWNER_PORTAL_MANAGE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import type { ClientAnonymizationPreviewVm, DeleteBlockedVm } from '@/app/entities/record-deletion/models/record-deletion.model';
import { RecordDeletionService } from '@/app/entities/record-deletion/services/record-deletion.service';
import { type DeleteBlockItem, deleteBlockReasonItems } from '@/app/entities/record-deletion/utils/record-deletion-block.utils';
import { RecordDeletionError } from '@/app/entities/record-deletion/utils/record-deletion-error.utils';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';

/** Talep yanıtının hazır metni (ADR-055 K5): saklanan kayıtlar ve gerekçesi; kullanıcı düzenler. */
export const ANONYMIZATION_RESPONSE_TEMPLATE =
    'Kişisel verileriniz (ad, iletişim, adres, fatura bilgileri) ve hayvanlarınızın kimlik numaraları anonimleştirildi. ' +
    'Yasal saklama yükümlülüğü bulunan muayene, aşı, reçete kayıtları ile ödeme ve fatura belgeleri kişisel bilgileriniz olmadan saklanmaya devam eder.';

/** Ad karşılaştırması sunucudakiyle aynı mantıkta: Türkçe küçük harf, fazla boşluk yok (kesin kontrol sunucuda). */
function nameKey(value: string): string {
    return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
}

/**
 * KVKK silme talebi için müşteri ve hayvanlarının anonimleştirilmesi (ADR-055; `CLIENT_ANONYMIZATION_API_CONTRACT.md`). Onay iki adımlıdır:
 * 1) önizleme — neyin silinip neyin saklandığı, açık işler ve açık talepler; 2) onay — kullanıcı müşterinin adını yazar. Açık talep
 * seçilirse aynı işlemde tamamlanır ve yanıt hasta sahibine gider (`OwnerPortal.Manage` gerekir). Yetki (`Clients.Anonymize`) çağıranda.
 */
@Component({
    selector: 'app-client-anonymize-dialog',
    standalone: true,
    imports: [FormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, TextareaModule, DialogFocusReturnDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog header="KVKK: müşteriyi anonimleştir" [modal]="true" [dismissableMask]="!submitting()" [closable]="!submitting()" [style]="{ width: 'min(42.8572rem, 95vw)' }" [(visible)]="visible">
            @if (loading()) {
                <p class="m-0 text-sm text-muted-color"><i class="pi pi-spin pi-spinner mr-1" aria-hidden="true"></i>Önizleme hazırlanıyor…</p>
            } @else if (loadError(); as msg) {
                <p class="m-0 text-danger" role="alert">{{ msg }}</p>
            } @else if (preview(); as p) {
                @if (step() === 1) {
                    <p class="mt-0 mb-3 text-sm" data-testid="anonymize-step-1">
                        <span class="font-semibold">{{ p.fullName }}</span> ve {{ p.petCount }} hayvanının kişisel verileri <strong>geri alınamaz</strong> biçimde anonimleştirilecek.
                    </p>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div class="rounded-border border border-surface-200 dark:border-surface-700 p-3">
                            <p class="m-0 mb-1 font-semibold">Silinir ya da anonimleşir</p>
                            <ul class="m-0 pl-5 list-disc space-y-1 text-muted-color">
                                <li>Ad soyad "Anonim müşteri" olur; telefon, e-posta, adres, not ve fatura bilgileri silinir.</li>
                                <li>Hayvan adları "Anonim hasta" olur; mikroçip, karne/küpe, protokol ve HBS numaraları silinir.</li>
                                <li>Portal erişimi kapanır ({{ p.activePortalLinkCount }} bağ); davet, randevu talebi ve hatırlatma kayıtlarındaki iletişim bilgisi silinir.</li>
                            </ul>
                        </div>
                        <div class="rounded-border border border-surface-200 dark:border-surface-700 p-3">
                            <p class="m-0 mb-1 font-semibold">Saklanır</p>
                            <ul class="m-0 pl-5 list-disc space-y-1 text-muted-color">
                                <li>{{ p.clinicalRecordCount }} klinik kayıt (muayene, aşı, tedavi, reçete, lab, görüntüleme, yatış).</li>
                                <li>{{ p.financialRecordCount }} ücret ve ödeme kaydı; {{ p.eDocumentCount }} e-belge olduğu gibi.</li>
                                <li>KVKK rıza kaydı ve talep kayıtları.</li>
                            </ul>
                        </div>
                    </div>
                    <p class="mt-3 mb-0 text-sm text-muted-color">Serbest metinli klinik notlarda sahibin adı geçiyorsa ek notla düzeltin; bu alanlar otomatik taranmaz.</p>
                    @if (blockItems(); as items) {
                        <div class="mt-3 rounded-border border border-red-200 bg-red-50 p-3 text-sm dark:border-red-800 dark:bg-red-900/20" role="alert" data-testid="anonymize-blocked">
                            <p class="m-0 mb-2 font-semibold text-red-700 dark:text-red-300">Müşteri şu an anonimleştirilemez:</p>
                            <ul class="m-0 pl-5 list-disc space-y-1.5">
                                @for (item of items; track item.reason) {
                                    <li>
                                        {{ item.text }}
                                        <a [routerLink]="item.link.route" [queryParams]="item.link.queryParams" class="text-primary font-medium no-underline whitespace-nowrap" (click)="visible.set(false)">{{ item.link.label }} →</a>
                                    </li>
                                }
                            </ul>
                        </div>
                    }
                    @if (p.openDataRequests.length && canCompleteRequest) {
                        <fieldset class="mt-3 border-0 p-0 m-0 text-sm" data-testid="anonymize-requests">
                            <legend class="font-semibold mb-1">Açık KVKK talebi</legend>
                            @for (r of p.openDataRequests; track r.id) {
                                <label class="flex items-center gap-2 mb-1">
                                    <input type="radio" name="anonymize-request" [value]="r.id" [ngModel]="requestId()" (ngModelChange)="requestId.set($event)" />
                                    {{ r.type === 'Erasure' ? 'Silme talebi' : 'Veri talebi' }} · son gün {{ due(r.dueAtUtc) }} — aynı işlemde tamamlansın
                                </label>
                            }
                            <label class="flex items-center gap-2">
                                <input type="radio" name="anonymize-request" [value]="null" [ngModel]="requestId()" (ngModelChange)="requestId.set($event)" />Talep kapatılmasın
                            </label>
                            @if (requestId()) {
                                <label for="anonymize-note" class="block font-medium mt-2 mb-1">Hasta sahibine gidecek yanıt</label>
                                <textarea id="anonymize-note" pTextarea class="w-full" rows="4" maxlength="2000" [ngModel]="responseNote()" (ngModelChange)="responseNote.set($event)"></textarea>
                            }
                        </fieldset>
                    }
                } @else {
                    <p class="mt-0 mb-2 text-sm" data-testid="anonymize-step-2">Onaylamak için müşterinin adını kartta göründüğü gibi yazın: <span class="font-semibold">{{ p.fullName }}</span></p>
                    <input pInputText class="w-full" autocomplete="off" aria-label="Müşterinin adı" [ngModel]="confirmation()" (ngModelChange)="confirmation.set($event)" data-testid="anonymize-confirm-name" />
                }
                @if (submitError(); as msg) {
                    <p class="text-danger mt-3 mb-0" role="alert" data-testid="anonymize-error">{{ msg }}</p>
                }
            }
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="step() === 2 ? step.set(1) : visible.set(false)" [disabled]="submitting()">
                    <i class="p-button-icon pi" [class.pi-arrow-left]="step() === 2" [class.pi-times]="step() === 1"></i>{{ step() === 2 ? 'Geri' : 'Vazgeç' }}
                </button>
                @if (step() === 1) {
                    <button pButton type="button" [disabled]="!canContinue()" (click)="step.set(2)" data-testid="anonymize-next"><i class="p-button-icon pi pi-arrow-right"></i>Devam</button>
                } @else {
                    <button pButton type="button" severity="danger" [disabled]="submitting() || !nameMatches()" (click)="submit()" data-testid="anonymize-submit">
                        <i class="p-button-icon" [class]="submitting() ? 'pi pi-spin pi-spinner' : 'pi pi-eye-slash'"></i>Anonimleştir
                    </button>
                }
            </ng-template>
        </p-dialog>
    `
})
export class ClientAnonymizeDialogComponent {
    readonly visible = model(false);
    readonly clientId = input.required<string>();
    /** Açılışta seçili gelecek talep (gelen kutusu ya da silme penceresi). */
    readonly dataRequestId = input<string | null>(null);
    readonly anonymized = output<void>();

    private readonly deletion = inject(RecordDeletionService);
    private readonly destroyRef = inject(DestroyRef);
    /** Talep kapatmak gelen kutusu yetkisidir (sunucu da arar). */
    readonly canCompleteRequest = inject(AuthService).hasOperationClaim(OWNER_PORTAL_MANAGE_CLAIM);

    readonly step = signal<1 | 2>(1);
    readonly loading = signal(false);
    readonly loadError = signal<string | null>(null);
    readonly preview = signal<ClientAnonymizationPreviewVm | null>(null);
    readonly requestId = signal<string | null>(null);
    readonly responseNote = signal(ANONYMIZATION_RESPONSE_TEMPLATE);
    readonly confirmation = signal('');
    readonly submitting = signal(false);
    readonly submitError = signal<string | null>(null);
    private readonly blocked = signal<DeleteBlockedVm | null>(null);

    readonly blockItems = computed<DeleteBlockItem[] | null>(() => {
        const blocked = this.blocked() ?? this.preview()?.blocked ?? null;

        return blocked?.reasons.length ? deleteBlockReasonItems(blocked, { kind: 'client', clientId: this.clientId(), petId: null }) : null;
    });

    readonly canContinue = computed(() => {
        const p = this.preview();

        return !!p && p.canAnonymize && !this.blockItems() && (!this.requestId() || !!this.responseNote().trim());
    });

    readonly nameMatches = computed(() => {
        const p = this.preview();

        return !!p && nameKey(this.confirmation()) === nameKey(p.fullName);
    });

    constructor() {
        effect(() => {
            if (this.visible()) {
                untracked(() => this.open());
            }
        });
    }

    due(utc: string): string {
        return new Date(utc).toLocaleDateString('tr-TR');
    }

    submit(): void {
        const p = this.preview();

        if (!p || this.submitting() || !this.nameMatches()) {
            return;
        }

        const requestId = this.canCompleteRequest ? this.requestId() : null;

        this.submitting.set(true);
        this.submitError.set(null);
        this.deletion
            .anonymize(this.clientId(), {
                confirmationName: this.confirmation(),
                rowVersion: p.rowVersion,
                ...(requestId ? { dataRequestId: requestId, responseNote: this.responseNote().trim() } : {})
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.submitting.set(false);
                    this.visible.set(false);
                    this.anonymized.emit();
                },
                error: (e: unknown) => {
                    this.submitting.set(false);

                    if (e instanceof RecordDeletionError && e.blocked) {
                        this.blocked.set(e.blocked);
                        this.step.set(1);
                    }

                    this.submitError.set(e instanceof Error ? e.message : 'Müşteri anonimleştirilemedi.');
                }
            });
    }

    private open(): void {
        this.step.set(1);
        this.confirmation.set('');
        this.submitError.set(null);
        this.blocked.set(null);
        this.responseNote.set(ANONYMIZATION_RESPONSE_TEMPLATE);
        this.loading.set(true);
        this.loadError.set(null);
        this.deletion
            .anonymizationPreview(this.clientId())
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (p) => {
                    this.loading.set(false);
                    this.preview.set(p);
                    const wanted = this.dataRequestId();
                    const erasure = p.openDataRequests.find((r) => r.id === wanted) ?? p.openDataRequests.find((r) => r.type === 'Erasure');

                    this.requestId.set(this.canCompleteRequest ? (erasure?.id ?? null) : null);
                },
                error: (e: unknown) => {
                    this.loading.set(false);
                    this.loadError.set(e instanceof Error ? e.message : 'Önizleme yüklenemedi.');
                }
            });
    }
}
