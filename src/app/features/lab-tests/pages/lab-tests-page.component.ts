import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { forkJoin } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { DEFINITIONS_ROUTE } from '@/app/core/routing/panel-navigation';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { loadServiceProductOptions, type ServiceProductOption } from '@/app/entities/inventory/utils/service-product-options';
import { LabTestCatalogService, type LabTestDefinition, type LabTestDefinitionWrite } from '@/app/entities/lab-result/services/lab-test-catalog.service';
import type { SpeciesListItemVm } from '@/app/entities/species/models/species-vm.model';
import { SpeciesService } from '@/app/entities/species/services/species.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { AppStatusTagComponent } from '@/app/shared/ui/status-tag/app-status-tag.component';
import { DialogUnsavedChangesDirective } from '@/app/shared/ui/unsaved-changes/dialog-unsaved-changes.directive';
import { parseDecimalFormInput } from '@/app/shared/utils/decimal-form.utils';

type RangeGroup = FormGroup<{ speciesId: FormControl<string>; low: FormControl<string>; high: FormControl<string> }>;
type ParameterGroup = FormGroup<{
    code: FormControl<string>;
    name: FormControl<string>;
    unit: FormControl<string>;
    low: FormControl<string>;
    high: FormControl<string>;
    ranges: FormArray<RangeGroup>;
}>;

const NO_SERVICE = '';
const PARAMETERS_MAX = 60;

function text(n: number | null): string {
    return n == null ? '' : String(n).replace('.', ',');
}

function rangeGroup(speciesId = '', low: number | null = null, high: number | null = null): RangeGroup {
    return new FormGroup({
        speciesId: new FormControl(speciesId, { nonNullable: true, validators: Validators.required }),
        low: new FormControl(text(low), { nonNullable: true }),
        high: new FormControl(text(high), { nonNullable: true })
    });
}

