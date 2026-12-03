import { afterNextRender, ChangeDetectionStrategy, Component, computed, DOCUMENT, effect, ElementRef, HostListener, inject, Injector, OnInit, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PAGE_DEFS, type SectionType } from '@site-engine';
import { APPOINTMENT_REASONS_ROUTE, SETTINGS_ROUTE, SUBSCRIPTION_ROUTE } from '@/app/core/routing/panel-navigation';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { type DeviceKey, SiteBuilderStore } from '@/app/features/clinic-site/builder/site-builder.store';
import type { FixField } from '@/app/features/clinic-site/builder/site-checks';
import { SITE_BUILDER_BAR_STYLES, SITE_BUILDER_CANVAS_STYLES, SITE_BUILDER_LAYOUT_STYLES, SITE_BUILDER_NOTICE_STYLES, SITE_BUILDER_WIDE_STYLES } from '@/app/features/clinic-site/builder/site-builder-page.styles';
import { SitePreviewComponent } from '@/app/features/clinic-site/builder/site-preview.component';
import { BrandStepComponent } from '@/app/features/clinic-site/builder/steps/brand-step.component';
import { ClinicStepComponent } from '@/app/features/clinic-site/builder/steps/clinic-step.component';
import { ContentStepComponent } from '@/app/features/clinic-site/builder/steps/content-step.component';
import { DesignStepComponent } from '@/app/features/clinic-site/builder/steps/design-step.component';
import { PagesStepComponent } from '@/app/features/clinic-site/builder/steps/pages-step.component';
import { PublishStepComponent } from '@/app/features/clinic-site/builder/steps/publish-step.component';
import { SeoStepComponent } from '@/app/features/clinic-site/builder/steps/seo-step.component';
import { WIZARD_STYLES } from '@/app/features/clinic-site/builder/wizard-kit';
import { clinicSiteUrl, SITE_OPEN_LABEL } from '@/app/features/clinic-site/utils/clinic-site-url';
import { ExternalLinkComponent } from '@/app/shared/ui/external-link/external-link.component';

const STEPS: readonly { readonly short: string; readonly title: string; readonly text: string }[] = [
    { short: 'Klinik', title: 'Klinik bilgileri', text: 'Sitede görünecek temel bilgiler. Yazdıkça sağda güncellenir.' },
    { short: 'Tasarım', title: 'Tasarım seçimi', text: 'Kliniğinizin karakterini ya da bir konsepti seçin; bölümleri tek tek değiştirin.' },
    { short: 'Marka', title: 'Marka kimliği', text: 'Seçtiğiniz tasarımın renk, yazı ve biçimini kliniğinize göre ayarlayın.' },
    { short: 'Sayfalar', title: 'Sayfalar', text: 'Hangi sayfalar olsun, ana sayfada neler görünsün.' },
    { short: 'İçerik', title: 'İçerik', text: 'Metinler, fotoğraflar, hekimler, hizmetler. Boş bıraktığınız metinde konseptin genel cümlesi görünür.' },
    { short: 'SEO', title: 'SEO ve teknik', text: 'Adres, Google ve paylaşımlarda nasıl görüneceği, teknik kontroller.' },
    { short: 'Yayın', title: 'Son kontrol ve yayınlama', text: 'Eksikleri görün, yayınlayın, önceki sürüme dönün.' }
];

const DEVICES: readonly { readonly key: DeviceKey; readonly label: string; readonly icon: string }[] = [
    { key: 'masaustu', label: 'Masaüstü', icon: 'pi pi-desktop' },
    { key: 'tablet', label: 'Tablet', icon: 'pi pi-tablet' },
    { key: 'mobil', label: 'Mobil', icon: 'pi pi-mobile' }
];

const FONTS_LINK_ID = 'site-fonts-css';

