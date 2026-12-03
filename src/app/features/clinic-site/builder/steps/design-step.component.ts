import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { type CharacterKey, conceptByKey, designFromConcept, HOME_SECTION_LABELS, sectionAlternatives, type SectionType, SITE_CONCEPTS, type SiteConfig } from '@site-engine';
import { suggestDesign } from '@/app/features/clinic-site/builder/design-suggest';
import { SiteBuilderStore } from '@/app/features/clinic-site/builder/site-builder.store';
import { SiteThumbComponent } from '@/app/features/clinic-site/builder/site-preview.component';
import { WIZARD_STYLES } from '@/app/features/clinic-site/builder/wizard-kit';

const SECTION_ORDER: readonly SectionType[] = ['hero', 'services', 'team', 'gallery', 'footer', 'nav', 'about', 'features', 'guide', 'contact'];

const CHARACTERS: readonly { readonly key: CharacterKey; readonly label: string }[] = [
    { key: 'sade', label: 'Sade ve net' },
    { key: 'zarif', label: 'Zarif ve özenli' },
    { key: 'samimi', label: 'Sıcak ve samimi' },
    { key: 'dogal', label: 'Doğal ve sakin' }
];

const CHARACTER_TARGET = 'karakter';

/** Uygulanmayı bekleyen tasarım: onay, tıklanan kartın ya da karakter seçiminin hemen altında sorulur. */
interface PendingDesign {
    readonly target: string;
    readonly apply: () => void;
}

/**
 * 2. adım: konseptler, "Bana uygun tasarım öner" ve bölüm alternatifleri. Renk ve yazıyı tasarım getirir, Marka adımı onun üzerinde ayar
 * yapar; ayar varken başka tasarım uygulanacaksa önce sorulur. Karakter seçimi kurallı öneriyi hemen uygular. Küçük resimler gerçek bileşenlerin canlı çizimidir.
 */
