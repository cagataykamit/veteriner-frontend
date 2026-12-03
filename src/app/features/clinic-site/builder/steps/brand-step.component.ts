import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { autoLogoDisplay, colorWarnings, conceptByKey, GROUNDS, type GroundKey, HEADING_SCALE_OPTIONS, isHex, LOGO_DISPLAY_OPTIONS, RADIUS_OPTIONS, SITE_FONTS, SITE_PALETTES, type SiteColors, type SitePalette } from '@site-engine';
import { SiteBuilderStore } from '@/app/features/clinic-site/builder/site-builder.store';
import { WIZARD_STYLES } from '@/app/features/clinic-site/builder/wizard-kit';

const COLOR_FIELDS: readonly { readonly key: keyof SiteColors; readonly label: string }[] = [
    { key: 'primary', label: 'Ana renk' },
    { key: 'secondary', label: 'İkincil renk' },
    { key: 'accent', label: 'Vurgu rengi' }
];

/**
 * 3. adım: marka kimliği. Tasarım adımında seçilen konseptin renk, yazı ve biçimi üzerinde ince ayar; hiçbir şeyi baştan kurmaz.
 * Sonradan başka konsept seçilirse bu ayarların değişeceği Tasarım adımında sorulur.
 */
@Component({
    selector: 'app-brand-step',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @let d = design();
        <section class="group">
            <p class="base" role="note">
                <i class="pi pi-palette" aria-hidden="true"></i>
                <span>Renk ve yazı <strong>{{ conceptName() }}</strong> tasarımından geldi. Burada kliniğinize göre ayarlayın; bölüm düzeni, metinleriniz ve fotoğraflarınız aynı kalır.</span>
            </p>
            <h3 class="group-title">Hazır paletler</h3>
            <div class="palettes">
                @for (palette of palettes; track palette.name) {
                    <button type="button" class="palette" [attr.aria-pressed]="isPalette(palette)" (click)="pickPalette(palette)">
                        <span class="stripe" aria-hidden="true">
                            <span [style.background]="groundBg(palette.ground)"></span>
                            <span [style.background]="palette.colors.primary"></span>
                            <span [style.background]="palette.colors.secondary"></span>
                            <span [style.background]="palette.colors.accent"></span>
                        </span>
                        {{ palette.name }}
                    </button>
                }
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Renkler</h3>
            @for (field of colorFields; track field.key) {
                <div class="color-row">
                    <label class="well">
                        <input type="color" [value]="d.colors[field.key]" [attr.aria-label]="field.label" (input)="setColor(field.key, $any($event.target).value)" />
                    </label>
                    <span class="c-label">{{ field.label }}</span>
                    <input class="hex" type="text" maxlength="7" spellcheck="false" [value]="d.colors[field.key]" [attr.aria-label]="field.label + ', onaltılık kod'" (change)="setHex(field.key, $any($event.target).value)" />
                </div>
            }
            @for (warning of warnings(); track warning.text) {
                <p class="warn"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i>{{ warning.text }}</p>
            } @empty {
                <p class="ok"><i class="pi pi-check" aria-hidden="true"></i>Üç renk de zeminde 4.5:1 kontrastı geçiyor.</p>
            }
            <p class="field-label">Zemin</p>
            <div class="grounds">
                @for (ground of grounds; track ground.key) {
                    <button type="button" class="ground" [attr.aria-pressed]="d.ground === ground.key" (click)="store.patchDesign({ ground: ground.key })">
                        <span [style.background]="ground.bg"></span>{{ ground.label }}
                    </button>
                }
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Yazı tipi</h3>
            <label class="select">
                <span>Başlık</span>
                <select [value]="d.headFont" (change)="store.patchDesign({ headFont: $any($event.target).value })">
                    @for (font of headFonts; track font.key) {
                        <option [value]="font.key" [selected]="font.key === d.headFont">{{ font.label }}</option>
                    }
                </select>
            </label>
            <label class="select">
                <span>Gövde</span>
                <select [value]="d.bodyFont" (change)="store.patchDesign({ bodyFont: $any($event.target).value })">
                    @for (font of bodyFonts; track font.key) {
                        <option [value]="font.key" [selected]="font.key === d.bodyFont">{{ font.label }}</option>
                    }
                </select>
            </label>
            <p class="field-label">Başlık boyutu</p>
            <div class="seg">
                @for (option of headingScales; track option.key) {
                    <button type="button" [attr.aria-pressed]="d.headingScale === option.key" (click)="store.patchDesign({ headingScale: option.key })">{{ option.label }}</button>
                }
            </div>
        </section>

        <section class="group">
            <h3 class="group-title">Biçim</h3>
            @if (store.stored().content.clinic.logo) {
                <p class="field-label">Logo görünümü</p>
                <div class="seg">
                    @for (option of logoDisplays; track option.key) {
                        <button type="button" [attr.aria-pressed]="logoDisplay() === option.key" (click)="store.patchDesign({ logoDisplay: option.key })">{{ option.label }}</button>
                    }
                </div>
                @if (!d.logoDisplay) {
                    <p class="hint">Logonuzun biçimine göre seçildi: içinde adınız yazan geniş logolarda ad yanına tekrar yazılmaz.</p>
                }
            }
            <p class="field-label">Logo yerleşimi</p>
            <div class="seg">
                <button type="button" [attr.aria-pressed]="d.logoPlacement === 'sol'" (click)="store.patchDesign({ logoPlacement: 'sol' })">Solda</button>
                <button type="button" [attr.aria-pressed]="d.logoPlacement === 'orta'" (click)="store.patchDesign({ logoPlacement: 'orta' })">Ortada</button>
            </div>
            <p class="field-label">Köşeler</p>
            <div class="seg">
                @for (option of radii; track option.key) {
                    <button type="button" [attr.aria-pressed]="d.radius === option.key" (click)="store.patchDesign({ radius: option.key })">{{ option.label }}</button>
                }
            </div>
        </section>
    `,
    styles: [
        ...WIZARD_STYLES,
        `
            .base {
                display: flex;
                align-items: flex-start;
                gap: 10px;
                padding: 12px 14px;
                border-radius: 12px;
                background: var(--w-soft);
                font-size: 14px;
                line-height: 1.45;
            }

            .base .pi {
                margin-top: 3px;
            }

            .field-label {
                font-size: 13px;
                font-weight: 600;
            }
        `,
        `
            .palettes {
                display: grid;
                gap: 6px;
            }

            .palette {
                display: flex;
                align-items: center;
                gap: 12px;
                min-height: 48px;
                padding: 6px 12px 6px 6px;
                border: 1px solid var(--w-line);
                border-radius: 10px;
                background: var(--w-panel);
                color: var(--w-ink);
                font-family: inherit;
                font-size: 14px;
                font-weight: 600;
                text-align: left;
                cursor: pointer;
            }

            .palette[aria-pressed='true'],
            .ground[aria-pressed='true'] {
                border-color: var(--w-ink);
                box-shadow: inset 0 0 0 1px var(--w-ink);
            }

            .stripe {
                display: flex;
                flex: none;
                width: 96px;
                height: 34px;
                overflow: hidden;
                border: 1px solid var(--w-line);
                border-radius: 6px;
            }

            .stripe span {
                flex: 1;
            }

            .color-row {
                display: grid;
                grid-template-columns: 44px minmax(0, 1fr) 96px;
                align-items: center;
                gap: 12px;
            }

            .well {
                position: relative;
                display: block;
                width: 44px;
                height: 44px;
                overflow: hidden;
                border: 1px solid var(--w-line-strong);
                border-radius: 10px;
            }

            .well input {
                position: absolute;
                inset: -8px;
                width: 60px;
                height: 60px;
                padding: 0;
                border: 0;
                background: none;
                cursor: pointer;
            }

            .c-label {
                font-size: 14px;
                font-weight: 500;
            }
        `,
        `
            .hex {
                width: 100%;
                min-height: 44px;
                padding: 0 10px;
                border: 1px solid var(--w-line-strong);
                border-radius: 10px;
                background: var(--w-panel);
                color: var(--w-ink);
                font-family: ui-monospace, Consolas, monospace;
                font-size: 13px;
            }

            .grounds {
                display: flex;
                flex-wrap: wrap;
                gap: 6px;
            }

            .ground {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                min-height: 44px;
                padding: 0 12px 0 8px;
                border: 1px solid var(--w-line);
                border-radius: 10px;
                background: var(--w-panel);
                color: var(--w-ink);
                font-family: inherit;
                font-size: 13px;
                font-weight: 600;
                cursor: pointer;
            }

            .ground span {
                width: 24px;
                height: 24px;
                border: 1px solid var(--w-line-strong);
                border-radius: 6px;
            }

            .select {
                display: grid;
                gap: 6px;
                font-size: 13px;
                font-weight: 600;
            }

            select {
                width: 100%;
                min-height: 44px;
                padding: 0 10px;
                border: 1px solid var(--w-line-strong);
                border-radius: 10px;
                background: var(--w-panel);
                color: var(--w-ink);
                font-family: inherit;
                font-size: 15px;
            }
        `
    ]
})
export class BrandStepComponent {
    protected readonly store = inject(SiteBuilderStore);
    protected readonly design = computed(() => this.store.stored().design);
    protected readonly warnings = computed(() => colorWarnings(this.design()));
    /** Kliniğin seçimi; yoksa sitenin de uyguladığı oran kuralı. Oran okunana dek hiçbiri seçili görünmez. */
    protected readonly logoDisplay = computed(() => {
        const ratio = this.store.logoRatio();

        return this.design().logoDisplay ?? (ratio === null ? null : autoLogoDisplay(ratio));
    });
    protected readonly conceptName = computed(() => conceptByKey(this.design().conceptKey).name);

    protected readonly palettes = SITE_PALETTES;
    protected readonly colorFields = COLOR_FIELDS;
    protected readonly grounds = GROUNDS;
    protected readonly radii = RADIUS_OPTIONS;
    protected readonly headingScales = HEADING_SCALE_OPTIONS;
    protected readonly logoDisplays = LOGO_DISPLAY_OPTIONS;
    protected readonly headFonts = SITE_FONTS.filter((font) => font.forHeading);
    protected readonly bodyFonts = SITE_FONTS.filter((font) => font.forBody);

    protected groundBg(key: GroundKey): string {
        return GROUNDS.find((ground) => ground.key === key)!.bg;
    }

    protected isPalette(palette: SitePalette): boolean {
        const { colors, ground } = this.design();

        return ground === palette.ground && colors.primary === palette.colors.primary && colors.secondary === palette.colors.secondary && colors.accent === palette.colors.accent;
    }

    protected pickPalette(palette: SitePalette): void {
        this.store.patchDesign({ colors: palette.colors, ground: palette.ground });
    }

    protected setColor(key: keyof SiteColors, value: string): void {
        this.store.patchDesign({ colors: { ...this.design().colors, [key]: value } }, `color.${key}`);
    }

    protected setHex(key: keyof SiteColors, value: string): void {
        const hex = value.trim().toLowerCase();

        if (isHex(hex)) this.setColor(key, hex);
    }
}
