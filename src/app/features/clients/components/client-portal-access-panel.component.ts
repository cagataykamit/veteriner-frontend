import { Component, computed, effect, inject, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import type { Observable } from 'rxjs';
import type { ClientPortalAccessDto, ClientPortalInviteDto } from '@/app/entities/client/models/client-portal-access-api.model';
import type { ClientDetailVm } from '@/app/entities/client/models/client-vm.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { type ClientPortalChip, clientPortalChip, clientPortalClosedLabels, clientPortalLastInviteNote, clientPortalState } from '@/app/features/clients/utils/client-portal-access.utils';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { ownerPortalProblemUserMessageByCode, PLAN_FEATURE_NOT_IN_PLAN_CODE } from '@/app/features/clients/utils/owner-portal-error.utils';
import { AppPlanUpgradeNoticeComponent } from '@/app/entities/subscription/components/app-plan-upgrade-notice.component';
import { formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { addTracedToast } from '@/app/shared/utils/toast-trace.utils';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';

/**
 * Müşteri kartı "Portal erişimi" (ADR-031 K3, `PORTAL_API_CONTRACT.md` §4): bağ/davet durumu, davet gönder, daveti iptal et, erişimi kapat.
 * Yetki (`OwnerPortal.Manage`) sayfada denetlenir; bölüm yetkisiz kullanıcıya hiç çizilmez.
 * Salt okunur kiracıda yalnız davet gönderme kapalıdır; iptal ve erişimi kapatma sunucuda da açıktır (KVKK güvenli taraf, §4.3–4.4).
 * Müşteri kaydı değişince (ör. KVKK Ret) durum yeniden okunur; davet uygunluğu sunucudadır (`canInvite`).
 * Bekleyen davette davet bilgisi WhatsApp'ta açılabilir (§13.2); gönderimi personel yapar.
 * Paket portalı içermiyorsa (TIER-001) davet yerine "üst pakete geç" çıkar; mevcut bağ ve davet yönetilebilir kalır.
 */
@Component({
    selector: 'app-client-portal-access-panel',
    standalone: true,
    imports: [ButtonModule, ConfirmDialogModule, AppErrorStateComponent, AppPlanUpgradeNoticeComponent, TrDateTimePipe],
    providers: [ConfirmationService],
    /** Boşluğu ve genişliği sayfadaki ızgara verir (öğeye `col-span-*` yazılır); kart kendi kenar boşluğu taşımaz, satırla eşit yüksekliktedir. */
    host: { class: 'block' },
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-confirmdialog key="client-portal" [style]="{ width: 'min(450px, 95vw)' }" />
        <section class="card mb-0 h-full" aria-labelledby="client-portal-title" data-testid="client-portal">
            <h5 id="client-portal-title" class="mt-0 mb-3">Portal erişimi</h5>
            @if (loadError(); as err) {
                <app-error-state [detail]="err" (retry)="load()" />
            } @else if (access(); as a) {
                @switch (state()?.kind) {
                    @case ('linked') {
                        <p class="m-0 text-sm flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="client-portal-status">
                            <span class="font-medium text-green-700 dark:text-green-400"><i class="pi pi-check-circle mr-1" aria-hidden="true"></i>Portal erişimi açık</span>
                            <span class="text-muted-color">· bağlanma: {{ linked()!.linkedAtUtc | trDateTime }}</span>
                            @if (linked()!.accountEmail; as email) {
                                <span class="text-muted-color break-all">· hesap: {{ email }}</span>
                            }
                            @if (linked()!.clinicName; as clinic) {
                                <span class="text-muted-color">· klinik: {{ clinic }}</span>
                            }
                        </p>
                    }
                    @case ('pending') {
                        <p class="m-0 text-sm flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="client-portal-status">
                            <span class="font-medium text-amber-800 dark:text-amber-300"><i class="pi pi-clock mr-1" aria-hidden="true"></i>Davet bekliyor</span>
                            <span class="text-muted-color break-all">· {{ pending()!.email }}</span>
                            <span class="text-muted-color">· gönderim: {{ pending()!.createdAtUtc | trDateTime }}</span>
                            <span class="text-muted-color">· son geçerlilik: {{ pending()!.expiresAtUtc | trDateTime }}</span>
                        </p>
                    }
                    @case ('closed') {
                        <p class="m-0 text-sm flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="client-portal-status">
                            <span class="font-medium"><i class="pi pi-ban mr-1" aria-hidden="true"></i>{{ closedLabels()!.title }}</span>
                            @if (closed()!.closedAtUtc; as at) {
                                <span class="text-muted-color">· {{ closedLabels()!.dateLabel }}: {{ at | trDateTime }}</span>
                            }
                            <span class="text-muted-color">· müşteri yeniden davet edilebilir</span>
                        </p>
                    }
                    @default {
                        <p class="m-0 text-sm flex flex-wrap items-center gap-x-2 gap-y-1" data-testid="client-portal-status">
                            <span class="font-medium">Davet gönderilmedi</span>
                            @if (lastInviteNote(); as note) {
                                <span class="text-muted-color">· {{ note }}</span>
                            }
                        </p>
                    }
                }

                <div class="flex flex-wrap items-center gap-2 mt-2">
                    @if (state()?.kind !== 'linked' && !planLocked() && !entryClosed()) {
                        <button
                            pButton
                            type="button"
                            class="p-button-text p-button-sm"
                            [disabled]="!a.canInvite || ro.mutationBlocked() || busy()"
                            data-testid="client-portal-invite"
                            (click)="sendInvite()"
                        ><i [class]="busy() === 'invite' ? 'pi pi-spin pi-spinner' : (ro.mutationBlocked() ? 'pi pi-lock' : 'pi pi-send')"></i>{{ inviteLabel() }}</button>
                    }
                    @if (pending(); as inv) {
                        <button
                            pButton
                            type="button"
                            class="p-button-text p-button-sm p-button-danger"
                            [disabled]="!!busy()"
                            data-testid="client-portal-revoke"
                            (click)="confirmRevoke()"
                        ><i [class]="busy() === 'revoke' ? 'pi pi-spin pi-spinner' : 'pi pi-times'"></i>Daveti iptal et</button>
                        @if (!planLocked()) {
                            <button
                                pButton
                                type="button"
                                class="p-button-text p-button-sm"
                                [disabled]="!!busy()"
                                data-testid="client-portal-whatsapp"
                                title="Davet bilgisi metni WhatsApp'ta açılır; mesajı siz gönderirsiniz. Davet bağlantısı yalnız e-postayla gider."
                                (click)="openWhatsAppInvite()"
                            ><i [class]="busy() === 'whatsapp' ? 'pi pi-spin pi-spinner' : 'pi pi-whatsapp'"></i>Davet bilgisini WhatsApp'ta aç</button>
                        }
                    }
                    @if (linked()) {
                        <button
                            pButton
                            type="button"
                            class="p-button-text p-button-sm p-button-danger"
                            [disabled]="!!busy()"
                            data-testid="client-portal-close"
                            (click)="confirmClose()"
                        ><i [class]="busy() === 'close' ? 'pi pi-spin pi-spinner' : 'pi pi-ban'"></i>Erişimi kapat</button>
                    }
                </div>
                @if (planLocked() && !linked()) {
                    <app-plan-upgrade-notice class="block mt-2" feature="OwnerPortal" detail="Hasta sahipleri portalda hayvanlarını, randevularını, aşılarını ve bakiyelerini görür; randevu talebi gönderir." />
                } @else if (inviteBlockedReason(); as reason) {
                    <p class="m-0 mt-1 text-sm text-muted-color" role="note" data-testid="client-portal-invite-blocked"><i class="pi pi-info-circle mr-1" aria-hidden="true"></i>{{ reason }}</p>
                }
            } @else {
                <p class="m-0 text-muted-color text-sm">Yükleniyor…</p>
            }
        </section>
    `
})
export class ClientPortalAccessPanelComponent {
    readonly client = input.required<ClientDetailVm>();
    /** Yeni davet kapalı (silinen müşteri, ADR-054 K3/K9): davet düğmesi çizilmez; durum ve kapatma eylemleri kalır. */
    readonly entryClosed = input(false);
    /** Kimlik kartı rozeti (etiket + tıklanınca davet akışı açılır mı); durum okunamadıysa `null`. */
    readonly chipChange = output<ClientPortalChip | null>();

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

    /** Müşteri kaydı her değiştiğinde (kimlik veya `rowVersion`, ör. KVKK Ret) durum yeniden okunur. */
    private readonly reloadKey = computed(() => `${this.client().id}|${this.client().rowVersion}`);

    constructor() {
        effect(() => {
            this.reloadKey();
            untracked(() => this.load());
        });
        effect(() => {
            const s = this.state();

            this.chipChange.emit(s ? clientPortalChip(s.kind) : null);
        });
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

        this.run('invite', this.clientsService.sendPortalInvite(this.client().id), (invite) => this.inviteSentToast(invite));
    }

    /**
     * Kimlik kartındaki "Portal: davet gönderilmedi" rozetinden (2026-12-03): gönderilebiliyorsa onay sorup gönderir, gönderilemiyorsa nedeni
     * söyler. Kart telefonda sayfanın altında kaldığı için kaydırıp vurgulamak yerine kartın kendi onay penceresi kullanılır (iptal ve erişimi
     * kapatma ile aynı desen); düğme kuralı ve neden metni kartla aynı yerden gelir. Bekleyen davet yenilenmez (`replacePending: false`).
     */
    promptInviteFromChip(): void {
        const a = this.access();

        if (!a || this.state()?.kind !== 'none' || this.busy()) {
            return;
        }

        const blockedReason = this.ro.mutationBlocked()
            ? 'Abonelik durumu nedeniyle panel salt okunur; şu an davet gönderilemez.'
            : this.entryClosed()
              ? 'Silinen müşteriye portal daveti gönderilemez.'
              : a.canInvite
                ? null
                : (ownerPortalProblemUserMessageByCode(a.inviteBlockedCode) ?? 'Portal daveti bu müşteriye şu an gönderilemez.');

        if (blockedReason) {
            this.confirmation.confirm({
                key: 'client-portal',
                header: 'Portal daveti gönderilemiyor',
                message: blockedReason,
                icon: 'pi pi-info-circle',
                acceptLabel: 'Tamam',
                rejectVisible: false,
                acceptButtonStyleClass: 'p-button-secondary'
            });

            return;
        }

        this.confirmation.confirm({
            key: 'client-portal',
            header: 'Portal daveti gönder',
            message: `${this.client().email} adresine hasta sahibi portalı daveti gider. Müşteri e-postadaki bağlantıyla hesabını açar; bağlantı süreli ve tek kullanımlıktır.`,
            icon: 'pi pi-send',
            acceptLabel: 'Daveti gönder',
            rejectLabel: 'Vazgeç',
            acceptButtonStyleClass: 'p-button-primary',
            rejectButtonStyleClass: 'p-button-secondary',
            accept: () =>
                this.run('invite', this.clientsService.sendPortalInvite(this.client().id, { replacePending: false }), (invite) => this.inviteSentToast(invite))
        });
    }

    private inviteSentToast(invite: ClientPortalInviteDto): { summary: string; detail: string } {
        return {
            summary: 'Portal daveti gönderildi.',
            detail: `${invite.email} adresine gitti; bağlantı ${this.formatDt(invite.expiresAtUtc)} tarihine kadar geçerli.`
        };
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