@Component({
    selector: 'app-design-step',
    standalone: true,
    imports: [NgTemplateOutlet, SiteThumbComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <section class="group">
            <div class="suggest">
                <h3 class="group-title">Bana uygun tasarım öner</h3>
                <p class="hint">Karakter seçince tasarım hemen uygulanır. Yapay zekâ değil, açık kurallar: logonuzun ya da ana renginizin tonu, hekim, hizmet ve galeri sayısı da hesaba katılır.</p>
                <p class="field-label">Kliniğinizin karakteri</p>
                <div class="chips">
                    @for (item of characters; track item.key) {
                        <button type="button" class="chip" [attr.aria-pressed]="character() === item.key" (click)="pickCharacter(item.key)">{{ item.label }}</button>
                    }
                </div>
                @if (pending()?.target === characterTarget) {
                    <ng-container [ngTemplateOutlet]="ask" />
                } @else {
                    <p class="why" role="status">{{ why() }}</p>
                }
                @if (store.stored().content.clinic.logo) {
                    @if (store.logoColor(); as color) {
                        <p class="logo-read"><span class="dot" [style.background]="color"></span>Logonuzdan çıkarılan renk: {{ color }}</p>
                    } @else {
                        <p class="hint">Logoda belirgin bir renk bulunamadı; öneri ana renginize bakıyor.</p>
                    }
                } @else {
                    <p class="hint">1. adımda logo yüklerseniz baskın rengini de hesaba katarız.</p>
                }
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Konsept</h3>
            <p class="hint">Konsept bölümleri, renkleri ve yazıyı birlikte getirir; renk ve yazıyı sonraki adımda (Marka) kliniğinize göre ayarlarsınız. Metinleriniz ve fotoğraflarınız aynı kalır.</p>
            <div class="concepts">
                @for (concept of concepts(); track concept.key) {
                    <button type="button" class="concept" [attr.aria-pressed]="concept.key === conceptKey()" (click)="pickConcept(concept.key)">
                        <app-site-thumb [config]="concept.config" />
                        <span class="c-text">
                            <strong>{{ concept.name }}</strong>
                            <span>{{ concept.idea }}</span>
                        </span>
                    </button>
                    @if (pending()?.target === concept.key) {
                        <ng-container [ngTemplateOutlet]="ask" />
                    }
                }
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Bölüm alternatifleri</h3>
            <p class="hint">Bir bölüm seçin ya da önizlemede bölüme tıklayın; altında o bölümün farklı görünümleri çıkar. Farklı konseptlerin bölümlerini karıştırabilirsiniz; renk, yazı ve köşe ortak kalır.</p>
            <div #tabs class="tabs" role="group" aria-label="Bölüm türü">
                @for (type of sectionOrder; track type) {
                    <button type="button" class="tab" [attr.aria-pressed]="type === activeType()" (click)="openType(type)">{{ labels[type] }}</button>
                }
            </div>
            <p class="alt-count" role="status">{{ labels[activeType()] }} için {{ alternatives().length }} seçenek — birine basın.</p>
            <div class="alts">
                @for (alternative of alternatives(); track alternative.key) {
                    <button type="button" class="alt" [attr.aria-pressed]="alternative.key === activeKey()" (click)="store.setSection(activeType(), alternative.key)">
                        <app-site-thumb [config]="withAlternative(alternative.key)" [only]="activeType()" [logicalHeight]="560" />
                        <span class="a-text">
                            <strong>{{ alternative.label }}</strong>
                            <span>{{ alternative.note }}</span>
                        </span>
                    </button>
                }
            </div>
        </section>

        <ng-template #ask>
            <div class="swap-ask" role="group" aria-label="Tasarım değişikliği onayı">
                <p>Renk ve yazı ayarlarınız bu tasarımınkilerle değişecek. Devam edilsin mi?</p>
                <div class="r-acts">
                    <button type="button" class="wbtn main small" (click)="confirm()">Evet, değiştir</button>
                    <button type="button" class="wbtn ghost small" (click)="pending.set(null)">Vazgeç</button>
                </div>
            </div>
        </ng-template>
    `,
    styles: [
        ...WIZARD_STYLES,
        `
            .concepts,
            .alts {
                display: grid;
                gap: 10px;
            }

            .concept,
            .alt {
                display: block;
                width: 100%;
                padding: 0;
                overflow: hidden;
                border: 1px solid var(--w-line);
                border-radius: 12px;
                background: var(--w-panel);
                color: var(--w-ink);
                font-family: inherit;
                text-align: left;
                cursor: pointer;
                transition: border-color 0.15s ease, box-shadow 0.15s ease;
            }

            .concept:hover,
            .alt:hover {
                border-color: var(--w-line-strong);
            }

            .concept[aria-pressed='true'],
            .alt[aria-pressed='true'] {
                border-color: var(--w-ink);
                box-shadow: 0 0 0 1px var(--w-ink);
            }

            .c-text,
            .a-text {
                display: grid;
                gap: 3px;
                padding: 10px 12px 12px;
                border-top: 1px solid var(--w-line);
                font-size: 13px;
                line-height: 1.4;
            }

            .c-text strong,
            .a-text strong {
                font-size: 14px;
            }

            .c-text span,
            .a-text span {
                color: var(--w-muted);
            }

            .tabs {
                display: flex;
                flex-wrap: wrap;
                gap: 4px;
                scroll-margin-top: 16px;
            }

            .tab {
                min-height: 40px;
                padding: 0 12px;
                border: 1px solid var(--w-line);
                border-radius: 999px;
                background: var(--w-panel);
                color: var(--w-ink);
                font-family: inherit;
                font-size: 13px;
                font-weight: 600;
                cursor: pointer;
            }

            .tab[aria-pressed='true'] {
                border-color: var(--w-ink);
                background: var(--w-ink);
                color: var(--w-panel);
            }

            .alt-count {
                font-size: 14px;
                font-weight: 600;
            }
        `,
        `
            .suggest {
                display: grid;
                gap: 12px;
                padding: 16px;
                border-radius: 14px;
                background: var(--w-soft);
            }

            .field-label {
                font-size: 13px;
                font-weight: 600;
            }

            .chips {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
            }

            .chip {
                min-height: 40px;
                padding: 0 14px;
                border: 1px solid var(--w-line-strong);
                border-radius: 999px;
                background: var(--w-panel);
                color: var(--w-ink);
                font-family: inherit;
                font-size: 13px;
                font-weight: 600;
                cursor: pointer;
            }

            .chip[aria-pressed='true'] {
                border-color: var(--w-ink);
                background: var(--w-ink);
                color: var(--w-panel);
            }

            .logo-read {
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 13px;
            }

            .dot {
                width: 16px;
                height: 16px;
                border-radius: 50%;
            }

            .why {
                font-size: 14px;
                line-height: 1.45;
            }

            .swap-ask {
                display: grid;
                gap: 10px;
                padding: 14px;
                border: 1px solid var(--w-ink);
                border-radius: 12px;
                background: var(--w-panel);
                font-size: 14px;
                line-height: 1.45;
            }

            .r-acts {
                display: flex;
                gap: 6px;
            }
        `
    ]
})
export class DesignStepComponent {
    protected readonly store = inject(SiteBuilderStore);
    protected readonly labels = HOME_SECTION_LABELS;
    protected readonly sectionOrder = SECTION_ORDER;
    protected readonly characters = CHARACTERS;
    protected readonly characterTarget = CHARACTER_TARGET;
    protected readonly activeType = signal<SectionType>('hero');
    protected readonly pending = signal<PendingDesign | null>(null);
    private readonly tabs = viewChild<ElementRef<HTMLElement>>('tabs');

    protected readonly conceptKey = computed(() => this.store.stored().design.conceptKey);
    /** Vurgulanan karakter seçili konseptinkidir: alttan başka konsept seçilince vurgu ona uyar. */
    protected readonly character = computed(() => conceptByKey(this.conceptKey()).character);
    /** Tek satır gerekçe: konseptin adı ve anlatısının ilk cümlesi. */
    protected readonly why = computed(() => {
        const concept = conceptByKey(this.conceptKey());

        return `${concept.name}: ${concept.idea.split('. ')[0].replace(/\.$/, '')}.`;
    });
    protected readonly concepts = computed(() => {
        const config = this.store.renderConfig();

        return SITE_CONCEPTS.map((concept) => ({ key: concept.key, name: concept.name, idea: concept.idea, config: { ...config, design: designFromConcept(concept) } as SiteConfig }));
    });
    protected readonly alternatives = computed(() => sectionAlternatives(this.activeType()));
    protected readonly activeKey = computed(() => this.store.stored().design.sections[this.activeType()]);

    /** Karakter seçimi öneriyi hemen uygular: tek değişiklik, Geri al ile tek adımda döner. */
    protected pickCharacter(character: CharacterKey): void {
        const config = this.store.config();
        const { design } = suggestDesign({ ...config, design: { ...config.design, character } }, this.store.logoColor());

        this.request(CHARACTER_TARGET, () => this.store.patchDesign(design));
    }

    protected pickConcept(key: string): void {
        this.request(key, () => this.store.applyConcept(key));
    }

    protected confirm(): void {
        this.pending()?.apply();
        this.pending.set(null);
    }

    protected openType(type: SectionType): void {
        this.showType(type);
        this.store.focus(type);
    }

    /**
     * Bölümün alternatiflerini açar ve paneli sekmelere kaydırır: sekmeler, sayaç ve ilk seçenek birlikte görünür. Önizlemede bölüme
     * tıklanınca da buradan açılır; önizleme zaten o bölümdedir, ayrıca kaydırılmaz.
     */
    showType(type: SectionType): void {
        this.activeType.set(type);
        this.tabs()?.nativeElement.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }

    /** Küçük resim: yalnız bu bölümün alternatifi değişir, tasarımın kalanı kliniğin seçimi olarak kalır. */
    protected withAlternative(key: string): SiteConfig {
        const config = this.store.renderConfig();

        return { ...config, design: { ...config.design, sections: { ...config.design.sections, [this.activeType()]: key } } };
    }

    /** Marka adımında ayar yapılmışsa tasarım hemen uygulanmaz, önce sorulur; ayar yoksa sormadan uygulanır. Metin ve fotoğraf hiçbir durumda değişmez. */
    private request(target: string, apply: () => void): void {
        this.pending.set(null);

        if (this.store.brandCustomized()) {
            this.pending.set({ target, apply });

            return;
        }

        apply();
    }
}
