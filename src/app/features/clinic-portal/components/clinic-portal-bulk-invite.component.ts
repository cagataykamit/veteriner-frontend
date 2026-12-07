import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import type { BulkPortalInvitePreviewVm } from '@/app/entities/owner-portal/models/owner-portal.model';
import { ClinicPortalInvitesService } from '@/app/entities/owner-portal/services/owner-portal.service';

interface SkippedRow {
    readonly label: string;
    readonly count: number;
}

/**
 * "Müşterileri portala davet edin" (2026-12-03 kullanıcı kararı; `PORTAL_API_CONTRACT.md` §4.5): e-postası olan uygun müşteri sayısı, gönderimden
 * önce kimlerin neden atlanacağını gösteren onay ve toplu gönderim. Kim davet edilir kuralı sunucudadır (toplu davet yalnız hiç davet almamış
 * müşteriye gider; daha önce davet edilmiş ya da portala bağlanmış müşteri atlanır); bileşen yalnız sayıları ve sonucu gösterir. Bir istekte en çok `maxPerRequest` davet gider; kalan varsa
 * düğme yeni sayıyla yeniden çıkar.
 */
@Component({
    selector: 'app-clinic-portal-bulk-invite',
    standalone: true,
    imports: [ButtonModule, DialogModule, MessageModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="flex flex-col gap-2" data-testid="portal-bulk-invite">
            <span class="text-sm font-medium text-muted-color">Müşterileri portala davet edin</span>
            @if (message(); as m) {
                <p-message [severity]="m.severity" class="w-full" role="status">{{ m.text }}</p-message>
            }
            @if (error(); as err) {
                <p class="m-0 text-sm text-muted-color">
                    {{ err }}
                    <button type="button" class="p-0 border-0 bg-transparent text-primary font-medium cursor-pointer" (click)="load()">Tekrar dene</button>
                </p>
            } @else if (preview(); as p) {
                @if (p.eligibleCount > 0) {
                    <div>
                        <button pButton type="button" class="whitespace-normal text-left" [disabled]="!canWrite() || sending()" data-testid="portal-bulk-invite-open" (click)="dialogOpen.set(true)">
                            <i class="p-button-icon pi pi-send"></i>E-postası olan {{ p.eligibleCount }} müşteriye portal daveti gönder
                        </button>
                    </div>
                    <small class="text-muted-color">Toplu davet yalnız hiç davet almamış müşteriye gider; daha önce davet edilen, KVKK açık rızasını reddeden ve e-postası olmayan müşteri atlanır. Göndermeden önce özet gösterilir.</small>
                } @else {
                    <p class="m-0 text-sm text-muted-color" data-testid="portal-bulk-invite-none">Davet gönderilecek müşteri yok: e-postası olan müşterilerin hepsi daha önce davet edilmiş. Tek tek davet müşteri kartından gönderilir.</p>
                }
            } @else {
                <p class="m-0 text-sm text-muted-color">Müşteri sayıları okunuyor…</p>
            }
        </div>

        <p-dialog header="Portal daveti gönder" [modal]="true" [(visible)]="dialogOpen" [closable]="!sending()" [dismissableMask]="!sending()" [style]="{ width: 'min(34.2858rem, 95vw)' }">
            @if (preview(); as p) {
                <p class="mt-0 mb-3" data-testid="portal-bulk-invite-summary">
                    <span class="font-semibold tabular-nums">{{ sendCount(p) }}</span> müşteriye hasta sahibi portalı daveti e-postası gider. Bağlantı süreli ve tek kullanımlıktır.
                </p>
                @if (p.eligibleCount > p.maxPerRequest) {
                    <p class="mt-0 mb-3 text-sm">Bu seferde ilk {{ p.maxPerRequest }} müşteriye gider; kalan {{ p.eligibleCount - p.maxPerRequest }} müşteri için düğmeye yeniden basın.</p>
                }
                @if (skippedRows(p).length > 0) {
                    <p class="mt-0 mb-1 text-sm font-medium">Davet gitmeyecek müşteriler</p>
                    <ul class="m-0 pl-5 text-sm flex flex-col gap-0.5" data-testid="portal-bulk-invite-skipped">
                        @for (r of skippedRows(p); track r.label) {
                            <li>
                                {{ r.label }}: <span class="font-medium tabular-nums">{{ r.count }}</span>
                            </li>
                        }
                    </ul>
                }
            }
            <ng-template #footer>
                <button pButton type="button" severity="secondary" [disabled]="sending()" (click)="dialogOpen.set(false)"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="button" [disabled]="sending()" data-testid="portal-bulk-invite-send" (click)="send()">
                    <i class="p-button-icon" [class]="sending() ? 'pi pi-spin pi-spinner' : 'pi pi-send'"></i>Davetleri gönder
                </button>
            </ng-template>
        </p-dialog>
    `
})
export class ClinicPortalBulkInviteComponent {
    readonly clinicId = input.required<string>();
    readonly canWrite = input(true);
    /** Davetler gönderildi; sayfa "Bekleyen davet" sayısını yeniler. */
    readonly sent = output<void>();

    private readonly service = inject(ClinicPortalInvitesService);

    readonly preview = signal<BulkPortalInvitePreviewVm | null>(null);
    readonly error = signal<string | null>(null);
    readonly message = signal<{ text: string; severity: 'success' | 'error' } | null>(null);
    readonly dialogOpen = signal(false);
    readonly sending = signal(false);

    private loadSeq = 0;

    constructor() {
        effect(() => {
            this.clinicId();
            untracked(() => {
                this.message.set(null);
                this.load();
            });
        });
    }

    load(): void {
        const seq = ++this.loadSeq;

        this.error.set(null);
        this.preview.set(null);
        this.service.bulkPreview(this.clinicId()).subscribe({
            next: (p) => seq === this.loadSeq && this.preview.set(p),
            error: (e: unknown) => seq === this.loadSeq && this.error.set(e instanceof Error ? e.message : 'Toplu davet özeti yüklenemedi.')
        });
    }

    sendCount(p: BulkPortalInvitePreviewVm): number {
        return Math.min(p.eligibleCount, p.maxPerRequest);
    }

    skippedRows(p: BulkPortalInvitePreviewVm): SkippedRow[] {
        return [
            { label: 'Daha önce davet edilmiş', count: p.skipped.previouslyInvited },
            { label: 'KVKK açık rızasını reddetmiş', count: p.skipped.kvkkDeclined },
            { label: 'E-postası yok', count: p.skipped.emailMissing }
        ].filter((r) => r.count > 0);
    }

    send(): void {
        if (this.sending() || !this.canWrite()) {
            return;
        }

        this.sending.set(true);
        this.message.set(null);
        this.service.sendBulk(this.clinicId()).subscribe({
            next: (r) => {
                this.sending.set(false);
                this.dialogOpen.set(false);
                this.message.set({
                    severity: 'success',
                    text:
                        r.sentCount === 0
                            ? 'Davet gönderilecek müşteri kalmadı.'
                            : `${r.sentCount} müşteriye portal daveti gönderildi.` + (r.remainingCount > 0 ? ` Kalan ${r.remainingCount} müşteri için düğmeye yeniden basın.` : '')
                });
                this.sent.emit();
                this.load();
            },
            error: (e: unknown) => {
                this.sending.set(false);
                this.dialogOpen.set(false);
                this.message.set({ severity: 'error', text: e instanceof Error ? e.message : 'Toplu davet gönderilemedi.' });
                this.load();
            }
        });
    }
}
