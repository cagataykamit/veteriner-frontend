import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { PORTAL_ERROR_CODES, PORTAL_ERROR_MESSAGES } from '@portal/app/core/errors/portal-errors';
import { portalLoad } from '@portal/app/shared/data/portal-load';
import { formatPortalDay } from '@portal/app/shared/format/portal-date';
import { LAB_VALUE_FLAG_LABELS } from '@portal/app/shared/format/portal-labels';
import { PortalErrorState, PortalSkeleton } from '@portal/app/shared/ui/portal-states.component';
import { PortalResultFiles } from './portal-result-files.component';
import { PortalLabValue, PortalResultFile, PortalResultRouteKind, PortalResultsApi } from './portal-results.api';

/** Lab ve görüntüleme sonucunun ortak görünümü; lab'a özgü alanlar görüntülemede boştur. */
interface PortalResultView {
    readonly eyebrow: string;
    readonly title: string;
    readonly dateUtc: string;
    readonly clinicName: string;
    readonly ownerNote: string | null;
    readonly resultText: string | null;
    readonly lines: readonly PortalLabValue[];
    readonly files: readonly PortalResultFile[];
}

const NUMBER = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 4 });

/** Referans aralığı metni: "12 – 17 g/dL", tek uçluysa "≥ 12" / "≤ 17"; aralık yoksa boş. */
export function referenceText(line: PortalLabValue): string {
    const unit = line.unit ? ` ${line.unit}` : '';

    if (line.referenceLow != null && line.referenceHigh != null) {
        return `${NUMBER.format(line.referenceLow)} – ${NUMBER.format(line.referenceHigh)}${unit}`;
    }

    if (line.referenceLow != null) {
        return `≥ ${NUMBER.format(line.referenceLow)}${unit}`;
    }

    return line.referenceHigh != null ? `≤ ${NUMBER.format(line.referenceHigh)}${unit}` : '';
}

/**
 * Hekimin paylaştığı sonuç (ADR-031 AK-8 eki, PORTAL-012; sözleşme §15.4): lab sonucunda değerler, referans aralığı ve yüksek/düşük
 * işareti (sunucuda hesaplanır, tanı değildir), sonuç metni; görüntülemede tür ve tarih. İkisinde de hekimin sahibe notu ve dosyalar.
 * Hekim yorumu ve klinik içi notlar sunucudan gelmez. Paylaşım kaldırılmışsa 404 anlaşılır bir metinle gösterilir.
 */
