import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { OwnerResultShareKind, OwnerResultShareVm } from '@/app/entities/owner-portal/models/owner-portal.model';
import { OwnerResultShareService } from '@/app/entities/owner-portal/services/owner-portal.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { formatDateTimeDisplay } from '@/app/shared/utils/date.utils';

/** Aynı sayfada birden çok kart olabilir; etiket/alan kimlikleri kart başına tekildir. */
let nextUid = 0;
const elementIds = (n: number) => ({ title: `ownerShareTitle-${n}`, toggle: `ownerShareToggle-${n}`, note: `ownerShareNote-${n}` });

/** Sunucunun not sınırı (`OwnerResultShare.OwnerNoteMaxLength`, §15.2). */
export const OWNER_RESULT_NOTE_MAX = 1000;

const SCOPE_TEXT: Record<OwnerResultShareKind, string> = {
    lab: 'Paylaşınca hasta sahibi bu sonucu portalda görür: değerler ve referans aralığı, sonuç metni, dosyalar ve aşağıdaki not. Hekim yorumu ve iç notlar paylaşılmaz.',
    imaging: 'Paylaşınca hasta sahibi bu kaydı portalda görür: tür, tarih, dosyalar ve aşağıdaki not. Açıklama ve klinik not paylaşılmaz.'
};

/**
 * Sonucu hasta sahibiyle paylaşma kartı (ADR-031 AK-8 eki, PORTAL-012; `PORTAL_API_CONTRACT.md` §15.2). Paylaşım varsayılan kapalıdır,
 * geri alınabilir olduğu için onay penceresi yoktur: kartta anahtar, sonuç kartta yerinde yazılır. Paylaşılabilirlik (yalnız tamamlanmış
 * sonuç) ve paket kuralı sunucudadır; kart dönen `canShare` / `shareBlockedCode` ile gösterir. Kaldırma salt okunur kiracıda da açıktır.
 */
@Component({
    selector: 'app-owner-result-share-card',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, TextareaModule, ToggleSwitchModule, AppErrorStateComponent, AppStatusTagComponent],
    template: `
        <section class="card mb-0" [attr.aria-labelledby]="ids.title" data-testid="owner-result-share">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mb-1">
                <h5 [id]="ids.title" class="m-0 mr-auto">Hasta sahibiyle paylaşım</h5>
                @if (share(); as s) {
                    <app-status-tag [label]="s.isShared ? 'Portalda görünüyor' : 'Paylaşılmadı'" [severity]="s.isShared ? 'success' : 'secondary'" [icon]="s.isShared ? 'pi pi-eye' : 'pi pi-eye-slash'" />
                }
            </div>
            <p class="mt-0 mb-3 text-sm text-muted-color">{{ scopeText() }}</p>

            @if (error(); as err) {
                <app-error-state [detail]="err" (retry)="load()" />
            } @else if (share(); as s) {
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p-toggleswitch [inputId]="ids.toggle" [ngModel]="toggle()" (ngModelChange)="onToggle($event)" [disabled]="toggleDisabled()" data-testid="owner-share-toggle" />
                    <label [for]="ids.toggle" class="font-medium">Sahibiyle paylaş</label>
                    @if (s.isShared && s.sharedAtUtc) {
                        <small class="text-muted-color" data-testid="owner-share-date">Paylaşıldı: {{ fmt(s.sharedAtUtc) }}</small>
                    }
                </div>

                @if (blockedText(); as text) {
                    <p class="m-0 mt-2 inline-flex items-start gap-2 text-sm text-muted-color" data-testid="owner-share-blocked"><i class="pi pi-info-circle text-xs mt-1" aria-hidden="true"></i>{{ text }}</p>
                }

                @if (noteEditable()) {
                    <div class="flex flex-col gap-2 mt-4">
                        <label [for]="ids.note" class="text-sm font-medium">Hekim notu (sahibi görür)</label>
                        <textarea [id]="ids.note" pTextarea rows="3" [maxlength]="noteMax" [ngModel]="note()" (ngModelChange)="note.set($event)" class="w-full" data-testid="owner-share-note"></textarea>
                        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <small class="text-muted-color mr-auto">İsteğe bağlı. Hasta sahibi sonucun yanında okur; e-postaya yazılmaz. ({{ note().length }}/{{ noteMax }})</small>
                            @if (s.isShared) {
                                <button pButton type="button" size="small" class="p-button-outlined" [disabled]="!noteDirty() || saving()" (click)="saveNote()" data-testid="owner-share-save-note"><i class="pi pi-check"></i>Notu kaydet</button>
                            }
                        </div>
                    </div>
                } @else if (s.ownerNote) {
                    <h6 class="m-0 mt-4 mb-1 field-label">Hekim notu (sahibi görür)</h6>
                    <p class="m-0 whitespace-pre-wrap" data-testid="owner-share-note-text">{{ s.ownerNote }}</p>
                }

                @if (!s.ownerPortalLinked) {
                    <p class="m-0 mt-3 text-sm text-muted-color" data-testid="owner-share-unlinked">Bu hasta sahibinin portal hesabı yok: paylaşım kaydedilir, portala katılınca görür. Bildirim gitmez.</p>
                }
                @if (notice(); as n) {
                    <p class="m-0 mt-3 text-sm" [class]="n.error ? 'text-danger' : 'text-green-700 dark:text-green-400'" [attr.role]="n.error ? 'alert' : 'status'" data-testid="owner-share-notice">{{ n.text }}</p>
                }
            } @else {
                <p class="m-0 text-sm text-muted-color">Paylaşım durumu yükleniyor…</p>
            }
        </section>
    `
})
export class OwnerResultShareCardComponent {
    private readonly service = inject(OwnerResultShareService);
    private readonly ro = inject(TenantReadOnlyContextService);

