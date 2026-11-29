import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { ExaminationFeeService, type ExaminationFeeOptionVm } from '@/app/entities/examination/services/examination-fee.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { loadServiceProductOptions, type ServiceProductOption } from '@/app/entities/inventory/utils/service-product-options';

/** Kullanıcının seçimi; `undefined` = dokunulmadı (sunucu kliniğin kuralını uygular, ADR-056 K4). */
export type ExaminationFeeChoice = { productId: string | null } | undefined;

const NO_FEE = '__none__';

/**
 * Yeni muayenede ücret seçimi: kliniğin kuralından gelen öneri seçili gelir. Dokunulmazsa sunucu aynı kuralı uygular
 * (geçmiş tarihli arşiv kaydında ücret önermez); değiştirilirse seçim açıkça gider, "Ücret yok" da bir seçimdir.
 */
@Component({
    selector: 'app-examination-fee-picker',
    standalone: true,
    imports: [FormsModule, SelectModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <section class="card mb-4" aria-labelledby="new-exam-fee-title" data-testid="examination-fee-picker">
            <h5 id="new-exam-fee-title" class="mt-0 mb-2">Muayene ücreti</h5>
            <p-select
                inputId="new-exam-fee"
                [options]="options()"
                optionLabel="label"
                optionValue="value"
                [ngModel]="selected()"
                (ngModelChange)="pick($event)"
                [filter]="true"
                filterBy="label"
                appendTo="body"
                class="w-full"
                ariaLabel="Muayene ücreti"
            />
            <small class="block mt-1 text-muted-color">
                @if (suggestion()) {
                    Kliniğin kuralından önerildi. Kaydedince "ücret bekliyor" kalemi olur; resepsiyon ücrete çevirir.
                } @else {
                    Klinikte muayene ücreti kuralı yok. Ayarlar → Tanımlar → Muayene ücretleri'nden tanımlanabilir.
                }
            </small>
        </section>
    `
})
export class ExaminationFeePickerComponent {
    readonly clinicId = input.required<string>();
    readonly appointmentId = input<string | null>(null);
    readonly visitId = input<string | null>(null);
    readonly choice = model<ExaminationFeeChoice>(undefined);

    private readonly fees = inject(ExaminationFeeService);
    private readonly products = inject(ProductService);

    readonly suggestion = signal<ExaminationFeeOptionVm | null>(null);
    readonly services = signal<ServiceProductOption[]>([]);

    readonly selected = computed(() => {
        const c = this.choice();

        return c === undefined ? (this.suggestion()?.productId ?? NO_FEE) : (c.productId ?? NO_FEE);
    });

    readonly options = computed(() => {
        const list = this.services().map((s) => ({ value: s.value, label: s.label }));
        const suggested = this.suggestion();

        if (suggested && !list.some((o) => o.value === suggested.productId)) {
            list.unshift({ value: suggested.productId, label: suggested.label });
        }

        return [{ value: NO_FEE, label: 'Ücret yok' }, ...list];
    });

    constructor() {
        effect(() => {
            const context = { clinicId: this.clinicId(), appointmentId: this.appointmentId(), visitId: this.visitId() };

            untracked(() => {
                if (!context.clinicId) {
                    return;
                }

                this.fees.getDefault(context).subscribe({ next: (s) => this.suggestion.set(s), error: () => this.suggestion.set(null) });
            });
        });
        loadServiceProductOptions(this.products).subscribe({ next: (s) => this.services.set(s), error: () => this.services.set([]) });
    }

    pick(value: string): void {
        this.choice.set({ productId: value === NO_FEE ? null : value });
    }
}
