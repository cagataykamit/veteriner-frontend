import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '@/app/core/auth/auth.service';
import { LAB_RESULTS_CREATE_CLAIM, LAB_RESULTS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { DeviceCodeDisplayComponent } from '@/app/entities/device/components/device-code-display.component';
import { DeviceResultPreviewComponent } from '@/app/entities/device/components/device-result-preview.component';
import { DEVICE_RESULT_KIND_IMAGE, type DeviceResultListItemDto } from '@/app/entities/device/models/device.model';
import { DeviceCodesService } from '@/app/entities/device/services/device-codes.service';
import { DeviceResultsService } from '@/app/entities/device/services/device-results.service';
import { deviceResultContentText, deviceResultKindLabel } from '@/app/entities/device/utils/device-labels.utils';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';

const PAGE_SIZE = 5;

/**
 * Hasta kartında cihaz numarası ve cihazdan gelen sonuçlar (ADR-059). Numara kalıcıdır; cihazda hasta kimliği alanına yazılınca
 * sonuç bu hastaya kendiliğinden bağlanır. Bağlanan lab sonucu ve görüntü ayrıca lab ve görüntüleme bölümlerinde görünür; burada
 * yalnız cihazdan geldiği ve kayda geçiş bağlantısı gösterilir. Okuma izni (lab ya da görüntüleme) ve paket denetimi çağırandadır.
 */
@Component({
    selector: 'app-pet-device-section',
    standalone: true,
    imports: [RouterLink, ButtonModule, TrDateTimePipe, DeviceCodeDisplayComponent, DeviceResultPreviewComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <section class="card mb-0" aria-labelledby="pet-device-title" data-testid="pet-device-section">
            <h5 id="pet-device-title" class="mt-0 mb-3">Cihaz sonuçları</h5>

            @if (canReadCode) {
                <div class="mb-4 pb-4 border-b border-surface-200 dark:border-surface-700" data-testid="pet-device-code">
                    <h6 class="m-0 mb-1 field-label">Cihaz numarası</h6>
                    @if (codeLoading()) {
                        <p class="text-sm text-muted-color m-0">Yükleniyor…</p>
                    } @else if (code(); as c) {
                        <app-device-code-display [code]="c" />
                        <p class="mt-2 mb-0 text-sm text-muted-color">Cihazda hasta kimliği alanına bu numarayı yazın; sonuç bu hastaya kendiliğinden bağlanır.</p>
                    } @else {
                        <p class="mt-0 mb-2 text-sm text-muted-color">Bu hastanın henüz cihaz numarası yok. Numara bir kez verilir ve değişmez.</p>
                        @if (canAssign()) {
                            <button pButton type="button" size="small" [disabled]="assigning()" (click)="assign()" data-testid="pet-device-code-assign"><i class="pi pi-hashtag"></i>Cihaz numarası al</button>
                        }
                    }
                    @if (codeError(); as e) {
                        <p class="text-sm text-danger mt-2 mb-0" role="alert">{{ e }}</p>
                    }
                </div>
            }

            @if (loading()) {
                <p class="text-sm text-muted-color m-0">Yükleniyor…</p>
            } @else if (error(); as e) {
                <p class="text-sm text-danger m-0" role="alert">{{ e }}</p>
            } @else if (items().length === 0) {
                <p class="text-sm text-muted-color m-0">Cihazdan gelen sonuç yok.</p>
            } @else {
                <ul class="list-none m-0 p-0">
                    @for (item of items(); track item.id) {
                        <li class="flex items-center gap-3 py-2 border-b border-surface-200 dark:border-surface-700 last:border-b-0" data-testid="pet-device-result">
                            @if (isImage(item) && item.hasPreview) {
                                <app-device-result-preview [resultId]="item.id" [size]="56" [alt]="kindLabel(item) + ' önizlemesi'" />
                            } @else {
                                <span class="inline-flex items-center justify-center w-14 h-14 shrink-0 rounded-border bg-surface-100 dark:bg-surface-800" aria-hidden="true">
                                    <i [class]="isImage(item) ? 'pi pi-image text-muted-color' : 'pi pi-chart-bar text-muted-color'"></i>
                                </span>
                            }
                            <div class="min-w-0 flex-1">
                                @if (recordLink(item); as link) {
                                    <a [routerLink]="link" class="text-primary font-medium no-underline">{{ kindLabel(item) }} · {{ item.deviceName }}</a>
                                } @else {
                                    <span class="font-medium">{{ kindLabel(item) }} · {{ item.deviceName }}</span>
                                }
                                <span class="block text-sm text-muted-color break-words">{{ item.receivedAtUtc | trDateTime }} · {{ contentText(item) }}</span>
                                <span class="block text-xs text-muted-color">{{ item.matchedAutomatically ? 'Cihaz numarasıyla kendiliğinden bağlandı' : 'Elle bağlandı' }}</span>
                            </div>
                        </li>
                    }
                </ul>
                @if (total() > items().length) {
                    <p class="mt-2 mb-0 text-sm text-muted-color">Son {{ items().length }} sonuç gösteriliyor (toplam {{ total() }}). Tümü lab ve görüntüleme kayıtlarında.</p>
                }
            }
        </section>
    `
})
export class PetDeviceSectionComponent implements OnInit {
    readonly petId = input.required<string>();
    /** Yeni kayıt kapalı (silinen hasta): numara verilmez; liste okunur. */
    readonly entryClosed = input(false);

    private readonly results = inject(DeviceResultsService);
    private readonly codes = inject(DeviceCodesService);
    private readonly auth = inject(AuthService);
    private readonly ro = inject(TenantReadOnlyContextService);
    /** Numara okuma `LabResults.Read`, alma `LabResults.Create` ister (sözleşme §6). */
    readonly canReadCode = this.auth.hasOperationClaim(LAB_RESULTS_READ_CLAIM);
    private readonly canCreateCode = this.auth.hasOperationClaim(LAB_RESULTS_CREATE_CLAIM);

    readonly items = signal<DeviceResultListItemDto[]>([]);
    readonly total = signal(0);
    readonly loading = signal(true);
    readonly error = signal<string | null>(null);
    readonly code = signal<string | null>(null);
    readonly codeLoading = signal(false);
    readonly codeError = signal<string | null>(null);
    readonly assigning = signal(false);

    readonly kindLabel = deviceResultKindLabel;
    readonly contentText = deviceResultContentText;

    canAssign(): boolean {
        return this.canCreateCode && !this.entryClosed() && !this.ro.mutationBlocked();
    }

    ngOnInit(): void {
        this.results.list({ petId: this.petId(), page: 1, pageSize: PAGE_SIZE }).subscribe({
            next: (r) => {
                this.items.set([...r.items]);
                this.total.set(r.totalItems);
                this.loading.set(false);
            },
            error: (e: unknown) => {
                this.error.set(panelHttpFailureMessage(e, 'Cihaz sonuçları yüklenemedi.'));
                this.loading.set(false);
            }
        });

        if (this.canReadCode) {
            this.codeLoading.set(true);
            this.codes.petCode(this.petId()).subscribe({
                next: (c) => {
                    this.code.set(c?.code ?? null);
                    this.codeLoading.set(false);
                },
                error: (e: unknown) => {
                    this.codeError.set(panelHttpFailureMessage(e, 'Cihaz numarası yüklenemedi.'));
                    this.codeLoading.set(false);
                }
            });
        }
    }

    assign(): void {
        this.assigning.set(true);
        this.codeError.set(null);
        this.codes.assignPetCode(this.petId()).subscribe({
            next: (c) => {
                this.code.set(c.code);
                this.assigning.set(false);
            },
            error: (e: unknown) => {
                this.codeError.set(panelHttpFailureMessage(e, 'Cihaz numarası alınamadı.'));
                this.assigning.set(false);
            }
        });
    }

    isImage(item: DeviceResultListItemDto): boolean {
        return item.kind === DEVICE_RESULT_KIND_IMAGE;
    }

    /** Bağlı lab sonucuna ya da görüntüleme kaydına geçiş. */
    recordLink(item: DeviceResultListItemDto): string[] | null {
        if (item.labResultId) {
            return ['/panel/lab-results', item.labResultId];
        }

        return item.imagingRecordId ? ['/panel/imaging', item.imagingRecordId] : null;
    }
}
