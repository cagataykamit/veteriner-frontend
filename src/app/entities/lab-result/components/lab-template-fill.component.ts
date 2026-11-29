import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { LabTestCatalogService } from '@/app/entities/lab-result/services/lab-test-catalog.service';
import { appendLabTemplateLines, type LabResultLinesFormArray } from '@/app/entities/lab-result/utils/lab-result-lines-form.utils';

/**
 * "Şablondan doldur" (ADR-055 K5, süreç denetimi 22): seçili testin parametreleri hastanın türüne göre referans aralığıyla
 * sonuç satırı olarak eklenir; değerler boş gelir. Formda olan parametre yinelenmez.
 */
@Component({
    selector: 'app-lab-template-fill',
    standalone: true,
    imports: [ButtonModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="flex flex-wrap items-center gap-3">
            <button pButton type="button" severity="secondary" size="small" (click)="fill()" [disabled]="loading()" data-testid="lab-template-fill">
                <i class="p-button-icon" [class]="loading() ? 'pi pi-spin pi-spinner' : 'pi pi-list'"></i>Sonuç satırlarını şablondan doldur
            </button>
            @if (message()) {
                <small [class.text-danger]="failed()" [class.text-muted-color]="!failed()" role="status">{{ message() }}</small>
            }
        </div>
    `
})
export class LabTemplateFillComponent {
    readonly definitionId = input.required<string>();
    readonly petId = input<string | null>(null);
    readonly lines = input.required<LabResultLinesFormArray>();

    private readonly catalog = inject(LabTestCatalogService);

    readonly loading = signal(false);
    readonly message = signal<string | null>(null);
    readonly failed = signal(false);

    fill(): void {
        this.loading.set(true);
        this.message.set(null);
        this.catalog.template(this.definitionId(), this.petId()).subscribe({
            next: (t) => {
                const added = appendLabTemplateLines(this.lines(), t.lines);

                this.lines().markAsDirty();
                this.loading.set(false);
                this.failed.set(false);
                this.message.set(added > 0 ? `${added} satır eklendi; değerleri girin.` : 'Şablondaki parametrelerin hepsi formda var.');
            },
            error: (e: Error) => {
                this.loading.set(false);
                this.failed.set(true);
                this.message.set(e.message);
            }
        });
    }
}