@Component({
    selector: 'portal-result-detail',
    standalone: true,
    imports: [PortalErrorState, PortalSkeleton, PortalResultFiles],
    changeDetection: ChangeDetectionStrategy.OnPush,
    styles: `
        .result-eyebrow {
            margin: 0;
            font-size: 0.8125rem;
            font-weight: 600;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            color: var(--portal-text-muted);
        }
        .result-value {
            margin: 0;
            font-size: 1.125rem;
            font-variant-numeric: tabular-nums;
        }
        .result-value strong {
            font-weight: 700;
        }
    `,
    template: `
        <div class="portal-stack">
            @if (!validKind()) {
                <h1 class="portal-title">Sonuç</h1>
                <portal-error-state [message]="notFoundMessage" [retryLabel]="null" />
            } @else {
                @switch (result.state()) {
                    @case ('loading') {
                        <h1 class="sr-only">Sonuç</h1>
                        <portal-skeleton [rows]="2" message="Sonuç yükleniyor…" />
                    }
                    @case ('error') {
                        <h1 class="portal-title">Sonuç</h1>
                        <portal-error-state [message]="result.error()" (retry)="result.retry()" />
                    }
                    @default {
                        @if (result.data(); as r) {
                            <div class="portal-page-head">
                                <p class="result-eyebrow">{{ r.eyebrow }}</p>
                                <h1 class="portal-title">{{ r.title }}</h1>
                                <p class="portal-muted" data-testid="result-meta">{{ day(r.dateUtc) }} · {{ r.clinicName }}</p>
                            </div>

                            @if (r.ownerNote) {
                                <section class="portal-card" aria-labelledby="result-note-title" data-testid="result-owner-note">
                                    <h2 id="result-note-title" class="portal-subtitle">Hekiminizin notu</h2>
                                    <p class="portal-prewrap">{{ r.ownerNote }}</p>
                                </section>
                            }

                            @if (r.lines.length) {
                                <section class="portal-stack portal-section" aria-labelledby="result-values-title">
                                    <h2 id="result-values-title" class="portal-subtitle">Değerler</h2>
                                    <ul class="portal-list" data-testid="result-values">
                                        @for (line of r.lines; track $index) {
                                            <li class="portal-row" [class.portal-row--attention]="outOfRange(line)" data-testid="result-value">
                                                <div class="portal-row-head">
                                                    <p class="portal-row-title">{{ line.parameterName }}</p>
                                                    @if (outOfRange(line)) {
                                                        <span class="portal-badge portal-badge--warning" data-testid="result-flag">{{ flagLabel(line) }}</span>
                                                    }
                                                </div>
                                                <p class="result-value"><strong>{{ number(line.value) }}</strong> {{ line.unit ?? '' }}</p>
                                                @if (reference(line); as ref) {
                                                    <p class="portal-muted">Referans: {{ ref }}</p>
                                                }
                                            </li>
                                        }
                                    </ul>
                                    <div class="portal-note">
                                        <i class="fa-solid fa-circle-info" aria-hidden="true"></i>
                                        <p>Yüksek ve düşük işareti, değerin bu sonuçla gelen referans aralığına göre konumudur; tek başına tanı değildir. Sorularınız için kliniğinize danışın.</p>
                                    </div>
                                </section>
                            }

                            @if (r.resultText) {
                                <section class="portal-card" aria-labelledby="result-text-title">
                                    <h2 id="result-text-title" class="portal-subtitle">Sonuç</h2>
                                    <p class="portal-prewrap" data-testid="result-text">{{ r.resultText }}</p>
                                </section>
                            }

                            <portal-result-files [petId]="petId()" [kind]="routeKind()" [resultId]="resultId()" [files]="r.files" [title]="r.title" />
                        }
                    }
                }
            }
        </div>
    `
})
export class PortalResultDetailComponent {
    private readonly session = inject(PortalSessionService);
    private readonly api = inject(PortalResultsApi);

    /** Rota parametreleri (`pets/:petId/results/:kind/:resultId`). */
    readonly petId = input.required<string>();
    readonly kind = input.required<string>();
    readonly resultId = input.required<string>();

    readonly result = portalLoad<PortalResultView>();
    readonly validKind = computed(() => this.kind() === 'lab' || this.kind() === 'imaging');
    readonly routeKind = computed<PortalResultRouteKind>(() => (this.kind() === 'imaging' ? 'imaging' : 'lab'));
    readonly notFoundMessage = PORTAL_ERROR_MESSAGES[PORTAL_ERROR_CODES.resultNotFound];

    constructor() {
        effect(() => {
            const link = this.session.activeLink();
            const petId = this.petId();
            const resultId = this.resultId();
            const kind = this.routeKind();

            untracked(() => {
                if (link && this.validKind()) {
                    this.result.run(() => this.load(link.linkId, petId, kind, resultId));
                }
            });
        });
    }

    day(utc: string): string {
        return formatPortalDay(utc);
    }

    number(value: number): string {
        return NUMBER.format(value);
    }

    reference(line: PortalLabValue): string {
        return referenceText(line);
    }

    outOfRange(line: PortalLabValue): boolean {
        return line.flag === 'Low' || line.flag === 'High';
    }

    flagLabel(line: PortalLabValue): string {
        return line.flag ? LAB_VALUE_FLAG_LABELS[line.flag] : '';
    }

    private load(linkId: string, petId: string, kind: PortalResultRouteKind, resultId: string): Observable<PortalResultView> {
        if (kind === 'lab') {
            return this.api.lab(linkId, petId, resultId).pipe(
                map((r) => ({
                    eyebrow: 'Laboratuvar sonucu',
                    title: r.testName,
                    dateUtc: r.resultDateUtc,
                    clinicName: r.clinicName,
                    ownerNote: r.ownerNote,
                    resultText: r.resultText,
                    lines: r.lines,
                    files: r.files
                }))
            );
        }

        return this.api.imaging(linkId, petId, resultId).pipe(
            map((r) => ({
                eyebrow: 'Görüntüleme',
                title: r.title,
                dateUtc: r.performedAtUtc,
                clinicName: r.clinicName,
                ownerNote: r.ownerNote,
                resultText: null,
                lines: [],
                files: r.files
            }))
        );
    }
}
