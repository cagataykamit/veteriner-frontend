import { ChangeDetectionStrategy, Component, computed, effect, inject, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { ClientSearchComponent } from '@/app/entities/client/components/client-search.component';
import { DeviceResultPreviewComponent } from '@/app/entities/device/components/device-result-preview.component';
import { DEVICE_RESULT_KIND_IMAGE, type DeviceResultDetailDto, type DeviceResultListItemDto } from '@/app/entities/device/models/device.model';
import { DeviceResultsService } from '@/app/entities/device/services/device-results.service';
import { deviceResultKindLabel } from '@/app/entities/device/utils/device-labels.utils';
import { PetSearchComponent } from '@/app/entities/pet/components/pet-search.component';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { fileNameFromContentDisposition, triggerBlobDownload } from '@/app/shared/utils/file-download.utils';
import { formatDateTimeDisplay } from '@/app/shared/utils/date.utils';

/** Diyaloğun açıldığı iş: ayrıntı (değerler ve ham içerik), hastaya bağlama ya da yok sayma. */
export type DeviceResultDialogMode = 'detail' | 'link' | 'dismiss';

/** Bağlama ya da yok saymanın sonucu; sayfa listeyi yeniler ve kısa bildirim gösterir. */
export interface DeviceResultDialogOutcome {
    readonly kind: 'linked' | 'dismissed';
    readonly item: DeviceResultListItemDto;
}

const NOTE_MAX = 500;

/**
 * Eşleşmeyen cihaz sonucunun ayrıntısı, hastaya bağlanması ve yok sayılması (`DEVICE_INTEGRATION_API_CONTRACT.md` §5). Açılınca
 * ayrıntı (`GET {id}`) okunur; bağlama ve yok saymada onun `rowVersion`'ı gönderilir, başkası önce davrandıysa sunucu 409 verir.
 * Hasta seçimi formlardaki müşteri → hasta seçicileriyle yapılır (aynı adlı hastalar karışmasın). Ayrıştırılamayan (ham) sonuç
 * bağlanamaz, yalnız yok sayılır. Yetki (`DeviceResults.Manage`) denetimi rota korumasındadır.
 */
@Component({
    selector: 'app-device-result-dialog',
    standalone: true,
    imports: [FormsModule, ButtonModule, DialogModule, TextareaModule, ClientSearchComponent, PetSearchComponent, DeviceResultPreviewComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [header]="header()" [modal]="true" [visible]="!!item()" (visibleChange)="$event || close()" [style]="{ width: 'min(44rem, 96vw)' }" [draggable]="false" [closable]="!saving()" [dismissableMask]="!saving()">
            @if (item(); as r) {
                <dl class="grid grid-cols-12 gap-x-3 gap-y-2 m-0 mb-4 text-sm" data-testid="device-result-summary">
                    <dt class="col-span-5 sm:col-span-4 text-muted-color">Cihaz</dt>
                    <dd class="col-span-7 sm:col-span-8 m-0 break-words">{{ kindLabel(r) }} · {{ r.deviceName }}{{ r.bridgeName ? ' (' + r.bridgeName + ')' : '' }}</dd>
                    <dt class="col-span-5 sm:col-span-4 text-muted-color">Geliş</dt>
                    <dd class="col-span-7 sm:col-span-8 m-0">{{ fmt(r.receivedAtUtc) }}</dd>
                    <dt class="col-span-5 sm:col-span-4 text-muted-color">Cihazdaki hasta</dt>
                    <dd class="col-span-7 sm:col-span-8 m-0 break-words">{{ devicePatient(r) }}</dd>
                    <dt class="col-span-5 sm:col-span-4 text-muted-color">Aday numaralar</dt>
                    <dd class="col-span-7 sm:col-span-8 m-0 font-mono break-words">{{ r.candidateCodes.length ? r.candidateCodes.join(', ') : '—' }}</dd>
                    @if (r.testName) {
                        <dt class="col-span-5 sm:col-span-4 text-muted-color">Test</dt>
                        <dd class="col-span-7 sm:col-span-8 m-0 break-words">{{ r.testName }}</dd>
                    }
                </dl>

                @if (!r.isParsed) {
                    <p class="mt-0 mb-4 rounded-border border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200" role="note" data-testid="device-result-raw-only">
                        Biçim henüz çözülemiyor; yalnız ham saklandı. Bu sonuç hastaya bağlanamaz. Değerleri hasta kartına elle girip bu kaydı yok sayabilirsiniz.
                    </p>
                }

                @if (detailLoading()) {
                    <p class="text-sm text-muted-color m-0 mb-3">Ayrıntı yükleniyor…</p>
                } @else if (detailError(); as e) {
                    <p class="text-sm text-danger m-0 mb-3" role="alert">{{ e }}</p>
                }

                @switch (mode()) {
                    @case ('detail') {
                        @if (isImage(r) && r.hasPreview) {
                            <div class="mb-4"><app-device-result-preview [resultId]="r.id" [size]="240" [alt]="kindLabel(r) + ' önizlemesi'" /></div>
                        }
                        @if (detail(); as d) {
                            @if (d.lines.length > 0) {
                                <div class="overflow-x-auto mb-3">
                                    <table class="w-full text-sm border-collapse" data-testid="device-result-lines">
                                        <thead>
                                            <tr class="text-left text-muted-color">
                                                <th class="py-1 pr-3 font-medium">Parametre</th>
                                                <th class="py-1 pr-3 font-medium">Değer</th>
                                                <th class="py-1 pr-3 font-medium">Referans</th>
                                                <th class="py-1 font-medium">İşaret</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            @for (l of d.lines; track $index) {
                                                <tr class="border-t border-surface-200 dark:border-surface-700">
                                                    <td class="py-1 pr-3">{{ l.name || l.code || '—' }}</td>
                                                    <td class="py-1 pr-3 tabular-nums whitespace-nowrap">{{ l.value ?? '—' }} {{ l.unit ?? '' }}</td>
                                                    <td class="py-1 pr-3 tabular-nums">{{ l.referenceRange || '—' }}</td>
                                                    <td class="py-1">{{ l.flag || '' }}</td>
                                                </tr>
                                            }
                                        </tbody>
                                    </table>
                                </div>
                            }
                            @if (d.text) {
                                <h6 class="m-0 mb-1 field-label">Metin</h6>
                                <p class="mt-0 mb-3 whitespace-pre-wrap break-words text-sm">{{ d.text }}</p>
                            }
                        }
                        <button pButton type="button" size="small" severity="secondary" [outlined]="true" [disabled]="downloading()" (click)="downloadRaw(r)" data-testid="device-result-raw"><i [class]="downloading() ? 'pi pi-spin pi-spinner' : 'pi pi-download'"></i>Ham içeriği indir</button>
                    }
                    @case ('link') {
                        <p class="mt-0 mb-3 text-sm text-muted-color">Sonucun ait olduğu hastayı seçin. Lab sonucu yeni bir lab kaydı olarak, görüntü hastanın görüntüleme kaydına eklenir.</p>
                        <div class="grid grid-cols-12 gap-3">
                            <div class="col-span-12 sm:col-span-6">
                                <label for="drClientId" class="block text-sm font-medium text-muted-color mb-2">Müşteri</label>
                                <app-client-search inputId="drClientId" [ngModel]="clientId()" (ngModelChange)="onClientChange($event)" />
                            </div>
                            <div class="col-span-12 sm:col-span-6">
                                <label for="drPetId" class="block text-sm font-medium text-muted-color mb-2">Hasta</label>
                                <app-pet-search inputId="drPetId" [clientId]="clientId()" [ngModel]="petId()" (ngModelChange)="petId.set($event)" />
                            </div>
                        </div>
                    }
                    @case ('dismiss') {
                        <p class="mt-0 mb-3 text-sm text-muted-color">Yok sayılan sonuç kutudan çıkar; silinmez, hiçbir hastaya bağlanmaz. Geri alınamaz.</p>
                        <label for="drNote" class="block text-sm font-medium text-muted-color mb-2">Not (isteğe bağlı)</label>
                        <textarea id="drNote" pTextarea rows="3" class="w-full" [maxlength]="noteMax" [ngModel]="note()" (ngModelChange)="note.set($event)" placeholder="Örn. deneme ölçümü, tekrar gönderildi" data-testid="device-result-note"></textarea>
                    }
                }

                @if (actionError(); as e) {
                    <p class="text-danger mt-3 mb-0" role="alert">{{ e }}</p>
                }
            }
            <ng-template #footer>
                @if (item(); as r) {
                    @switch (mode()) {
                        @case ('detail') {
                            <button pButton type="button" severity="secondary" (click)="close()">Kapat</button>
                            <button pButton type="button" severity="secondary" [outlined]="true" (click)="mode.set('dismiss')" data-testid="device-result-to-dismiss"><i class="pi pi-eye-slash"></i>Yok say</button>
                            <button pButton type="button" [disabled]="!r.isParsed" (click)="mode.set('link')" data-testid="device-result-to-link"><i class="pi pi-link"></i>Hastaya bağla</button>
                        }
                        @case ('link') {
                            <button pButton type="button" severity="secondary" [disabled]="saving()" (click)="close()">Vazgeç</button>
                            <button pButton type="button" [disabled]="!canLink()" (click)="link(r)" data-testid="device-result-link-submit"><i [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-link'"></i>Hastaya bağla</button>
                        }
                        @case ('dismiss') {
                            <button pButton type="button" severity="secondary" [disabled]="saving()" (click)="close()">Vazgeç</button>
                            <button pButton type="button" severity="danger" [disabled]="saving() || detailLoading()" (click)="dismiss(r)" data-testid="device-result-dismiss-submit"><i [class]="saving() ? 'pi pi-spin pi-spinner' : 'pi pi-eye-slash'"></i>Yok say</button>
                        }
                    }
                }
            </ng-template>
        </p-dialog>
    `
})
export class DeviceResultDialogComponent {
    /** Açık kayıt; `null` iken diyalog kapalı. */
    readonly item = model<DeviceResultListItemDto | null>(null);
    readonly mode = model<DeviceResultDialogMode>('detail');
    readonly done = output<DeviceResultDialogOutcome>();

    private readonly service = inject(DeviceResultsService);
    readonly noteMax = NOTE_MAX;

    readonly detail = signal<DeviceResultDetailDto | null>(null);
    readonly detailLoading = signal(false);
    readonly detailError = signal<string | null>(null);
    readonly clientId = signal('');
    readonly petId = signal('');
    readonly note = signal('');
    readonly saving = signal(false);
    readonly downloading = signal(false);
    readonly actionError = signal<string | null>(null);

    readonly header = computed(() => ({ detail: 'Cihaz sonucu', link: 'Hastaya bağla', dismiss: 'Sonucu yok say' })[this.mode()]);
    readonly canLink = computed(() => !this.saving() && !this.detailLoading() && !!this.petId() && !!this.item()?.isParsed);
    readonly kindLabel = deviceResultKindLabel;
    readonly fmt = (utc: string) => formatDateTimeDisplay(utc);

    constructor() {
        effect(() => {
            const r = this.item();

            untracked(() => this.reset(r));
        });
    }

    isImage(r: DeviceResultListItemDto): boolean {
        return r.kind === DEVICE_RESULT_KIND_IMAGE;
    }

    devicePatient(r: DeviceResultListItemDto): string {
        const parts = [r.devicePatientName, r.devicePatientId ? `kimlik ${r.devicePatientId}` : null].filter((x): x is string => !!x?.trim());

        return parts.length ? parts.join(' · ') : 'Cihazda hasta bilgisi yok';
    }

    onClientChange(id: string): void {
        this.clientId.set(id ?? '');
        this.petId.set('');
    }

    close(): void {
        if (!this.saving()) {
            this.item.set(null);
        }
    }

    link(r: DeviceResultListItemDto): void {
        if (!this.canLink()) {
            return;
        }

        this.run(this.service.link(r.id, this.petId(), this.detail()?.rowVersion), 'linked', 'Sonuç hastaya bağlanamadı.');
    }

    dismiss(r: DeviceResultListItemDto): void {
        this.run(this.service.dismiss(r.id, this.note(), this.detail()?.rowVersion), 'dismissed', 'Sonuç yok sayılamadı.');
    }

    downloadRaw(r: DeviceResultListItemDto): void {
        this.downloading.set(true);
        this.actionError.set(null);
        this.service.raw(r.id).subscribe({
            next: (res) => {
                this.downloading.set(false);
                triggerBlobDownload(res.body ?? new Blob(), fileNameFromContentDisposition(res.headers.get('Content-Disposition')) ?? `cihaz-sonucu-${r.id}`);
            },
            error: (e: unknown) => {
                this.downloading.set(false);
                this.actionError.set(panelHttpFailureMessage(e, 'Ham içerik indirilemedi.'));
            }
        });
    }

    private run(request: ReturnType<DeviceResultsService['link']>, kind: DeviceResultDialogOutcome['kind'], fallback: string): void {
        this.saving.set(true);
        this.actionError.set(null);
        request.subscribe({
            next: (item) => {
                this.saving.set(false);
                this.item.set(null);
                this.done.emit({ kind, item });
            },
            error: (e: unknown) => {
                this.saving.set(false);
                this.actionError.set(panelHttpFailureMessage(e, fallback));
            }
        });
    }

    private reset(r: DeviceResultListItemDto | null): void {
        this.detail.set(null);
        this.detailError.set(null);
        this.actionError.set(null);
        this.clientId.set('');
        this.petId.set('');
        this.note.set('');

        if (!r) {
            return;
        }

        this.detailLoading.set(true);
        this.service.getById(r.id).subscribe({
            next: (d) => {
                if (this.item()?.id === r.id) {
                    this.detail.set(d);
                    this.detailLoading.set(false);
                }
            },
            error: (e: unknown) => {
                if (this.item()?.id === r.id) {
                    this.detailError.set(panelHttpFailureMessage(e, 'Ayrıntı yüklenemedi.'));
                    this.detailLoading.set(false);
                }
            }
        });
    }
}
