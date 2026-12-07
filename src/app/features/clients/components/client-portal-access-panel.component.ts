import { Component, computed, effect, ElementRef, inject, input, output, signal, untracked, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import type { Observable } from 'rxjs';
import type { ClientPortalAccessDto } from '@/app/entities/client/models/client-portal-access-api.model';
import type { ClientDetailVm } from '@/app/entities/client/models/client-vm.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { clientPortalChipLabel, clientPortalClosedLabels, clientPortalLastInviteNote, clientPortalState } from '@/app/features/clients/utils/client-portal-access.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { ownerPortalProblemUserMessageByCode, PLAN_FEATURE_NOT_IN_PLAN_CODE } from '@/app/features/clients/utils/owner-portal-error.utils';
import { AppPlanUpgradeNoticeComponent } from '@/app/entities/subscription/components/app-plan-upgrade-notice.component';
import { formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { flashHighlight, revealSection } from '@/app/shared/utils/reveal-section.utils';

/** Eylem satırı: "Belgeler ve rıza" kartındaki "Rıza durumunu işaretle" düğmesiyle aynı sınıflar (renk ayrı verilir). */
const ACTION_BASE =
    'inline-flex items-center gap-2 py-1.5 p-0 border-0 bg-transparent font-medium text-left cursor-pointer rounded-sm disabled:text-muted-color disabled:cursor-not-allowed touch:min-h-(--touch-target)';

/**
 * Müşteri kartı "Portal erişimi" (ADR-031 K3, `PORTAL_API_CONTRACT.md` §4): bağ/davet durumu, davet gönder, daveti iptal et, erişimi kapat.
 * Bölüm davet yetkisi (`OwnerPortal.Invite` ya da `OwnerPortal.Manage`) olana çizilir (sayfa denetler); iptal ve erişimi kapatma
 * yalnız `OwnerPortal.Manage` ile (`canManage`, 2026-12-03).
 * Salt okunur kiracıda yalnız davet gönderme kapalıdır; iptal ve erişimi kapatma sunucuda da açıktır (KVKK güvenli taraf, §4.3–4.4).
 * Müşteri kaydı değişince (ör. KVKK Ret) durum yeniden okunur; davet uygunluğu sunucudadır (`canInvite`).
 * Bekleyen davette davet bilgisi WhatsApp'ta açılabilir (§13.2); gönderimi personel yapar.
 * Paket portalı içermiyorsa (TIER-001) davet yerine "üst pakete geç" çıkar; mevcut bağ ve davet yönetilebilir kalır.
 * Kimlik kartındaki portal etiketi sayfayı bu karta getirir (`reveal`, 2026-12-03).
 */
@Component({
    selector: 'app-client-portal-access-panel',
    standalone: true,
    imports: [ConfirmDialogModule, AppErrorStateComponent, AppPlanUpgradeNoticeComponent, TrDateTimePipe],
    providers: [ConfirmationService],
    /** Boşluğu ve genişliği sayfadaki ızgara verir (öğeye `col-span-*` yazılır); kart kendi kenar boşluğu taşımaz, satırla eşit yüksekliktedir. */
    host: { class: 'block' },
    changeDetection: ChangeDetectionStrategy.OnPush,
    styles: `
        .portal-facts {
            display: grid;
            grid-template-columns: max-content minmax(0, 1fr);
            column-gap: 0.75rem;
            row-gap: 0.25rem;
            margin: 0.5rem 0 0;
        }
        .portal-facts:empty {
            display: none;
        }
        .portal-facts dt {
            color: var(--p-text-muted-color);
        }
        .portal-facts dd {
            margin: 0;
        }
    `,
    template: `
        <p-confirmdialog key="client-portal" [style]="{ width: 'min(32.1429rem, 95vw)' }" />
        <!--
            Yazı ölçüsü yanındaki "Belgeler ve rıza" kartıyla aynı (2026-12-03): gövde boyu; eylemler o kartın bağlantı satırları gibi alt alta.
            Durum bilgisi tek uzun satır değil, etiket–değer satırları.
        -->
        <section #section class="card mb-0 h-full" aria-labelledby="client-portal-title" data-testid="client-portal">
            <h5 id="client-portal-title" class="mt-0 mb-2">Portal erişimi</h5>
            @if (loadError(); as err) {
                <app-error-state [detail]="err" (retry)="load()" />
            } @else if (access(); as a) {
                <div data-testid="client-portal-status">
                    @switch (state()?.kind) {
                        @case ('linked') {
                            <p class="m-0 font-medium text-green-700 dark:text-green-400"><i class="pi pi-check-circle text-sm mr-2" aria-hidden="true"></i>Portal erişimi açık</p>
                            <dl class="portal-facts">
                                <dt>Bağlanma:</dt>
                                <dd>{{ linked()!.linkedAtUtc | trDateTime }}</dd>
                                @if (linked()!.accountEmail; as email) {
                                    <dt>Hesap:</dt>
                                    <dd class="break-all">{{ email }}</dd>
                                }
                                @if (linked()!.clinicName; as clinic) {
                                    <dt>Klinik:</dt>
                                    <dd>{{ clinic }}</dd>
                                }
                            </dl>
                        }
                        @case ('pending') {
                            <p class="m-0 font-medium text-amber-800 dark:text-amber-300"><i class="pi pi-clock text-sm mr-2" aria-hidden="true"></i>Davet bekliyor</p>
                            <dl class="portal-facts">
                                <dt>E-posta:</dt>
                                <dd class="break-all">{{ pending()!.email }}</dd>
                                <dt>Gönderim:</dt>
                                <dd>{{ pending()!.createdAtUtc | trDateTime }}</dd>
                                <dt>Son geçerlilik:</dt>
                                <dd>{{ pending()!.expiresAtUtc | trDateTime }}</dd>
                            </dl>
                        }
                        @case ('closed') {
                            <p class="m-0 font-medium"><i class="pi pi-ban text-sm mr-2" aria-hidden="true"></i>{{ closedLabels()!.title }}</p>
                            <dl class="portal-facts">
                                @if (closed()!.closedAtUtc; as at) {
                                    <dt class="first-letter:uppercase">{{ closedLabels()!.dateLabel }}:</dt>
                                    <dd>{{ at | trDateTime }}</dd>
                                }
                            </dl>
                            <p class="m-0 mt-1 text-muted-color">Müşteri yeniden davet edilebilir.</p>
                        }
                        @default {
                            <p class="m-0 font-medium">Davet gönderilmedi</p>
                            @if (lastInviteNote(); as note) {
                                <p class="m-0 mt-1 text-muted-color first-letter:uppercase">{{ note }}</p>
                            }
                        }
                    }
                </div>

                <ul class="list-none m-0 mt-2 p-0 flex flex-col items-start">
                    @if (state()?.kind !== 'linked' && !planLocked() && !entryClosed()) {
                        <li>
                            <button #inviteButton type="button" [class]="actionClass" [disabled]="!a.canInvite || ro.mutationBlocked() || busy()" data-testid="client-portal-invite" (click)="sendInvite()">
                                <i class="text-sm" [class]="busy() === 'invite' ? 'pi pi-spin pi-spinner' : ro.mutationBlocked() ? 'pi pi-lock' : 'pi pi-send'" aria-hidden="true"></i>{{ inviteLabel() }}
                            </button>
                        </li>
                    }
                    @if (pending(); as inv) {
                        @if (!planLocked()) {
                            <li>
                                <button
                                    type="button"
                                    [class]="actionClass"
                                    [disabled]="!!busy()"
                                    data-testid="client-portal-whatsapp"
                                    title="Davet bilgisi metni WhatsApp'ta açılır; mesajı siz gönderirsiniz. Davet bağlantısı yalnız e-postayla gider."
                                    (click)="openWhatsAppInvite()"
                                >
                                    <i class="text-sm" [class]="busy() === 'whatsapp' ? 'pi pi-spin pi-spinner' : 'pi pi-whatsapp'" aria-hidden="true"></i>Davet bilgisini WhatsApp'ta aç
                                </button>
                            </li>
                        }
                        @if (canManage()) {
                            <li>
                                <button type="button" [class]="dangerActionClass" [disabled]="!!busy()" data-testid="client-portal-revoke" (click)="confirmRevoke()">
                                    <i class="text-sm" [class]="busy() === 'revoke' ? 'pi pi-spin pi-spinner' : 'pi pi-times'" aria-hidden="true"></i>Daveti iptal et
                                </button>
                            </li>
                        }
                    }
                    @if (linked() && canManage()) {
                        <li>
                            <button type="button" [class]="dangerActionClass" [disabled]="!!busy()" data-testid="client-portal-close" (click)="confirmClose()">
                                <i class="text-sm" [class]="busy() === 'close' ? 'pi pi-spin pi-spinner' : 'pi pi-ban'" aria-hidden="true"></i>Erişimi kapat
                            </button>
                        </li>
                    }
                </ul>
                @if (planLocked() && !linked()) {
                    <app-plan-upgrade-notice class="block mt-2" feature="OwnerPortal" detail="Hasta sahipleri portalda hayvanlarını, randevularını, aşılarını ve bakiyelerini görür; randevu talebi gönderir." />
                } @else if (inviteBlockedReason(); as reason) {
                    <p class="m-0 mt-1 text-muted-color" role="note" data-testid="client-portal-invite-blocked"><i class="pi pi-info-circle text-sm mr-2" aria-hidden="true"></i>{{ reason }}</p>
                }
            } @else {
                <p class="m-0 text-muted-color">Yükleniyor…</p>
            }
        </section>
    `
})
export class ClientPortalAccessPanelComponent {
    readonly client = input.required<ClientDetailVm>();
    /** Yeni davet kapalı (silinen müşteri, ADR-054 K3/K9): davet düğmesi çizilmez; durum ve kapatma eylemleri kalır. */
    readonly entryClosed = input(false);
    /** Daveti iptal etme ve erişimi kapatma (`OwnerPortal.Manage`, yönetici düzeyi); yoksa yalnız durum ve davet. */
    readonly canManage = input(false);
    /** Kimlik kartı rozeti için kısa durum etiketi; durum okunamadıysa `null`. */
    readonly chipLabelChange = output<string | null>();

    private readonly clientsService = inject(ClientsService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly messages = inject(MessageService);
    private readonly router = inject(Router);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly access = signal<ClientPortalAccessDto | null>(null);
    readonly loadError = signal<string | null>(null);
    readonly busy = signal<'invite' | 'revoke' | 'close' | 'whatsapp' | null>(null);

    readonly state = computed(() => {
        const a = this.access();

        return a ? clientPortalState(a) : null;
    });
    readonly linked = computed(() => {
        const s = this.state();

        return s?.kind === 'linked' ? s.link : null;
    });
    readonly pending = computed(() => {
        const s = this.state();

        return s?.kind === 'pending' ? s.invite : null;
    });
    readonly closed = computed(() => {
        const s = this.state();

        return s?.kind === 'closed' ? s.link : null;
    });
    readonly closedLabels = computed(() => {
        const link = this.closed();

        return link ? clientPortalClosedLabels(link) : null;
    });
    readonly lastInviteNote = computed(() => {
        const s = this.state();

        return s?.kind === 'none' ? clientPortalLastInviteNote(s.lastInvite) : null;
    });
    readonly inviteLabel = computed(() => {
        const base = this.pending() ? 'Yeni davet gönder' : 'Portal daveti gönder';

        return this.ro.mutationBlocked() ? `${base} (salt okunur)` : base;
    });
    readonly planLocked = computed(() => this.access()?.inviteBlockedCode === PLAN_FEATURE_NOT_IN_PLAN_CODE);
    /** Bağ aktifken düğme yoktur; nedeni yalnız davet gönderilebilecek durumlarda yazılır. */
    readonly inviteBlockedReason = computed(() => {
        const a = this.access();

        if (!a || a.canInvite || this.linked()) {
            return null;
        }

        return ownerPortalProblemUserMessageByCode(a.inviteBlockedCode) ?? 'Portal daveti bu müşteriye şu an gönderilemez.';
    });

    readonly formatDt = (v: string | null) => formatUtcIsoAsLocalDateTimeDisplay(v);

    /** "Belgeler ve rıza" kartındaki eylem satırıyla aynı görünüm. */
    protected readonly actionClass = `${ACTION_BASE} text-primary`;
    protected readonly dangerActionClass = `${ACTION_BASE} text-red-600 dark:text-red-400`;

    private readonly section = viewChild.required<ElementRef<HTMLElement>>('section');
    private readonly inviteButton = viewChild<ElementRef<HTMLButtonElement>>('inviteButton');

    /** Müşteri kaydı her değiştiğinde (kimlik veya `rowVersion`, ör. KVKK Ret) durum yeniden okunur. */
    private readonly reloadKey = computed(() => `${this.client().id}|${this.client().rowVersion}`);

    constructor() {
        effect(() => {
            this.reloadKey();
            untracked(() => this.load());
        });
        effect(() => {
            const s = this.state();

            this.chipLabelChange.emit(s ? clientPortalChipLabel(s.kind) : null);
        });
    }

    /**
     * Kimlik kartındaki "Portal: …" etiketinden gelinir (2026-12-03): kart görünür alana kayar ve kısa süre vurgulanır. Davet
     * gönderilebiliyorsa odak ve vurgu "Portal daveti gönder" / "Yeni davet gönder" düğmesine geçer; kural ve neden metni kartta kalır.
     */
    reveal(): void {
        const button = this.inviteButton()?.nativeElement;
        const invitable = !!button && !button.disabled;

        revealSection(this.section().nativeElement, invitable ? button : null);

        if (invitable) {
            flashHighlight(button);
        }
    }

    load(): void {
        this.loadError.set(null);
        this.clientsService.getPortalAccess(this.client().id).subscribe({
            next: (a) => this.access.set(a),
            error: (e: unknown) => {
                this.access.set(null);
                this.loadError.set(panelHttpFailureMessage(e, 'Portal erişim durumu yüklenemedi.'));
            }
        });
    }

    sendInvite(): void {
        const a = this.access();

        if (!a?.canInvite || this.ro.mutationBlocked() || this.busy()) {
            return;
        }

        this.run('invite', this.clientsService.sendPortalInvite(this.client().id), (invite) => ({
            summary: 'Portal daveti gönderildi.',
            detail: `${invite.email} adresine gitti; bağlantı ${this.formatDt(invite.expiresAtUtc)} tarihine kadar geçerli.`
        }));
    }

    /**
     * Bekleyen davet için hazır metinli WhatsApp sohbeti (§13.2). Sistem göndermez; personel kendi WhatsApp'ından gönderir.
     * Metin ham davet bağlantısını içermez (bağlantı yalnız e-postayla gider).
     */
    openWhatsAppInvite(): void {
        if (!this.pending() || this.busy()) {
            return;
        }

        this.busy.set('whatsapp');
        this.clientsService.getWhatsAppLink(this.client().id, 'PortalInvite').subscribe({
            next: (link) => {
                this.busy.set(null);
                window.open(link.url, '_blank', 'noopener');
            },
            error: (e: unknown) => {
                this.busy.set(null);
                addTracedToast(this.messages, 'ClientPortalAccessPanel', this.router.url, {
                    severity: 'error',
                    summary: 'WhatsApp açılamadı',
                    detail: panelHttpFailureMessage(e, 'WhatsApp bağlantısı oluşturulamadı.'),
                    life: 7000
                });
            }
        });
    }

    confirmRevoke(): void {
        const invite = this.pending();

        if (!invite || this.busy()) {
            return;
        }

        this.confirmation.confirm({
            key: 'client-portal',
            header: 'Daveti iptal et',
            message: `${invite.email} adresine gönderilen davet bağlantısı geçersiz olur; müşteri bu bağlantıyla hesap açamaz. Sonra yeni davet gönderebilirsiniz.`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Daveti iptal et',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-danger',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () =>
                this.run('revoke', this.clientsService.revokePortalInvite(this.client().id, invite.inviteId), () => ({
                    summary: 'Davet iptal edildi.',
                    detail: 'Bağlantı artık çalışmaz; müşteri yeniden davet edilebilir.'
                }))
        });
    }

    confirmClose(): void {
        const link = this.linked();

        if (!link || this.busy()) {
            return;
        }

        const clinic = link.clinicName?.trim() ? `${link.clinicName.trim()} kliniği` : 'bu klinik';

        this.confirmation.confirm({
            key: 'client-portal',
            header: 'Portal erişimini kapat',
            message: `Müşteri portala ${clinic} için giremez; hasta, randevu, aşı ve bakiye bilgilerini artık göremez. Portal hesabı ve başka kliniklerdeki erişimi açık kalır. Müşteriyi sonra yeniden davet edebilirsiniz.`,
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: 'Erişimi kapat',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-danger',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () =>
                this.run('close', this.clientsService.closePortalLink(this.client().id, link.linkId), () => ({
                    summary: 'Portal erişimi kapatıldı.',
                    detail: `Müşteri portala ${clinic} için giremez; tekrar davet edilebilir.`
                }))
        });
    }

    /** Eylem sonrası durum her zaman yeniden okunur (başarıda yeni durum, hatada ör. 409 sonrası güncel durum). */
    private run<T>(kind: 'invite' | 'revoke' | 'close', call: Observable<T>, success: (result: T) => { summary: string; detail: string }): void {
        this.busy.set(kind);
        call.subscribe({
            next: (result) => {
                this.busy.set(null);
                addTracedToast(this.messages, 'ClientPortalAccessPanel', this.router.url, { severity: 'success', ...success(result), life: 5000 });
                this.load();
            },
            error: (e: unknown) => {
                this.busy.set(null);
                addTracedToast(this.messages, 'ClientPortalAccessPanel', this.router.url, {
                    severity: 'error',
                    summary: 'İşlem yapılamadı',
                    detail: panelHttpFailureMessage(e, 'İşlem yapılamadı.'),
                    life: 7000
                });
                this.load();
            }
        });
    }
}