function parameterGroup(p?: LabTestDefinition['parameters'][number]): ParameterGroup {
    return new FormGroup({
        code: new FormControl(p?.code ?? '', { nonNullable: true }),
        name: new FormControl(p?.name ?? '', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
        unit: new FormControl(p?.unit ?? '', { nonNullable: true, validators: Validators.maxLength(50) }),
        low: new FormControl(text(p?.referenceLow ?? null), { nonNullable: true }),
        high: new FormControl(text(p?.referenceHigh ?? null), { nonNullable: true }),
        ranges: new FormArray((p?.speciesRanges ?? []).map((r) => rangeGroup(r.speciesId, r.low, r.high)))
    });
}

/**
 * Lab testleri (ADR-056 K5, süreç denetimi 22): hazır şablonlar (Hemogram, Biyokimya; kedi ve köpek aralıklarıyla) ve kliniğin testleri.
 * Hazır şablon değişmez; "Kopyala ve düzenle" kliniğe ait kopya açar. Testi ücret hizmetine bağlamak, istemde "ücret bekliyor" kalemi doğurur.
 */
@Component({
    selector: 'app-lab-tests-page',
    standalone: true,
    imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, SelectModule, TableModule, AppPageHeaderComponent, AppLoadingStateComponent, AppErrorStateComponent, AppStatusTagComponent, DialogUnsavedChangesDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="card">
            <app-page-header title="Lab testleri" [categoryLink]="definitionsRoute" description="Lab isteminde katalogdan seçilen testler; sonuç satırları hastanın türüne göre referans aralığıyla dolar.">
                @if (canEdit) {
                    <button actions pButton type="button" (click)="openNew()" data-testid="lab-test-new"><i class="p-button-icon pi pi-plus"></i>Yeni test</button>
                }
            </app-page-header>

            @if (loading()) {
                <app-loading-state message="Lab testleri yükleniyor…" />
            } @else if (loadError()) {
                <app-error-state [detail]="loadError()!" (retry)="load()" />
            } @else {
                @if (actionError()) {
                    <p class="text-danger mt-0 mb-3" role="alert">{{ actionError() }}</p>
                }
                <p-table [value]="rows()" dataKey="id" styleClass="p-datatable-sm" [tableStyle]="{ 'min-width': '44rem' }">
                    <ng-template #header>
                        <tr>
                            <th>Test</th>
                            <th>Kategori</th>
                            <th class="text-right">Parametre</th>
                            <th>Ücret</th>
                            <th>Durum</th>
                            <th style="min-width: 10rem"></th>
                        </tr>
                    </ng-template>
                    <ng-template #body let-row>
                        <tr [attr.data-testid]="'lab-test-' + row.id">
                            <td class="font-medium">{{ row.name }}</td>
                            <td>{{ row.category || '—' }}</td>
                            <td class="text-right">{{ row.parameters.length }}</td>
                            <td class="text-sm">{{ serviceLabel(row.serviceProductId) }}</td>
                            <td>
                                @if (row.isSystem) {
                                    <app-status-tag label="Hazır şablon" severity="info" />
                                } @else {
                                    <app-status-tag [label]="row.isActive ? 'Aktif' : 'Pasif'" [severity]="row.isActive ? 'success' : 'secondary'" />
                                }
                            </td>
                            <td class="text-right">
                                @if (canEdit) {
                                    @if (row.isSystem) {
                                        <button pButton type="button" size="small" severity="secondary" (click)="copy(row)" [disabled]="busy()"><i class="p-button-icon pi pi-copy"></i>Kopyala ve düzenle</button>
                                    } @else {
                                        <button pButton type="button" size="small" severity="secondary" (click)="openEdit(row)"><i class="p-button-icon pi pi-pencil"></i>Düzenle</button>
                                    }
                                }
                            </td>
                        </tr>
                    </ng-template>
                </p-table>
            }
        </div>

        <p-dialog [appUnsavedChanges]="form.dirty" [header]="editingId() ? 'Lab testini düzenle' : 'Yeni lab testi'" [modal]="true" [(visible)]="dialogOpen" [style]="{ width: 'min(64.2858rem, 96vw)' }" [closable]="!busy()">
            <form [formGroup]="form" (ngSubmit)="save()" id="lab-test-form">
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 md:col-span-6">
                        <label for="lt-name" class="block text-sm font-medium text-muted-color mb-2">Ad *</label>
                        <input id="lt-name" class="w-full p-inputtext p-component" formControlName="name" maxlength="200" />
                    </div>
                    <div class="col-span-12 md:col-span-6">
                        <label for="lt-category" class="block text-sm font-medium text-muted-color mb-2">Kategori</label>
                        <input id="lt-category" class="w-full p-inputtext p-component" formControlName="category" maxlength="100" placeholder="ör. Hematoloji" />
                    </div>
                    <div class="col-span-12 md:col-span-8">
                        <label for="lt-service" class="block text-sm font-medium text-muted-color mb-2">Ücret</label>
                        <p-select inputId="lt-service" formControlName="serviceProductId" [options]="serviceOptions()" optionLabel="label" optionValue="value" [filter]="true" filterBy="label" appendTo="body" class="w-full" />
                        <small class="text-muted-color">Fiyatlı hizmet seçilirse bu testin istemi "ücret bekliyor" kalemi doğurur.</small>
                    </div>
                    @if (editingId()) {
                        <div class="col-span-12 md:col-span-4 flex items-center gap-2 md:mt-7">
                            <p-checkbox inputId="lt-active" formControlName="isActive" [binary]="true" />
                            <label for="lt-active">Aktif (istemde seçilebilir)</label>
                        </div>
                    }
                </div>

                <h6 class="mt-5 mb-2">Parametreler</h6>
                <div formArrayName="parameters" class="flex flex-col gap-3">
                    @for (p of parameters.controls; track p; let i = $index) {
                        <div class="border border-surface-200 dark:border-surface-700 rounded-border p-3" [formGroupName]="i">
                            <div class="grid grid-cols-12 gap-2 items-end">
                                <div class="col-span-12 md:col-span-4">
                                    <label [for]="'lt-p-name-' + i" class="block text-xs text-muted-color mb-1">Ad *</label>
                                    <input [id]="'lt-p-name-' + i" class="w-full p-inputtext p-component" formControlName="name" />
                                </div>
                                <div class="col-span-4 md:col-span-2">
                                    <label [for]="'lt-p-unit-' + i" class="block text-xs text-muted-color mb-1">Birim</label>
                                    <input [id]="'lt-p-unit-' + i" class="w-full p-inputtext p-component" formControlName="unit" />
                                </div>
                                <div class="col-span-4 md:col-span-2">
                                    <label [for]="'lt-p-low-' + i" class="block text-xs text-muted-color mb-1">Alt sınır</label>
                                    <input [id]="'lt-p-low-' + i" inputmode="decimal" class="w-full p-inputtext p-component" formControlName="low" />
                                </div>
                                <div class="col-span-4 md:col-span-2">
                                    <label [for]="'lt-p-high-' + i" class="block text-xs text-muted-color mb-1">Üst sınır</label>
                                    <input [id]="'lt-p-high-' + i" inputmode="decimal" class="w-full p-inputtext p-component" formControlName="high" />
                                </div>
                                <div class="col-span-12 md:col-span-2 flex gap-1 justify-end">
                                    <button pButton type="button" size="small" severity="secondary" [text]="true" (click)="addRange(i)" [attr.aria-label]="'Türe özel aralık ekle ' + (i + 1)"><i class="p-button-icon pi pi-plus"></i>Tür</button>
                                    <button pButton type="button" size="small" severity="secondary" [text]="true" (click)="removeParameter(i)" [attr.aria-label]="'Parametreyi kaldır ' + (i + 1)"><i class="p-button-icon pi pi-trash"></i></button>
                                </div>
                            </div>
                            @if (rangesOf(i).length > 0) {
                                <div formArrayName="ranges" class="mt-2 flex flex-col gap-2 md:ml-6">
                                    @for (r of rangesOf(i).controls; track r; let j = $index) {
                                        <div class="grid grid-cols-12 gap-2 items-center" [formGroupName]="j">
                                            <p-select class="col-span-12 md:col-span-4" formControlName="speciesId" [options]="speciesOptions()" optionLabel="label" optionValue="value" placeholder="Tür" appendTo="body" [ariaLabel]="'Tür ' + (j + 1)" />
                                            <input class="col-span-5 md:col-span-3 p-inputtext p-component" inputmode="decimal" formControlName="low" placeholder="Alt" [attr.aria-label]="'Türe özel alt sınır ' + (j + 1)" />
                                            <input class="col-span-5 md:col-span-3 p-inputtext p-component" inputmode="decimal" formControlName="high" placeholder="Üst" [attr.aria-label]="'Türe özel üst sınır ' + (j + 1)" />
                                            <button pButton type="button" class="col-span-2" size="small" severity="secondary" [text]="true" (click)="removeRange(i, j)" aria-label="Aralığı kaldır"><i class="p-button-icon pi pi-times"></i></button>
                                        </div>
                                    }
                                </div>
                            }
                        </div>
                    }
                </div>
                <button pButton type="button" class="mt-3" severity="secondary" size="small" (click)="addParameter()" [disabled]="parameters.length >= parametersMax"><i class="p-button-icon pi pi-plus"></i>Parametre ekle</button>

                @if (formError()) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ formError() }}</p>
                }
            </form>
            <ng-template #footer>
                <button pButton type="button" severity="secondary" (click)="dialogOpen.set(false)" [disabled]="busy()"><i class="p-button-icon pi pi-times"></i>Vazgeç</button>
                <button pButton type="submit" form="lab-test-form" [disabled]="busy()" data-testid="lab-test-save"><i class="p-button-icon" [class]="busy() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
            </ng-template>
        </p-dialog>
    `
})
export class LabTestsPageComponent implements OnInit {
    private readonly catalog = inject(LabTestCatalogService);
    private readonly products = inject(ProductService);
    private readonly species = inject(SpeciesService);

    readonly definitionsRoute = DEFINITIONS_ROUTE;
    readonly parametersMax = PARAMETERS_MAX;
    readonly canEdit = inject(AuthService).hasOperationClaim(CLINICS_UPDATE_CLAIM);

    readonly loading = signal(true);
    readonly loadError = signal<string | null>(null);
    readonly actionError = signal<string | null>(null);
    readonly formError = signal<string | null>(null);
    readonly busy = signal(false);
    readonly dialogOpen = signal(false);
    readonly editingId = signal<string | null>(null);

    readonly rows = signal<LabTestDefinition[]>([]);
    private readonly services = signal<ServiceProductOption[]>([]);
    private readonly speciesList = signal<SpeciesListItemVm[]>([]);

    readonly serviceOptions = computed(() => [{ value: NO_SERVICE, label: 'Ücret yok' }, ...this.services().map((s) => ({ value: s.value, label: s.label }))]);
    readonly speciesOptions = computed(() => this.speciesList().map((s) => ({ value: s.id, label: s.name })));

    readonly form = new FormGroup({
        name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
        category: new FormControl('', { nonNullable: true }),
        serviceProductId: new FormControl(NO_SERVICE, { nonNullable: true }),
        isActive: new FormControl(true, { nonNullable: true }),
        parameters: new FormArray<ParameterGroup>([])
    });

    get parameters(): FormArray<ParameterGroup> {
        return this.form.controls.parameters;
    }

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.loading.set(true);
        this.loadError.set(null);
        forkJoin({
            list: this.catalog.list(true),
            services: loadServiceProductOptions(this.products),
            species: this.species.getSpeciesList({ activeOnly: true })
        }).subscribe({
            next: ({ list, services, species }) => {
                this.rows.set([...list].sort((a, b) => Number(a.isSystem) - Number(b.isSystem) || a.name.localeCompare(b.name, 'tr-TR')));
                this.services.set(services);
                this.speciesList.set(species);
                this.loading.set(false);
            },
            error: (e: Error) => {
                this.loadError.set(e.message);
                this.loading.set(false);
            }
        });
    }

    serviceLabel(id: string | null): string {
        return id ? (this.services().find((s) => s.value === id)?.label ?? 'Hizmet') : '—';
    }

    rangesOf(i: number): FormArray<RangeGroup> {
        return this.parameters.at(i).controls.ranges;
    }

    openNew(): void {
        this.editingId.set(null);
        this.fill(null);
        this.dialogOpen.set(true);
    }

    openEdit(row: LabTestDefinition): void {
        this.editingId.set(row.id);
        this.fill(row);
        this.dialogOpen.set(true);
    }

    /** Hazır şablonun kliniğe ait kopyası açılır ve hemen düzenlenir. */
    copy(row: LabTestDefinition): void {
        this.busy.set(true);
        this.actionError.set(null);
        this.catalog.copy(row.id).subscribe({
            next: (copy) => {
                this.busy.set(false);
                this.rows.set([...this.rows(), copy].sort((a, b) => Number(a.isSystem) - Number(b.isSystem) || a.name.localeCompare(b.name, 'tr-TR')));
                this.openEdit(copy);
            },
            error: (e: Error) => {
                this.busy.set(false);
                this.actionError.set(e.message);
            }
        });
    }

    addParameter(): void {
        this.parameters.push(parameterGroup());
        this.form.markAsDirty();
    }

    removeParameter(i: number): void {
        this.parameters.removeAt(i);
        this.form.markAsDirty();
    }

    addRange(i: number): void {
        this.rangesOf(i).push(rangeGroup());
        this.form.markAsDirty();
    }

    removeRange(i: number, j: number): void {
        this.rangesOf(i).removeAt(j);
        this.form.markAsDirty();
    }

    save(): void {
        const value = this.toWrite();

        if (typeof value === 'string') {
            this.formError.set(value);

            return;
        }

        const id = this.editingId();

        this.busy.set(true);
        this.formError.set(null);
        (id ? this.catalog.update(id, value) : this.catalog.create(value)).subscribe({
            next: (saved) => {
                this.busy.set(false);
                this.form.markAsPristine();
                this.dialogOpen.set(false);
                this.rows.set([...this.rows().filter((r) => r.id !== saved.id), saved].sort((a, b) => Number(a.isSystem) - Number(b.isSystem) || a.name.localeCompare(b.name, 'tr-TR')));
            },
            error: (e: Error) => {
                this.busy.set(false);
                this.formError.set(e.message);
            }
        });
    }

    /** Formu istek gövdesine çevirir; geçersizse kullanıcıya gösterilecek metni döner. */
    toWrite(): LabTestDefinitionWrite | string {
        const v = this.form.getRawValue();

        if (!v.name.trim()) {
            return 'Test adı zorunludur.';
        }

        if (v.parameters.length === 0) {
            return 'En az bir parametre ekleyin.';
        }

        const parameters: LabTestDefinitionWrite['parameters'] = [];

        for (const [i, p] of v.parameters.entries()) {
            if (!p.name.trim()) {
                return `${i + 1}. parametrenin adı zorunludur.`;
            }

            const low = parseDecimalFormInput(p.low);
            const high = parseDecimalFormInput(p.high);

            if ((p.low.trim() && low === null) || (p.high.trim() && high === null)) {
                return `${p.name}: sınırlar sayı olmalıdır.`;
            }

            const ranges = [];

            for (const r of p.ranges) {
                const rl = parseDecimalFormInput(r.low);
                const rh = parseDecimalFormInput(r.high);

                if (!r.speciesId || (rl === null && rh === null)) {
                    return `${p.name}: türe özel aralıkta tür ve en az bir sınır girin.`;
                }

                ranges.push({ speciesId: r.speciesId, low: rl, high: rh });
            }

            parameters.push({ code: p.code.trim() || null, name: p.name.trim(), unit: p.unit.trim() || null, referenceLow: low, referenceHigh: high, speciesRanges: ranges });
        }

        return {
            name: v.name.trim(),
            category: v.category.trim() || null,
            serviceProductId: v.serviceProductId || null,
            parameters,
            isActive: v.isActive
        };
    }

    private fill(row: LabTestDefinition | null): void {
        this.formError.set(null);
        this.parameters.clear();
        (row?.parameters ?? [undefined]).forEach((p) => this.parameters.push(parameterGroup(p)));
        this.form.patchValue({
            name: row?.name ?? '',
            category: row?.category ?? '',
            serviceProductId: row?.serviceProductId ?? NO_SERVICE,
            isActive: row?.isActive ?? true
        });
        this.form.markAsPristine();
    }
}
