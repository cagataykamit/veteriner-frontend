import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AI_SETTINGS_ROUTE } from '@/app/core/routing/panel-navigation';
import { AiStatusService } from '@/app/entities/ai/services/ai-status.service';

/**
 * Yapay zekâ giriş düğmesi ("Geçmişi özetle", "Notu alanlara ayır"): işin yanında durur, görünürlüğü `AiStatusService.entry()`
 * belirler. İzin yok / yapılandırılmamış → hiç çizilmez; klinikte kapalıyken yalnız ayarı açabilene Ayarlar bağlantısı;
 * kota doldu gibi geçici engelde soluk ve nedeni altında. Bütün AI girişleri bu bileşeni kullanır.
 */
@Component({
    selector: 'app-ai-entry-button',
    standalone: true,
    imports: [ButtonModule, RouterLink],
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'contents' },
    template: `
        @switch (entry().kind) {
            @case ('available') {
                <button pButton type="button" class="p-button-outlined p-button-secondary" [class.ai-entry-active]="active()" [attr.aria-pressed]="active()" (click)="pressed.emit()" data-testid="ai-entry-button">
                    <i class="pi pi-sparkles text-ai"></i>{{ label() }}
                </button>
            }
            @case ('disabled') {
                <span class="inline-flex flex-col items-end gap-1" data-testid="ai-entry-disabled">
                    <button pButton type="button" class="p-button-outlined p-button-secondary" [disabled]="true" [attr.aria-describedby]="reasonId"><i class="pi pi-sparkles"></i>{{ label() }}</button>
                    <small class="text-xs text-muted-color" [id]="reasonId">{{ reason() }}</small>
                </span>
            }
            @case ('enable-hint') {
                <small class="inline-flex items-center gap-1 text-xs text-muted-color" [attr.title]="label()" data-testid="ai-entry-enable-hint">
                    <i class="pi pi-sparkles"></i>Yapay zekâ kapalı ·
                    <a [routerLink]="settingsRoute" class="text-primary hover:underline">Ayarlar &gt; Yapay zekâ</a>'dan açabilirsiniz
                </small>
            }
        }
    `,
    styles: `
        .ai-entry-active {
            border-color: var(--p-ai-border-color);
            background: var(--p-ai-background);
        }
    `
})
export class AiEntryButtonComponent {
    private static nextId = 0;

    private readonly aiStatus = inject(AiStatusService);

    readonly label = input.required<string>();
    /** Panel bu iş için açıkken düğme mor zeminle işaretlenir. */
    readonly active = input(false);
    readonly pressed = output<void>();

    protected readonly entry = this.aiStatus.entry;
    protected readonly settingsRoute = AI_SETTINGS_ROUTE;
    protected readonly reasonId =`ai-entry-reason-${AiEntryButtonComponent.nextId++}`;

    constructor() {
        this.aiStatus.ensureLoaded();
    }

    protected reason(): string {
        const e = this.entry();

        return e.kind === 'disabled' ? e.reason : '';
    }
}