/**
 * Web sayfam (ADR-045): solda sihirbaz, sağda kliniğin gerçek sitesi. Panel iskeletinin dışında tam ekrandır, panele dönüş bağlantısı
 * üst çubuktadır. Küçük ekranda düzenleme ile önizleme arasında geçilir. Yazma `Clinics.Update` ve abonelik durumuna bağlıdır.
 */
@Component({
    selector: 'app-site-builder-page',
    standalone: true,
    imports: [RouterLink, ExternalLinkComponent, SitePreviewComponent, ClinicStepComponent, BrandStepComponent, DesignStepComponent, PagesStepComponent, ContentStepComponent, SeoStepComponent, PublishStepComponent],
    providers: [SiteBuilderStore],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="builder" [class.show-preview]="view() === 'onizleme'">
            <header class="top">
                <div class="brand">
                    <a class="back" [routerLink]="settingsRoute" title="Panele dön"><i class="pi pi-arrow-left" aria-hidden="true"></i><span>Panele dön</span></a>
                    <strong>Web sayfam</strong>
                    <span class="draft" [class.is-live]="statusLabel() === 'Yayında'">{{ statusLabel() }}</span>
                    @if (liveUrl(); as url) {
                        <app-external-link class="live-link" [href]="url" [label]="siteOpenLabel" [collapsible]="true" data-testid="site-open-link" />
                    }
                    @if (store.clinicOptions().length > 1) {
                        <label class="clinic">
                            <span class="sr">Klinik</span>
                            <select [value]="store.clinicId()" (change)="pickClinic($any($event.target).value)">
                                @for (option of store.clinicOptions(); track option.value) {
                                    <option [value]="option.value" [selected]="option.value === store.clinicId()">{{ option.label }}</option>
                                }
                            </select>
                        </label>
                    }
                </div>
                <ol class="stepper" aria-label="Adımlar">
                    @for (item of steps; track item.short; let i = $index) {
                        <li>
                            <button type="button" [class.is-on]="i === step()" [class.is-done]="i < step()" [attr.aria-current]="i === step() ? 'step' : null" (click)="go(i)">
                                <span class="n">{{ i + 1 }}</span>{{ item.short }}
                            </button>
                        </li>
                    }
                </ol>
                <div class="tools">
                    <span class="save" role="status" [class.is-bad]="store.saveState() === 'failed'">{{ saveLabel() }}</span>
                    <button type="button" class="icon" [disabled]="!store.canUndo() || !store.canWrite()" aria-label="Geri al" title="Geri al (Ctrl+Z)" (click)="store.undo()"><i class="pi pi-undo" aria-hidden="true"></i></button>
                    <button type="button" class="icon" [disabled]="!store.canRedo() || !store.canWrite()" aria-label="Yinele" title="Yinele (Ctrl+Y)" (click)="store.redo()"><i class="pi pi-refresh" aria-hidden="true"></i></button>
                </div>
                <div class="progress" role="progressbar" aria-label="İlerleme" [attr.aria-valuenow]="step() + 1" aria-valuemin="1" aria-valuemax="7"><span [style.width.%]="((step() + 1) / steps.length) * 100"></span></div>
            </header>

            @if (store.loadState() === 'ready') {
                <div class="notices">
                    @if (store.saveState() === 'conflict') {
                        <p class="notice bad" role="alert">
                            <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                            <span>{{ store.saveError() }} Otomatik kayıt durdu; hangisinin kalacağını seçin.</span>
                            <button type="button" class="wbtn small" (click)="store.takeServerDraft()">Güncel taslağı yükle</button>
                            <button type="button" class="wbtn small" (click)="store.overwriteServerDraft()">Benimkini kaydet</button>
                        </p>
                    } @else if (store.saveState() === 'failed') {
                        <p class="notice bad" role="alert">
                            <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
                            <span>{{ store.saveError() }}</span>
                            <button type="button" class="wbtn small" (click)="store.flush()">Tekrar dene</button>
                        </p>
                    }
                    @if (store.isClosedBySubscription() || store.subscriptionBlocked()) {
                        <p class="notice warn" role="status">
                            <i class="pi pi-lock" aria-hidden="true"></i>
                            <span>Abonelik salt okunur: düzenleme kapalı{{ store.isClosedBySubscription() ? ', site ziyaretçilere kapalı' : '' }}. Ödeme yapılınca son yayınlanan sürüm kendiliğinden döner.</span>
                            <a class="wbtn small" [routerLink]="subscriptionRoute">Abonelik</a>
                        </p>
                    } @else if (!store.canManage) {
                        <p class="notice info" role="status"><i class="pi pi-info-circle" aria-hidden="true"></i><span>Yalnız görüntüleme: siteyi klinik yönetim yetkisi olan kullanıcı değiştirir.</span></p>
                    }
                    @if (store.site()?.isTemporarilyClosed && !store.isClosedBySubscription()) {
                        <p class="notice warn" role="status">
                            <i class="pi pi-eye-slash" aria-hidden="true"></i>
                            <span>Site geçici olarak kapalı; ziyaretçi açıklayıcı bir sayfa görür.</span>
                            <button type="button" class="wbtn small" [disabled]="store.actionBusy() || !store.canWrite()" (click)="store.reopen()">Siteyi aç</button>
                        </p>
                    }
                    @if (store.hasUnpublishedChanges()) {
                        <p class="notice info" role="status">
                            <i class="pi pi-pencil" aria-hidden="true"></i>
                            <span>Değişiklikleriniz taslağa kendiliğinden kaydedilir; sitede görünmesi için Yayınla'ya basın.</span>
                            @if (!lastStep()) {
                                <button type="button" class="wbtn small" (click)="go(steps.length - 1)">Yayın adımına git</button>
                            }
                        </p>
                    }
                </div>
            }

            <div class="split">
                <section class="panel" aria-label="Sihirbaz">
                    <div #panelScroll class="panel-scroll">
                        <header class="head">
                            <p class="count">Adım {{ step() + 1 }} / {{ steps.length }}</p>
                            <h1>{{ current().title }}</h1>
                            <p class="text">{{ current().text }}</p>
                        </header>
                        @switch (store.loadState()) {
                            @case ('loading') {
                                <p class="state" role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Yükleniyor</p>
                            }
                            @case ('error') {
                                <div class="state" role="alert">
                                    <p>{{ store.loadError() }}</p>
                                    <button type="button" class="wbtn" (click)="store.reload()">Tekrar dene</button>
                                </div>
                            }
                            @default {
                                @if (step() === 6) {
                                    <app-publish-step />
                                } @else {
                                    <!-- Yetkisi olmayan adımları görür, alanları yazamaz: tek yerde kapatılır. -->
                                    <fieldset class="steps" [disabled]="!store.canWrite()">
                                        <legend class="sr">{{ current().title }}</legend>
                                        @switch (step()) {
                                            @case (0) {
                                                <app-clinic-step />
                                            }
                                            @case (1) {
                                                <app-design-step />
                                            }
                                            @case (2) {
                                                <app-brand-step />
                                            }
                                            @case (3) {
                                                <app-pages-step />
                                            }
                                            @case (4) {
                                                <app-content-step />
                                            }
                                            @case (5) {
                                                <app-seo-step />
                                            }
                                        }
                                    </fieldset>
                                }
                            }
                        }
                    </div>
                    <footer class="nav">
                        <button type="button" class="wbtn ghost" [disabled]="step() === 0" (click)="go(step() - 1)">Geri</button>
                        @if (!lastStep()) {
                            <button type="button" class="wbtn next main" (click)="go(step() + 1)">Devam et<i class="pi pi-arrow-right" aria-hidden="true"></i></button>
                        } @else if (upToDate()) {
                            <button type="button" class="wbtn next main" disabled>Yayında<i class="pi pi-check" aria-hidden="true"></i></button>
                        } @else {
                            <div class="next publish">
                                @if (publishBlock(); as reason) {
                                    <span class="why-not">{{ reason }}</span>
                                }
                                <button type="button" class="wbtn main" [disabled]="!!publishBlock() || store.actionBusy()" (click)="publishStep()?.requestPublish()"><i class="pi pi-send" aria-hidden="true"></i>Yayınla</button>
                            </div>
                        }
                    </footer>
                </section>

                <section class="canvas" aria-label="Canlı önizleme">
                    <div class="canvas-bar">
                        <div class="seg devices" role="group" aria-label="Cihaz">
                            @for (device of devices; track device.key) {
                                <button type="button" [attr.aria-pressed]="store.device() === device.key" [attr.aria-label]="device.label" [title]="device.label" (click)="store.device.set(device.key)"><i [class]="device.icon" aria-hidden="true"></i></button>
                            }
                        </div>
                        <label class="page-pick">
                            <span>Sayfa</span>
                            <select (change)="store.previewPath.set($any($event.target).value)">
                                @for (page of pages(); track page.path) {
                                    <option [value]="page.path" [selected]="page.path === store.previewPath()">{{ page.label }}</option>
                                }
                            </select>
                        </label>
                        <!-- Önizlemenin dışında, sihirbazın kendi çubuğunda: yayındaki siteye hiçbir zaman girmez. -->
                        @if (bookingNote(); as note) {
                            <p class="booking-note" [class.on]="note.on" role="status" data-testid="preview-booking-note">
                                <i class="pi" [class.pi-info-circle]="!note.on" [class.pi-check-circle]="note.on" aria-hidden="true"></i>
                                <span>{{ note.text }}</span>
                                @if (!note.on) {
                                    <button type="button" class="wbtn small" [disabled]="!store.canWrite() || store.linkedBusy()" (click)="store.setBookingEnabled(true)">Online randevuyu aç</button>
                                    @if (store.linkedError(); as message) {
                                        <span class="note-error" role="alert">{{ message }}</span>
                                    }
                                } @else if (store.bookingGap(); as gap) {
                                    <span class="note-gap" data-testid="preview-booking-gap">
                                        {{ gap.text }}
                                        @if (gap.key === 'reasons') {
                                            <a [routerLink]="reasonsRoute">{{ gap.actionLabel }}</a>
                                        } @else {
                                            <button type="button" class="note-link" (click)="store.fix(0, gap.key)">{{ gap.actionLabel }}</button>
                                        }
                                    </span>
                                }
                                <small>Bu not yalnız sihirbazda görünür, sitede çıkmaz.</small>
                            </p>
                        }
                    </div>
                    <div class="stage">
                        @if (store.loadState() === 'ready') {
                            <app-site-preview [config]="store.renderConfig()" [device]="store.device()" [path]="store.previewPath()" [focus]="store.focusSection()" (pathChange)="store.previewPath.set($event)" (rootReady)="store.previewRoot.set($event)" (sectionClick)="pickSection($event)" />
                        }
                    </div>
                </section>
            </div>

            <div class="switch seg" role="group" aria-label="Görünüm">
                <button type="button" [attr.aria-pressed]="view() === 'duzenle'" (click)="view.set('duzenle')">Düzenle</button>
                <button type="button" [attr.aria-pressed]="view() === 'onizleme'" (click)="view.set('onizleme')">Önizle</button>
            </div>
        </div>
    `,
    styles: [...WIZARD_STYLES, SITE_BUILDER_LAYOUT_STYLES, SITE_BUILDER_BAR_STYLES, SITE_BUILDER_NOTICE_STYLES, SITE_BUILDER_CANVAS_STYLES, SITE_BUILDER_WIDE_STYLES]
})
export class SiteBuilderPageComponent implements OnInit {
    protected readonly store = inject(SiteBuilderStore);
    private readonly readOnly = inject(TenantReadOnlyContextService);
    private readonly document = inject(DOCUMENT);
    private readonly panelScroll = viewChild<ElementRef<HTMLElement>>('panelScroll');
    private readonly designStep = viewChild(DesignStepComponent);
    protected readonly publishStep = viewChild(PublishStepComponent);
    private readonly injector = inject(Injector);

    protected readonly settingsRoute = SETTINGS_ROUTE;
    protected readonly subscriptionRoute = SUBSCRIPTION_ROUTE;
    protected readonly reasonsRoute = APPOINTMENT_REASONS_ROUTE;
    protected readonly steps = STEPS;
    protected readonly devices = DEVICES;
    protected readonly step = this.store.step;
    protected readonly current = computed(() => STEPS[this.step()]);
    protected readonly view = signal<'duzenle' | 'onizleme'>('duzenle');
    protected readonly lastStep = computed(() => this.step() === STEPS.length - 1);
    /** Son adımda alt çubuk yayınlar: yayınlanacak değişiklik yoksa pasif "Yayında". */
    protected readonly upToDate = computed(() => this.store.isPublished() && !this.store.hasUnpublishedChanges());
    /** Yayınla pasifse yanında yazan kısa neden; ayrıntısı adımın "Yayın için gerekenler" listesindedir. */
    protected readonly publishBlock = computed(() => {
        if (!this.store.canWrite()) return 'Düzenleme kapalı';
        if (this.store.missingForPublish().length) return 'Zorunlu bilgi eksik';
        if (this.store.missingImageIds().length) return 'Silinmiş görsel seçili';

        return null;
    });

    protected readonly pages = computed(() => {
        const { pages } = this.store.stored().structure;

        return [{ label: 'Ana Sayfa', path: '/' }, ...PAGE_DEFS.filter((page) => page.path && pages[page.key]).map((page) => ({ label: page.label, path: page.path! }))];
    });

    protected readonly statusLabel = computed(() => {
        const site = this.store.site();

        if (this.store.isClosedBySubscription() || site?.isTemporarilyClosed) return 'Kapalı';

        return site?.publishedVersionNumber ? 'Yayında' : 'Taslak';
    });

    /** Yayındaki sitenin adresi; kapalı ya da hiç yayınlanmamış sitede bağlantı yok (rozet durumu söyler). */
    protected readonly liveUrl = computed(() => {
        const site = this.store.site();

        return site && this.statusLabel() === 'Yayında' ? clinicSiteUrl(site.slug) : null;
    });

    protected readonly siteOpenLabel = SITE_OPEN_LABEL;

    protected readonly saveLabel = computed(() => {
        switch (this.store.saveState()) {
            case 'pending':
                return 'Kaydedilecek';
            case 'saving':
                return 'Kaydediliyor';
            case 'failed':
                return 'Kaydedilemedi';
            case 'conflict':
                return 'Kayıt durdu';
            case 'saved':
                return `Kaydedildi ${this.store.savedAt()?.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) ?? ''}`;
            default:
                return this.store.site() ? 'Taslak kayıtlı' : '';
        }
    });

    /**
     * Önizlemedeki düğme nereye gidiyor, yalnız Yayın adımında: kapalıyken nedeni ve yerinde açma, açılınca sonucu ve varsa tek eksik.
     * Durum okunamadıysa söylenmez.
     */
    protected readonly bookingNote = computed(() => {
        const booking = this.store.bookingSettings();

        if (this.step() !== STEPS.length - 1 || !booking) return null;
        if (booking.isEnabled) return this.store.bookingUrl() ? { on: true, text: 'Online randevu açık. Bu düğme talep formuna gidiyor.' } : null;

        return { on: false, text: this.store.record().phone.trim() ? 'Bu düğme şu an telefonu arıyor, çünkü online randevu kapalı.' : 'Sitede randevu düğmesi yok, çünkü online randevu kapalı.' };
    });

    constructor() {
        // Adım değişince okuma baştan başlar; "Düzelt" ve yayın şeridi de adımı değiştirir.
        effect(() => {
            this.step();
            this.panelScroll()?.nativeElement.scrollTo({ top: 0 });
        });

        // "Düzelt" alan verdiyse adım çizildikten sonra alana gidilir.
        effect(() => {
            const target = this.store.fixTarget();

            if (target) afterNextRender(() => this.reveal(target.field), { injector: this.injector });
        });
    }

    ngOnInit(): void {
        this.readOnly.ensurePanelTenantAccess().subscribe();
        this.loadFonts();
        this.store.start();

        if (window.innerWidth < 720) this.store.device.set('mobil');
    }

    protected pickClinic(clinicId: string): void {
        void this.store.selectClinic(clinicId);
    }

    protected go(index: number): void {
        // Adım değişince görsel alanı kapanır, süren yüklemenin başvurusu yazılamaz: önce yükleme biter.
        if (this.store.uploading()) {
            void this.store.uploadsSettled().then(() => this.go(index));

            return;
        }

        const next = Math.max(0, Math.min(STEPS.length - 1, index));

        // K8: klinik kaydı açık bir eylemle yazılır; sonraki adıma geçmek de o eylemdir. Hata adımda değil üstte görünür: klinik adımına dönülür.
        if (this.step() === 0 && next !== 0 && this.store.recordDirty()) {
            void this.store.saveRecord().then((saved) => {
                if (!saved) this.step.set(0);
            });
        }

        this.step.set(next);
    }

    /** Tasarım adımındayken önizlemede tıklanan bölümün alternatifleri açılır; küçük ekranda önce düzenleme görünümüne dönülür. */
    protected pickSection(type: SectionType): void {
        const design = this.designStep();

        if (!design) return;

        this.view.set('duzenle');
        afterNextRender(() => design.showType(type), { injector: this.injector });
    }

    /** Alan kapalı bir bölümdeyse bölüm açılır; alan ortaya kaydırılır, ilk denetimi odaklanır. */
    private reveal(field: FixField): void {
        const target = this.panelScroll()?.nativeElement.querySelector<HTMLElement>(`[data-fix="${field}"]`);

        if (!target) return;

        const fold = target.closest('details');
        const focusable = 'input, textarea, select, button';

        if (fold) fold.open = true;

        target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        (target.matches(focusable) ? target : target.querySelector<HTMLElement>(focusable))?.focus({ preventScroll: true });
    }

    /** Sitenin yazı tipleri panel paketine girmez: yalnız bu sayfada, ayrı stil dosyasından yüklenir. */
    private loadFonts(): void {
        if (this.document.getElementById(FONTS_LINK_ID)) return;

        const link = this.document.createElement('link');

        link.id = FONTS_LINK_ID;
        link.rel = 'stylesheet';
        link.href = 'site-fonts.css';
        this.document.head.appendChild(link);
    }

    /** Yazı alanında tarayıcının kendi geri alması çalışsın. */
    @HostListener('document:keydown', ['$event'])
    protected onKey(event: KeyboardEvent): void {
        const target = event.target as HTMLElement;

        if (!(event.ctrlKey || event.metaKey) || target.closest('input, textarea, select')) return;

        const key = event.key.toLowerCase();

        if (key === 'z' && !event.shiftKey) {
            event.preventDefault();
            this.store.undo();
        } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
            event.preventDefault();
            this.store.redo();
        }
    }

    /** Yazılmamış değişiklik varken sekme kapanırsa tarayıcı sorar; taslak yine de gönderilmeye çalışılır. */
    @HostListener('window:beforeunload', ['$event'])
    protected onLeave(event: BeforeUnloadEvent): void {
        if (this.store.isDraftDirty() || this.store.recordDirty()) {
            void this.store.flush();
            event.preventDefault();
        }
    }
}
