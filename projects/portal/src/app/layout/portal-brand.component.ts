import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PORTAL_PRIVACY_PATH, PORTAL_TERMS_PATH } from '@portal/app/features/legal/portal-legal-documents';
import { logoStandsAlone, type LogoDisplay } from '@site-engine/logo-display';

/**
 * Marka başlığı (ADR-031 AK-10): klinik biliniyorsa klinik adı ve harf rozeti, bilinmiyorsa Vetinity. Kliniğe özel bağlantı
 * sayfası kliniğin sitesindeki logoyu verir (APPT-022); logo yüklenemezse harf rozetine döner. Logo adı da yazıyorsa ad tekrar
 * yazılmaz: kliniğin sitedeki "Logo görünümü" seçimi, seçim yoksa logonun oranı karar verir (`logoStandsAlone`, sitedeki kuralın
 * aynısı; sözleşme ONLINE_APPOINTMENT §16). Ad ana sayfaya götürür; alt sayfada (`backLink`) solda "Geri" üst sayfaya döner (PO-04).
 * Marka, yanında "Geri" ya da "Değiştir" olsa da tam ortada durur (üç sütun; `styles.scss` `.portal-brand`).
 */
@Component({
    selector: 'portal-brand-header',
    standalone: true,
    imports: [RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <header class="portal-brand">
            @if (backLink(); as back) {
                <a class="portal-header-back" [routerLink]="back" data-testid="header-back">
                    <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
                    <span class="portal-header-label">Geri</span>
                </a>
            }
            <a class="portal-brand-home" routerLink="/" aria-label="Ana sayfa" data-testid="brand-home">
                @if (clinicName(); as name) {
                    @if (shownLogo(); as src) {
                        <img
                            class="portal-brand-clinic-logo"
                            [class.is-alone]="logoOnly()"
                            [src]="src"
                            [alt]="logoOnly() ? name : ''"
                            height="40"
                            data-testid="brand-clinic-logo"
                            (load)="measure($event, src)"
                            (error)="logoFailed.set(true)"
                        />
                    } @else {
                        <span class="portal-brand-badge" aria-hidden="true">{{ initial() }}</span>
                    }
                    @if (!logoOnly()) {
                        <span class="portal-brand-name" [title]="name" data-testid="brand-name">{{ name }}</span>
                    }
                } @else {
                    <img class="portal-brand-logo" src="icons/icon-192.png" alt="" width="40" height="40" />
                    <span class="portal-brand-name">Vetinity</span>
                }
            </a>
            <ng-content />
        </header>
    `
})
export class PortalBrandHeader {
    readonly clinicName = input<string | null>(null);
    /** Kliniğin logosu; yalnız klinik adıyla birlikte çizilir. Ad yazılıyken logo süstür (`alt` boş), yalnızken `alt` klinik adıdır. */
    readonly logoUrl = input<string | null>(null);
    /** Kliniğin sitedeki "Logo görünümü" seçimi; yoksa logonun oranı karar verir. */
    readonly logoDisplay = input<LogoDisplay | null>(null);
    /** Alt sayfanın üst sayfası; verilirse başlığın solunda "Geri". */
    readonly backLink = input<string | null>(null);

    readonly logoFailed = signal(false);
    /** Yüklenen logonun en/boy oranı; yüklenene dek bilinmez. */
    private readonly logoRatio = signal<{ readonly src: string; readonly ratio: number } | null>(null);

    /** Yüklenemeyen logo düşer: harf rozeti ve ad yazılır. */
    readonly shownLogo = computed(() => (this.logoFailed() ? null : this.logoUrl()));
    readonly logoOnly = computed(() => {
        const src = this.shownLogo();

        if (!src) return false;

        const measured = this.logoRatio();

        return logoStandsAlone(this.logoDisplay(), measured?.src === src ? measured.ratio : null);
    });
    readonly initial = computed(() => (this.clinicName() ?? '').trim().charAt(0).toLocaleUpperCase('tr-TR'));

    protected measure(event: Event, src: string): void {
        const image = event.target as HTMLImageElement;

        if (image.naturalWidth > 0 && image.naturalHeight > 0) this.logoRatio.set({ src, ratio: image.naturalWidth / image.naturalHeight });
    }
}

/**
 * Alt bilgi: Vetinity ve portal belgeleri (AK-10: alt bilgide Vetinity). Başka sitenin içinde (APPT-021) belgeler yeni sekmede
 * açılır: çerçevede yalnız talep sayfası çizilir.
 */
@Component({
    selector: 'portal-footer',
    standalone: true,
    imports: [RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <footer class="portal-footer">
            <nav aria-label="Hukuki belgeler">
                <a [routerLink]="termsPath" [target]="linkTarget()" [attr.rel]="newTab() ? 'noopener' : null">Kullanım Şartları</a>
                <span aria-hidden="true">·</span>
                <a [routerLink]="privacyPath" [target]="linkTarget()" [attr.rel]="newTab() ? 'noopener' : null">Gizlilik Politikası</a>
            </nav>
            <p>Vetinity ile çalışır</p>
        </footer>
    `
})
export class PortalFooter {
    readonly newTab = input(false);

    readonly termsPath = PORTAL_TERMS_PATH;
    readonly privacyPath = PORTAL_PRIVACY_PATH;
    readonly linkTarget = computed(() => (this.newTab() ? '_blank' : undefined));
}
