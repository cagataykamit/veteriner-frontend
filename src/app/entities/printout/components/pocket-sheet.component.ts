import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { DocumentSignatoryVm, PrintChipVm, PrintHeaderVm } from '@/app/entities/printout/models/printout.model';
import { signatoryDisplayName, signatoryNumbersLine } from '@/app/entities/printout/utils/printout.utils';

/**
 * Cep belgesinin A5 kâğıdı (B · Sıcak cep kartı): klinik başlığı, belge adı ve tarihi, hasta künyesi, gövde (içerik yansıtılır),
 * imza ve kaşe. Vurgu rengi kliniğin marka rengidir; Vetinity adı yazılmaz. Stil genel: `assets/layout/_pocket-doc.scss`.
 */
@Component({
    selector: 'app-pocket-sheet',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <article class="pocket-doc" [style.--c]="header().accentColor" data-testid="pocket-doc">
            <header class="brand">
                @if (header().logoUrl) {
                    <img class="brand-logo" [src]="header().logoUrl" alt="" />
                }
                <div class="brand-name">{{ header().clinicName }}</div>
                @if (header().infoLine) {
                    <div class="brand-info">{{ header().infoLine }}</div>
                }
                <div class="brand-rule"></div>
            </header>

            <div class="hello">
                <h1>
                    <small>{{ kind() }}</small
                    >{{ title() }}
                </h1>
                <div class="date">
                    {{ dateLabel() }}<b>{{ dateValue() }}</b>
                    @if (documentNumber()) {
                        <span class="doc-no" data-testid="pocket-doc-number">No: {{ documentNumber() }}</span>
                    }
                </div>
            </div>
            @if (chips().length > 0) {
                <div class="chips">
                    @for (chip of chips(); track $index) {
                        <span class="chip"
                            >{{ chip.prefix }}
                            @if (chip.strong) {
                                <b>{{ chip.strong }}</b>
                            }
                            {{ chip.text }}</span
                        >
                    }
                </div>
            }

            <ng-content />

            <footer class="foot">
                <div class="sign" data-testid="pocket-signature">
                    <b>{{ signatoryName() }}</b>
                    @if (signatoryNumbers()) {
                        {{ signatoryNumbers() }}<br />
                    }
                    Hekim · imza
                    @if (eReceteNumber()) {
                        <br />e-Reçete no: {{ eReceteNumber() }}
                        <span class="official" data-testid="pocket-e-recete-note">Bu belge bilgilendirme amaçlıdır; resmî e-reçete HBS'dedir.</span>
                    }
                </div>
                <div class="kase">Kaşe</div>
            </footer>
        </article>
    `
})
export class PocketSheetComponent {
    readonly header = input.required<PrintHeaderVm>();
    /** Belge adı, başlığın üstünde küçük: "Reçete", "Aşı kartı", "Muayene özeti". */
    readonly kind = input.required<string>();
    readonly title = input.required<string>();
    /** Sağ üstte küçük üst satır ("Tarih") ve altında kalın değer ("06.12.2026"). */
    readonly dateLabel = input<string>('');
    readonly dateValue = input<string>('');
    readonly documentNumber = input<string | null>(null);
    readonly chips = input<PrintChipVm[]>([]);
    /** Bilinmiyorsa `null`: imza alanı adsız kalır. */
    readonly signatory = input<DocumentSignatoryVm | null>(null);
    /** HBS'e girilmiş e-Reçete numarası; yoksa satır ve not basılmaz. */
    readonly eReceteNumber = input<string | null>(null);

    protected readonly signatoryName = computed(() => signatoryDisplayName(this.signatory()) ?? '');
    protected readonly signatoryNumbers = computed(() => signatoryNumbersLine(this.signatory()));
}
