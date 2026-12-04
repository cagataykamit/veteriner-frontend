import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { AuthService } from '@/app/core/auth/auth.service';
import { CASH_REGISTERS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { cashRegisterKindFor, type CashRegisterDto, type CashRegisterKind } from '@/app/entities/cash-register/models/cash-register.model';
import { CashRegistersService } from '@/app/entities/cash-register/services/cash-registers.service';

const LABELS: Readonly<Record<CashRegisterKind, string>> = { Cash: 'Kasa *', Pos: 'POS hesabı', Bank: 'Banka hesabı' };
const HINTS: Readonly<Record<CashRegisterKind, { in: string; out: string }>> = {
    Cash: { in: 'Nakit bu kasaya girer.', out: 'Nakit bu kasadan çıkar.' },
    Pos: { in: 'Kart tahsilatı bu POS hesabına yazılır.', out: 'Tutar bu POS hesabından çıkar.' },
    Bank: { in: 'Havale bu banka hesabına yazılır.', out: 'Tutar bu banka hesabından çıkar.' }
};

/**
 * Tahsilat, iade ve giderde kasa/hesap seçimi (TIER-008, M3; `CASH_REGISTERS_API_CONTRACT.md` §4). Yöntemin hesap türü listelenir: nakitte
 * kasalar (birden fazlaysa sorulur, varsayılan Ana kasa), kartta POS, havalede banka hesapları (en az biri varsa sorulur, varsayılan türün
 * varsayılan hesabı). Kasa yönetimi paketi yoksa ya da sorulmuyorsa değer boştur; sunucu nakdi Ana kasaya, kartı/havaleyi varsayılan hesaba yazar.
 */
@Component({
    selector: 'app-cash-register-select',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, SelectModule],
    host: { '[class]': "visible() ? fieldClass() : 'hidden'" },
    template: `
        @if (visible() && kind(); as k) {
            <label [for]="inputId()" class="block text-sm font-medium text-muted-color mb-2">{{ labels[k] }}</label>
            <p-select
                [inputId]="inputId()"
                [options]="options()"
                optionLabel="name"
                optionValue="id"
                appendTo="body"
                placeholder="Hesapsız"
                [ngModel]="value()"
                (ngModelChange)="value.set($event)"
                [disabled]="disabled()"
                class="w-full"
                data-testid="cash-register-select"
            />
            <small class="text-muted-color block">{{ outgoing() ? hints[k].out : hints[k].in }}</small>
        }
    `
})
export class CashRegisterSelectComponent {
    readonly clinicId = input<string | null>(null);
    /** Ödeme yöntemi (`cash`, `Card`…); listelenen hesap türünü belirler. */
    readonly method = input<string | null>(null);
    readonly inputId = input('cashRegisterId');
    readonly disabled = input(false);
    /** İade ve giderde tutar hesaptan çıkar; alan altı açıklaması buna göre. */
    readonly outgoing = input(false);
    /** Görünürken yer aldığı ızgara hücresinin sınıfları; görünmezken bileşen yer kaplamaz. */
    readonly fieldClass = input('');
    /** Seçilen kasa/hesap; sorulmuyorsa boş (sunucu kuralı). */
    readonly value = model<string | null>(null);

    private readonly service = inject(CashRegistersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);

    protected readonly labels = LABELS;
    protected readonly hints = HINTS;
    readonly registers = signal<CashRegisterDto[]>([]);
    private readonly allowed = computed(() => this.ro.lockedPlanFeature('CashManagement') === null && this.auth.hasOperationClaim(CASH_REGISTERS_READ_CLAIM));
    readonly kind = computed(() => cashRegisterKindFor(this.method()));
    readonly options = computed(() => this.registers().filter((r) => r.kind === this.kind()));
    readonly visible = computed(() => {
        const count = this.options().length;

        return this.allowed() && (this.kind() === 'Cash' ? count > 1 : count > 0);
    });
    private seq = 0;

    constructor() {
        effect(() => {
            const clinicId = this.clinicId()?.trim() || null;
            const allowed = this.allowed();

            untracked(() => this.load(clinicId, allowed));
        });

        effect(() => {
            const visible = this.visible();
            const options = this.options();
            const preset = options.find((r) => (r.kind === 'Cash' ? r.isMain : r.isDefault))?.id ?? null;

            untracked(() => {
                if (!visible) {
                    this.value.set(null);
                } else if (!options.some((r) => r.id === this.value())) {
                    this.value.set(preset);
                }
            });
        });
    }

    private load(clinicId: string | null, allowed: boolean): void {
        const seq = ++this.seq;

        this.registers.set([]);

        if (!clinicId || !allowed) {
            return;
        }

        this.service.list(clinicId).subscribe({
            next: (rows) => seq === this.seq && this.registers.set(rows),
            // Liste okunamazsa hesap sorulmaz; sunucu kuralı uygulanır.
            error: () => seq === this.seq && this.registers.set([])
        });
    }
}
