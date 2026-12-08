import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { SUPPLIER_ADDRESS_MAX, SUPPLIER_EMAIL_MAX, SUPPLIER_NAME_MAX, SUPPLIER_NOTES_MAX, SUPPLIER_PHONE_MAX, SUPPLIER_TAX_IDENTITY_MAX, type SupplierDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';

/**
 * Tedarikçi kartı formu (M5, `SUPPLIERS_API_CONTRACT.md` §3): ad zorunlu, diğerleri isteğe bağlı. VKN/TCKN sağlaması sunucudadır;
 * düzenlemede pasife alma geçmiş hareketleri silmez, yalnız yeni alış ve ödemeyi kapatır.
 */
@Component({
    selector: 'app-supplier-form',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ButtonModule, ToggleSwitchModule],
    template: `
        <form (ngSubmit)="submit()" class="grid grid-cols-12 gap-4" data-testid="supplier-form">
            <div class="col-span-12">
                <label for="spName" class="block text-sm font-medium text-muted-color mb-2">Ad / unvan *</label>
                <input id="spName" name="name" type="text" class="w-full p-inputtext p-component" [ngModel]="name()" (ngModelChange)="name.set($event)" [attr.maxlength]="nameMax" placeholder="Ör. Anadolu Veteriner Ecza Deposu" />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <label for="spTax" class="block text-sm font-medium text-muted-color mb-2">VKN / TCKN</label>
                <input
                    id="spTax"
                    name="taxIdentity"
                    type="text"
                    inputmode="numeric"
                    class="w-full p-inputtext p-component"
                    [ngModel]="taxIdentity()"
                    (ngModelChange)="taxIdentity.set($event)"
                    [attr.maxlength]="taxMax + 4"
                    placeholder="10 ya da 11 hane"
                />
            </div>
            <div class="col-span-12 sm:col-span-6">
                <label for="spPhone" class="block text-sm font-medium text-muted-color mb-2">Telefon</label>
                <input id="spPhone" name="phone" type="tel" class="w-full p-inputtext p-component" [ngModel]="phone()" (ngModelChange)="phone.set($event)" [attr.maxlength]="phoneMax" />
            </div>
            <div class="col-span-12">
                <label for="spEmail" class="block text-sm font-medium text-muted-color mb-2">E-posta</label>
                <input id="spEmail" name="email" type="email" class="w-full p-inputtext p-component" [ngModel]="email()" (ngModelChange)="email.set($event)" [attr.maxlength]="emailMax" />
            </div>
            <div class="col-span-12">
                <label for="spAddress" class="block text-sm font-medium text-muted-color mb-2">Adres</label>
                <textarea id="spAddress" name="address" rows="2" class="w-full p-inputtext p-component" [ngModel]="address()" (ngModelChange)="address.set($event)" [attr.maxlength]="addressMax"></textarea>
            </div>
            <div class="col-span-12">
                <label for="spNotes" class="block text-sm font-medium text-muted-color mb-2">Not</label>
                <textarea id="spNotes" name="notes" rows="2" class="w-full p-inputtext p-component" [ngModel]="notes()" (ngModelChange)="notes.set($event)" [attr.maxlength]="notesMax" placeholder="Ör. temsilci adı, ödeme günü"></textarea>
            </div>
            @if (supplier()) {
                <label class="col-span-12 flex items-center gap-2 text-sm" for="spActive">
                    <p-toggleswitch inputId="spActive" name="isActive" [ngModel]="isActive()" (ngModelChange)="isActive.set($event)" />
                    Aktif
                    @if (!isActive()) {
                        <span class="text-muted-color">· yeni alış ve ödeme yazılmaz; ekstre açık kalır</span>
                    }
                </label>
            }
            <div class="col-span-12 flex flex-wrap items-center justify-end gap-3">
                @if (error(); as err) {
                    <span class="text-danger text-sm mr-auto" role="alert">{{ err }}</span>
                }
                <button pButton type="button" severity="secondary" [text]="true" (click)="cancelled.emit()">Vazgeç</button>
                <button pButton type="submit" [disabled]="!canSubmit()" data-testid="supplier-save"><i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
            </div>
        </form>
    `
})
export class SupplierFormComponent implements OnInit {
    /** Düzenlenen tedarikçi; boşsa yeni kayıt. */
    readonly supplier = input<SupplierDto | null>(null);
    readonly saved = output<SupplierDto>();
    readonly cancelled = output<void>();

    private readonly service = inject(SuppliersService);

    protected readonly nameMax = SUPPLIER_NAME_MAX;
    protected readonly taxMax = SUPPLIER_TAX_IDENTITY_MAX;
    protected readonly phoneMax = SUPPLIER_PHONE_MAX;
    protected readonly emailMax = SUPPLIER_EMAIL_MAX;
    protected readonly addressMax = SUPPLIER_ADDRESS_MAX;
    protected readonly notesMax = SUPPLIER_NOTES_MAX;

    readonly name = signal('');
    readonly taxIdentity = signal('');
    readonly phone = signal('');
    readonly email = signal('');
    readonly address = signal('');
    readonly notes = signal('');
    readonly isActive = signal(true);
    readonly saving = signal(false);
    readonly error = signal<string | null>(null);

    readonly canSubmit = computed(() => !this.saving() && this.name().trim().length > 0);

    ngOnInit(): void {
        const s = this.supplier();

        if (s) {
            this.name.set(s.name);
            this.taxIdentity.set(s.taxIdentity ?? '');
            this.phone.set(s.phone ?? '');
            this.email.set(s.email ?? '');
            this.address.set(s.address ?? '');
            this.notes.set(s.notes ?? '');
            this.isActive.set(s.isActive);
        }
    }

    async submit(): Promise<void> {
        if (!this.canSubmit()) {
            return;
        }

        const body = {
            name: this.name().trim(),
            taxIdentity: this.taxIdentity().trim() || null,
            phone: this.phone().trim() || null,
            email: this.email().trim() || null,
            address: this.address().trim() || null,
            notes: this.notes().trim() || null,
            isActive: this.isActive()
        };
        const existing = this.supplier();

        this.saving.set(true);
        this.error.set(null);

        try {
            this.saved.emit(await firstValueFrom(existing ? this.service.update(existing.id, body) : this.service.create(body)));
        } catch (err: unknown) {
            this.error.set(panelHttpFailureMessage(err, 'Tedarikçi kaydedilemedi.'));
        } finally {
            this.saving.set(false);
        }
    }
}