    readonly kind = input.required<OwnerResultShareKind>();
    readonly resultId = input.required<string>();
    /** Sonucun durumu; değişince (sonuç girildi, iptal edildi) paylaşım durumu yeniden okunur. */
    readonly status = input<string | null>(null);
    /** Sonucun güncelleme izni (`LabResults.Update` / `Imaging.Update`). */
    readonly canUpdate = input(false);

    readonly noteMax = OWNER_RESULT_NOTE_MAX;
    readonly ids = elementIds(++nextUid);

    readonly share = signal<OwnerResultShareVm | null>(null);
    readonly error = signal<string | null>(null);
    readonly saving = signal(false);
    readonly note = signal('');
    /** Anahtarın görünen değeri; istek başarısız olursa sunucudaki değere döner. */
    readonly toggle = signal(false);
    readonly notice = signal<{ text: string; error: boolean } | null>(null);

    readonly scopeText = computed(() => SCOPE_TEXT[this.kind()]);
    readonly canOpen = computed(() => this.canUpdate() && !this.ro.mutationBlocked());
    /** Açmak paylaşılabilir sonuç ve yazma ister; kaldırmak yalnız güncelleme iznini (salt okunurda da açık). */
    readonly toggleDisabled = computed(() => {
        const s = this.share();

        return !s || this.saving() || !this.canUpdate() || (!s.isShared && (!s.canShare || this.ro.mutationBlocked()));
    });
    readonly noteEditable = computed(() => !!this.share()?.canShare && this.canOpen());
    readonly noteDirty = computed(() => (this.note().trim() || null) !== (this.share()?.ownerNote ?? null));
    readonly blockedText = computed(() => {
        const s = this.share();

        if (!s) {
            return null;
        }

        if (s.isShared && !s.canShare) {
            return 'Kayıt artık paylaşılabilir değil; portalda görünmüyor. Paylaşımı kaldırabilirsiniz.';
        }

        if (!s.isShared && s.shareBlockedCode === 'OwnerResultShares.NotFinal') {
            return this.status() === 'Cancelled' ? 'İptal edilmiş kayıt paylaşılamaz.' : 'Sonuç girilince paylaşılabilir.';
        }

        if (!s.isShared && s.shareBlockedCode === 'Subscriptions.FeatureNotInPlan') {
            return 'Hasta sahibi portalı paketinizde yok.';
        }

        if (!s.isShared && s.canShare && this.canUpdate() && this.ro.mutationBlocked()) {
            return 'Abonelik salt okunur: paylaşım açılamaz.';
        }

        return null;
    });

    readonly fmt = (utc: string) => formatDateTimeDisplay(utc);

    constructor() {
        effect(() => {
            this.kind();
            this.resultId();
            this.status();
            untracked(() => this.load());
        });
    }

    load(): void {
        this.error.set(null);
        this.notice.set(null);
        this.service.get(this.kind(), this.resultId()).subscribe({
            next: (s) => this.apply(s),
            error: (e: Error) => this.error.set(e.message)
        });
    }

    onToggle(on: boolean): void {
        this.toggle.set(on);
        const kind = this.kind();
        const id = this.resultId();
        const request = on ? this.service.share(kind, id, this.note()) : this.service.unshare(kind, id);

        this.run(request, on ? 'Paylaşıldı. Hasta sahibi sonucu portalda görür.' : 'Paylaşım kaldırıldı; sonuç portalda artık görünmüyor.');
    }

    saveNote(): void {
        this.run(this.service.share(this.kind(), this.resultId(), this.note()), 'Not kaydedildi.');
    }

    private run(request: ReturnType<OwnerResultShareService['get']>, success: string): void {
        this.saving.set(true);
        this.notice.set(null);
        request.subscribe({
            next: (s) => {
                this.apply(s);
                this.saving.set(false);
                this.notice.set({ text: success, error: false });
            },
            error: (e: Error) => {
                this.saving.set(false);
                this.notice.set({ text: e.message, error: true });
                // Anahtar sunucudaki değere döner (eşzamanlı değişiklik, paket, durum); okunamazsa son bilinen değere.
                this.toggle.set(this.share()?.isShared ?? false);
                this.service.get(this.kind(), this.resultId()).subscribe({ next: (s) => this.apply(s), error: () => undefined });
            }
        });
    }

    private apply(s: OwnerResultShareVm): void {
        this.share.set(s);
        this.toggle.set(s.isShared);
        this.note.set(s.ownerNote ?? '');
    }
}
