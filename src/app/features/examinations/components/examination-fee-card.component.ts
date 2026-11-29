import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { ExaminationFeeService, type ExaminationFeeStateVm } from '@/app/entities/examination/services/examination-fee.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { loadServiceProductOptions, type ServiceProductOption } from '@/app/entities/inventory/utils/service-product-options';

/** "Ücret yok" seçeneğinin değeri (select boş değeri `null` ile karışmasın). */
const NO_FEE = '__none__';

/**
 * Muayene ücreti (ADR-055 K4, süreç denetimi 29): kliniğin kuralından gelen ücret görünür ve ücrete çevrilene kadar değiştirilir.
 * Ücret "ücret bekliyor" kalemidir; resepsiyon çevirir. Çevrilmiş ya da ücretsiz sayılmış ücret kilitlidir.
 */
@Component({
    selector: 'app-examination-fee-card',
    standalone: true,
    imports: [FormsModule, SelectModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <section class="card mb-0" aria-labelledby="exam-fee-title" data-testid="examination-fee">
            <h5 id="exam-fee-title" class="mt-0 mb-2">Muayene ücreti</h5>
            @if (state(); as s) {
                @if (s.locked || !canEdit()) {
                    <p class="m-0 text-sm">
                        <span class="font-medium">{{ s.fee?.label ?? 'Ücret yok' }}</span>
                        <span class="block text-muted-color">{{ s.statusText }}</span>
                    </p>
                } @else {
                    <p-select
                        inputId="exam-fee"
                        [options]="options()"
                        optionLabel="label"
                        optionValue="value"
                        [ngModel]="selected()"
                        (ngModelChange)="change($event)"
                        [filter]="true"
                        filterBy="label"
                        [disabled]="saving()"
                        appendTo="body"
                        class="w-full"
                        ariaLabel="Muayene ücreti"
                    />
                    <small class="block mt-1 text-muted-color" data-testid="examination-fee-status">{{ s.statusText }}</small>
                }
            } @else if (!error()) {
                <p class="m-0 text-sm text-muted-color">Yükleniyor…</p>
            }
            @if (error()) {
                <p class="text-danger text-sm mt-2 mb-0" role="alert">{{ error() }}</p>
            }
        </section>
    `
})
export class ExaminationFeeCardComponent {
    readonly examinationId = input.required<string>();
    /** Muayene güncelleme yetkisi ve salt okunur olmayan kurum; değilse yalnız okunur. */
    readonly canEdit = input(false);
    /** Ücret değişti: muayene özeti (bekleyen ücret sayısı) yenilenmeli. */
    readonly changed = output<void>();

    private readonly fees = inject(ExaminationFeeService);
    private readonly products = inject(ProductService);

    readonly state = signal<ExaminationFeeStateVm | null>(null);
    readonly services = signal<ServiceProductOption[]>([]);
    readonly saving = signal(false);
    readonly error = signal<string | null>(null);

    readonly selected = computed(() => this.state()?.fee?.productId ?? NO_FEE);
    readonly options = computed(() => {
        const current = this.state()?.fee;
        const list = this.services().map((s) => ({ value: s.value, label: s.label }));

        // Pasife alınmış hizmet listede olmasa da seçili ücret görünür kalır.
        if (current && !list.some((o) => o.value === current.productId)) {
            list.unshift({ value: current.productId, label: current.label });
        }

        return [{ value: NO_FEE, label: 'Ücret yok' }, ...list];
    });

    constructor() {
        effect(() => {
            const id = this.examinationId();

            untracked(() => this.load(id));
        });
        loadServiceProductOptions(this.products).subscribe({ next: (s) => this.services.set(s), error: () => this.services.set([]) });
    }

    change(value: string): void {
        if (value === this.selected()) {
            return;
        }

        this.saving.set(true);
        this.error.set(null);
        this.fees.set(this.examinationId(), value === NO_FEE ? null : value).subscribe({
            next: (s) => {
                this.state.set(s);
                this.saving.set(false);
                this.changed.emit();
            },
            error: (e: Error) => {
                this.saving.set(false);
                this.error.set(e.message);
                // Seçim sunucudaki duruma döner.
                this.load(this.examinationId());
            }
        });
    }

    private load(id: string): void {
        this.fees.get(id).subscribe({
            next: (s) => this.state.set(s),
            error: (e: Error) => this.error.set(e.message)
        });
    }
}
