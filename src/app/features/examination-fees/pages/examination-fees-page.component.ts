import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { forkJoin } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CLINICS_UPDATE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { DEFINITIONS_ROUTE } from '@/app/core/routing/panel-navigation';
import { ExaminationFeeService } from '@/app/entities/examination/services/examination-fee.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { loadServiceProductOptions, type ServiceProductOption } from '@/app/entities/inventory/utils/service-product-options';
import type { AppointmentReasonVm } from '@/app/entities/online-booking/models/online-booking.model';
import { AppointmentReasonsService } from '@/app/entities/online-booking/services/online-booking.service';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import type { HasUnsavedChanges } from '@/app/shared/ui/unsaved-changes/unsaved-changes';

const NONE = '';

/**
 * Muayene ücretleri (ADR-055 K4, süreç denetimi 29): kliniğin varsayılan muayene ücreti ve randevu nedenine göre ücret.
 * Yeni muayenede ücret buradan önerilir ve "ücret bekliyor" kalemi olur. Değişiklik mevcut kalemlere dokunmaz.
 */
@Component({
    selector: 'app-examination-fees-page',
    standalone: true,
    imports: [FormsModule, RouterLink, ButtonModule, SelectModule, AppPageHeaderComponent, AppLoadingStateComponent, AppErrorStateComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="card max-w-4xl">
            <app-page-header
                title="Muayene ücretleri"
                [categoryLink]="definitionsRoute"
                description="Yeni muayenede önerilen ücret: randevu nedenine ücret tanımlıysa o, yoksa varsayılan. Ücret hizmet olarak Ürünler'de tanımlanır."
            />
            @if (loading()) {
                <app-loading-state message="Muayene ücretleri yükleniyor…" />
            } @else if (loadError()) {
                <app-error-state [detail]="loadError()!" (retry)="load()" />
            } @else {
                @if (services().length === 0) {
                    <p class="text-sm mt-0 mb-4" role="status">
                        Henüz hizmet tanımlı değil. <a routerLink="/panel/products/new" class="text-primary font-medium no-underline">Ürünler'de "Hizmet" türünde kayıt açın →</a>
                    </p>
                }
                <div class="mb-6">
                    <label for="fee-default" class="block text-sm font-medium text-muted-color mb-2">Varsayılan muayene ücreti</label>
                    <p-select inputId="fee-default" [options]="defaultOptions()" optionLabel="label" optionValue="value" [ngModel]="defaultId()" (ngModelChange)="setDefault($event)" [filter]="true" filterBy="label" [disabled]="!canEdit" class="w-full max-w-md" />
                    <small class="block mt-1 text-muted-color">Randevusuz muayenede ve ücreti tanımlanmamış nedenlerde kullanılır.</small>
                </div>

                <h6 class="mt-0 mb-2">Randevu nedenine göre</h6>
                @if (reasons().length === 0) {
                    <p class="text-sm text-muted-color m-0">Bu klinikte randevu nedeni yok.</p>
                } @else {
                    <div class="flex flex-col gap-3" data-testid="reason-fees">
                        @for (reason of reasons(); track reason.id) {
                            <div class="grid grid-cols-12 gap-3 items-center">
                                <label [for]="'fee-reason-' + reason.id" class="col-span-12 sm:col-span-5 text-sm font-medium">{{ reason.name }}</label>
                                <p-select
                                    class="col-span-12 sm:col-span-7 w-full"
                                    [inputId]="'fee-reason-' + reason.id"
                                    [options]="reasonOptions()"
                                    optionLabel="label"
                                    optionValue="value"
                                    [ngModel]="reasonFees()[reason.id] ?? ''"
                                    (ngModelChange)="setReasonFee(reason.id, $event)"
                                    [filter]="true"
                                    filterBy="label"
                                    [disabled]="!canEdit"
                                />
                            </div>
                        }
                    </div>
                }

                @if (saveError()) {
                    <p class="text-danger mt-4 mb-0" role="alert">{{ saveError() }}</p>
                }
                @if (savedNotice()) {
                    <p class="text-green-700 dark:text-green-400 mt-4 mb-0 text-sm" role="status">Kaydedildi. Yeni muayenelerde geçerli.</p>
                }
                @if (canEdit) {
                    <div class="mt-6">
                        <button pButton type="button" (click)="save()" [disabled]="saving() || !dirty()" data-testid="fees-save"><i class="p-button-icon" [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-check'"></i>Kaydet</button>
                    </div>
                }
            }
        </div>
    `
})
export class ExaminationFeesPageComponent implements OnInit, HasUnsavedChanges {
    private readonly auth = inject(AuthService);
    private readonly fees = inject(ExaminationFeeService);
    private readonly reasonsService = inject(AppointmentReasonsService);
    private readonly products = inject(ProductService);

    readonly definitionsRoute = DEFINITIONS_ROUTE;
    readonly canEdit = this.auth.hasOperationClaim(CLINICS_UPDATE_CLAIM);

    readonly loading = signal(true);
    readonly loadError = signal<string | null>(null);
    readonly saving = signal(false);
    readonly saveError = signal<string | null>(null);
    readonly savedNotice = signal(false);
    readonly dirty = signal(false);

    readonly services = signal<ServiceProductOption[]>([]);
    readonly reasons = signal<AppointmentReasonVm[]>([]);
    readonly defaultId = signal<string>(NONE);
    /** Neden → hizmet; boş = varsayılan uygulanır. */
    readonly reasonFees = signal<Record<string, string>>({});

    readonly defaultOptions = computed(() => [{ value: NONE, label: 'Varsayılan ücret yok' }, ...this.services().map((s) => ({ value: s.value, label: s.label }))]);
    readonly reasonOptions = computed(() => [{ value: NONE, label: 'Varsayılan ücret' }, ...this.services().map((s) => ({ value: s.value, label: s.label }))]);

    ngOnInit(): void {
        this.load();
    }

    hasUnsavedChanges(): boolean {
        return this.dirty();
    }

    load(): void {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId) {
            this.loadError.set('Önce çalıştığınız kliniği seçin.');
            this.loading.set(false);

            return;
        }

        this.loading.set(true);
        this.loadError.set(null);
        forkJoin({
            settings: this.fees.getClinicSettings(clinicId),
            reasons: this.reasonsService.list(clinicId),
            services: loadServiceProductOptions(this.products)
        }).subscribe({
            next: ({ settings, reasons, services }) => {
                this.services.set(services);
                this.reasons.set(reasons.filter((r) => r.isActive || settings.reasonFees.some((f) => f.appointmentReasonId === r.id)));
                this.defaultId.set(settings.defaultExaminationFeeProductId ?? NONE);
                this.reasonFees.set(Object.fromEntries(settings.reasonFees.map((f) => [f.appointmentReasonId, f.productId])));
                this.dirty.set(false);
                this.loading.set(false);
            },
            error: (e: Error) => {
                this.loadError.set(e.message);
                this.loading.set(false);
            }
        });
    }

    setDefault(value: string): void {
        this.defaultId.set(value ?? NONE);
        this.touch();
    }

    setReasonFee(reasonId: string, value: string): void {
        this.reasonFees.set({ ...this.reasonFees(), [reasonId]: value ?? NONE });
        this.touch();
    }

    save(): void {
        const clinicId = this.auth.getClinicId()?.trim();

        if (!clinicId) {
            return;
        }

        this.saving.set(true);
        this.saveError.set(null);
        this.fees
            .saveClinicSettings(clinicId, {
                defaultExaminationFeeProductId: this.defaultId() || null,
                reasonFees: Object.entries(this.reasonFees())
                    .filter(([, productId]) => !!productId)
                    .map(([appointmentReasonId, productId]) => ({ appointmentReasonId, productId }))
            })
            .subscribe({
                next: () => {
                    this.saving.set(false);
                    this.dirty.set(false);
                    this.savedNotice.set(true);
                },
                error: (e: Error) => {
                    this.saving.set(false);
                    this.saveError.set(e.message);
                }
            });
    }

    private touch(): void {
        this.dirty.set(true);
        this.savedNotice.set(false);
        this.saveError.set(null);
    }
}
