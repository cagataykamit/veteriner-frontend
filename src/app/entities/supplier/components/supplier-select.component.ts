import { ChangeDetectionStrategy, Component, computed, inject, input, model, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { map } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXPENSES_CREATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { SupplierDto } from '@/app/entities/supplier/models/supplier.model';
import { SuppliersService } from '@/app/entities/supplier/services/suppliers.service';
import { type InlineCreateConfig, InlineCreateDirective } from '@/app/shared/forms/inline-create/inline-create.directive';
import { InlineCreateOptionComponent } from '@/app/shared/forms/inline-create/inline-create-option.component';

/**
 * Tedarikçi seçimi (M5): aktif tedarikçiler, ada göre arama; bulunamayan ad yerinde eklenir (gider giren, her pakette). Seçim isteğe
 * bağlıdır; boş bırakılırsa kayıt tedarikçiye yazılmaz. Seçilen tedarikçinin kaydı `selected` ile verilir (bakiye ipucu için).
 */
@Component({
    selector: 'app-supplier-select',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, SelectModule, InlineCreateDirective, InlineCreateOptionComponent],
    template: `
        <p-select
            [inputId]="inputId()"
            [name]="inputId()"
            [options]="options()"
            optionLabel="name"
            optionValue="id"
            [ngModel]="value()"
            (ngModelChange)="choose($event)"
            [placeholder]="placeholder()"
            [showClear]="true"
            [filter]="true"
            filterBy="name"
            filterPlaceholder="Ara…"
            [disabled]="disabled()"
            [loading]="loading()"
            [appInlineCreate]="supplierCreate()"
            appendTo="body"
            class="w-full"
            data-testid="supplier-select"
        >
            <ng-template #emptyfilter><app-inline-create-option /></ng-template>
            <ng-template #empty><app-inline-create-option emptyText="Henüz tedarikçi yok." /></ng-template>
        </p-select>
    `
})
export class SupplierSelectComponent implements OnInit {
    readonly inputId = input('supplier');
    readonly placeholder = input('Seçin (isteğe bağlı)');
    readonly disabled = input(false);
    readonly value = model<string | null>(null);
    readonly selected = output<SupplierDto | null>();

    private readonly service = inject(SuppliersService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);

    readonly options = signal<SupplierDto[]>([]);
    readonly loading = signal(false);

    readonly supplierCreate = computed<InlineCreateConfig>(() => ({
        canCreate: this.auth.hasOperationClaim(EXPENSES_CREATE_CLAIM) && !this.ro.mutationBlocked(),
        create: (name) =>
            this.service.create({ name: name.trim(), taxIdentity: null, phone: null, email: null, address: null, notes: null, isActive: true }).pipe(
                map((supplier) => {
                    this.options.update((rows) => [...rows, supplier]);
                    this.choose(supplier.id);

                    return supplier.id;
                })
            )
    }));

    ngOnInit(): void {
        this.loading.set(true);
        this.service.listActive().subscribe({
            next: (rows) => {
                this.loading.set(false);
                this.options.set(rows);
                this.selected.emit(this.find(this.value()));
            },
            error: () => {
                this.loading.set(false);
                this.options.set([]);
            }
        });
    }

    choose(id: string | null): void {
        this.value.set(id || null);
        this.selected.emit(this.find(id));
    }

    private find(id: string | null): SupplierDto | null {
        return id ? (this.options().find((s) => s.id === id) ?? null) : null;
    }
}
