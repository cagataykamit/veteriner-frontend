import { CommonModule } from '@angular/common';
import { Component, computed, inject, OnDestroy, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService, type MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { ToastModule } from 'primeng/toast';
import { type Observable, Subscription } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { EXAMINATIONS_READ_CLAIM, IMAGING_READ_CLAIM, LAB_RESULTS_READ_CLAIM, PETS_DELETE_CLAIM, PETS_UPDATE_CLAIM, VACCINATIONS_CREATE_CLAIM, VACCINATIONS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { DeletedRecordBannerComponent } from '@/app/entities/record-deletion/components/deleted-record-banner.component';
import { RecordDeleteDialogComponent } from '@/app/entities/record-deletion/components/record-delete-dialog.component';
import { RecentDeletionService } from '@/app/entities/record-deletion/services/recent-deletion.service';
import { isRecordDeleted } from '@/app/entities/record-deletion/utils/record-deletion.utils';
import type { ExaminationDetailVm } from '@/app/entities/examination/models/examination-vm.model';
import { CardDocumentsSectionComponent } from '@/app/entities/card-document/components/card-documents-section.component';
import { PetImagingSectionComponent } from '@/app/entities/imaging/components/pet-imaging-section.component';
import { PetDeviceSectionComponent } from '@/app/entities/device/components/pet-device-section.component';
import { VitalMeasurementsSectionComponent } from '@/app/entities/vital-measurement/components/vital-measurements-section.component';
import { PetImportedRecordsSectionComponent } from '@/app/entities/imported-history/components/pet-imported-records-section.component';
import { PetCardHeaderComponent } from '@/app/features/pets/components/pet-card-header.component';
import { PetCardTimelineComponent } from '@/app/features/pets/components/pet-card-timeline.component';
import { PetSummaryCardComponent } from '@/app/features/pets/components/pet-summary-card.component';
import { PetTodoPanelComponent } from '@/app/entities/patient/components/pet-todo-panel.component';
import type { PetOpenItemsVm } from '@/app/entities/pet/models/pet-open-items-vm.model';
import type { PetSummaryVm } from '@/app/entities/pet/models/pet-summary-vm.model';
import { PetStatusDialogComponent } from '@/app/features/pets/components/pet-status-dialog.component';
import type { PetDetailVm, PetHistoryBlockKey, PetHistorySummaryVm, PetStatusUpdateResult } from '@/app/entities/pet/models/pet-vm.model';
import { PetCardDataService } from '@/app/entities/patient/services/pet-card-data.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { buildPetGeneralFields } from '@/app/features/pets/utils/pet-general-fields.utils';
import { buildPetTodo, openItemsSection, ownerOutstandingSection, type PetCardSection, petCardEmphasis } from '@/app/entities/patient/utils/pet-card.utils';
import { DETAIL_FIELD_LIST_CLASS } from '@/app/shared/ui/detail.classes';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import type { TreatmentListItemVm } from '@/app/entities/treatment/models/treatment-vm.model';
import { PatientActionBarComponent } from '@/app/entities/patient/components/patient-action-bar/patient-action-bar.component';
import type { PatientOpenVisit } from '@/app/entities/patient/components/patient-action-bar/patient-actions.utils';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { RouteEntityLoader } from '@/app/shared/panel/route-entity-loader';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { RecentlyViewedService, recentlyViewedSubtitle } from '@/app/entities/patient/services/recently-viewed.service';
import { AiEntryButtonComponent } from '@/app/entities/ai/components/ai-entry-button.component';
import { VaccinationCardPocketPrintComponent } from '@/app/entities/printout/components/vaccination-card-pocket-print.component';
import { AiPanelService } from '@/app/entities/ai/services/ai-panel.service';
import { addTracedToastOnOpen } from '@/app/shared/utils/toast-trace.utils';

/**
 * Hasta (hayvan) kartı — okuma öncelikli 360 görünüm (ADR-020 karar 1-3): başlık ve hesap durumu, her zaman görünür eylem çubuğu,
 * Yapılacaklar, klinik özet ve süzgeçli zaman çizelgesi. Kayıt alanları altta salt okunur; düzenleme formu "Düzenle" arkasında.
 * Rol vurgusu yalnız sıralamadır: muayene açabilen klinik özeti, ücret/ödeme alan Yapılacaklar'ı (para önce) öne alır.
 */
@Component({
    selector: 'app-pet-detail-page',
    standalone: true,
    imports: [
        CommonModule,
        RouterLink,
        ButtonModule,
        MenuModule,
        AppPageHeaderComponent,
        PatientActionBarComponent,
        PetCardHeaderComponent,
        PetTodoPanelComponent,
        PetSummaryCardComponent,
        PetCardTimelineComponent,
        PetStatusDialogComponent,
        RecordDeleteDialogComponent,
        DeletedRecordBannerComponent,
        PetImagingSectionComponent,
        CardDocumentsSectionComponent,
        PetDeviceSectionComponent,
        VitalMeasurementsSectionComponent,
        PetImportedRecordsSectionComponent,
        AppLoadingStateComponent,
        AppErrorStateComponent,
        AiEntryButtonComponent,
        VaccinationCardPocketPrintComponent,
        ToastModule
    ],
    // Kayıt onayı ve Yapılacaklar'daki WhatsApp hatırlatmasının bildirimi.
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />

        @if (loading()) {
            <app-loading-state message="Hasta yükleniyor…" />
        } @else if (error()) {
            <div class="card">
                <app-error-state [detail]="error()!" (retry)="reload()" />
            </div>
        } @else if (pet(); as p) {
            <app-page-header categoryLink="/panel/pets" categoryLinkLabel="Hasta listesine dön" />

            <!-- Silinen kart (ADR-054): bant ve geri yükleme; düzenleme ve yeni işlem eylemleri çizilmez. -->
            @if (p.deletedAtUtc; as deletedAt) {
                <app-deleted-record-banner
                    kind="pet"
                    [recordId]="p.id"
                    [deletedAtUtc]="deletedAt"
                    [deletedByName]="p.deletedByUserName"
                    [deletedWithClient]="p.deletedWithClient"
                    [clientId]="p.ownerId"
                    [canRestore]="canDeletePet && !ro.mutationBlocked()"
                    (restored)="reload()"
                />
            }

            <app-pet-card-header [pet]="p" [summary]="summary()" [balance]="ownerOutstanding()" [nextAppointment]="nextAppointment()">
                <!-- Eylemler tek kökte: denetim akışı bloğunda birden çok kök [editAction] yuvasına yansıtılmaz. -->
                <ng-container editAction>
                    <!-- Geçmiş özeti (AI-002) kayıt yazmaz: salt okunur kiracıda da görünür; görünürlüğü AI durumu belirler. -->
                    <app-ai-entry-button label="Geçmişi özetle" [active]="aiHistoryOpenFor(p.id)" (pressed)="aiPanel.openHistory(p.id, p.name)" />
                    @if (!deleted()) {
                        <!-- Aşı kartı çıktısı kayıt yazmaz: salt okunur kiracıda da basılır. -->
                        @if (canReadVaccinations) {
                            <app-vaccination-card-pocket-print [petId]="p.id" />
                        }
                        @if (canUpdatePet && !ro.mutationBlocked()) {
                            <a [routerLink]="['/panel/pets', p.id, 'edit']" pButton type="button" class="p-button-outlined p-button-secondary"><i class="pi pi-pencil"></i>Düzenle</a>
                        } @else if (canUpdatePet && ro.mutationBlocked()) {
                            <button pButton type="button" [disabled]="true" class="p-button-outlined p-button-secondary"><i class="pi pi-lock"></i>Düzenle (salt okunur)</button>
                        }
                        <!-- Seyrek eylemler (durum, silme) "Düzenle"nin yanında aynı görünürlükte değil, "…" menüsünde (M-03). -->
                        @if (moreMenuItems().length > 0) {
                            <button
                                pButton
                                type="button"
                                class="p-button-outlined p-button-secondary"
                                aria-label="Diğer eylemler"
                                aria-haspopup="true"
                                (click)="moreMenu.toggle($event)"
                                data-testid="pet-more-actions"
                            ><i class="pi pi-ellipsis-h" aria-hidden="true"></i></button>
                            <p-menu #moreMenu [model]="moreMenuItems()" [popup]="true" appendTo="body" />
                        }
                    }
                </ng-container>
            </app-pet-card-header>
            @if (canUpdatePet && !ro.mutationBlocked() && !deleted()) {
                <app-pet-status-dialog [(visible)]="statusDialogOpen" [pet]="p" (changed)="onStatusChanged($event)" (stale)="refreshPet()" (appointmentsCancelled)="reloadOpenItems()" />
            }
            @if (canDeletePet && !ro.mutationBlocked() && !deleted()) {
                <app-record-delete-dialog kind="pet" [(visible)]="deleteDialogOpen" [recordId]="p.id" [recordName]="p.name" [clientId]="p.ownerId" (deleted)="onDeleted(p)" />
            }

            @if (p.ownerId && !deleted()) {
                <app-patient-action-bar [sticky]="true" [clientId]="p.ownerId" [petId]="p.id" [petLabel]="p.name + ' — ' + p.speciesName" [clientName]="p.clientName" [petDeceased]="p.status === 'Deceased'"
                    [openVisit]="openVisit()"
                />
            }

            <!--
                Satır ızgarası (müşteri kartıyla aynı dil): klinik özet | Yapılacaklar (8/4); zaman çizelgesi | kayıt bilgileri (8/4); görüntüleme (12) —
                satırdaki kartlar eşit yükseklikte. Rol vurgusu 1. satırda sırayı belirler. Kırılımlar içerik alanına göredir (container sorgusu).
            -->
            <div class="@container flex flex-col gap-4">
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 @4xl:col-span-8 min-w-0" [class.order-first]="emphasis === 'clinical'" data-testid="clinical-column">
                        <app-pet-summary-card [summary]="summary()" [loading]="summaryLoading()" [error]="summaryError()" [lastExamination]="lastExamination()" [followUps]="followUps()" [vaccinationPlanLink]="vaccinationPlanLink()" (retry)="retrySummary()" />
                    </div>
                    <div class="col-span-12 @4xl:col-span-4 min-w-0" [class.order-first]="emphasis === 'frontDesk'" data-testid="todo-column">
                        <app-pet-todo-panel [view]="todo()" [retryable]="true" [petName]="p.name" (retry)="reloadOpenItems()" />
                    </div>
                </div>

                <!-- Vital ve kilo eğilimi (HOSP-004); buradan eklenen ölçüm yatışa ya da muayeneye bağlı değildir. -->
                <app-vital-measurements-section [petId]="p.id" [entryClosed]="p.status === 'Deceased' || deleted()" />

                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 @4xl:col-span-8 min-w-0 flex flex-col gap-4">
                        @if (historyError()) {
                            <div class="card mb-0">
                                <app-error-state [detail]="historyError()!" (retry)="retryHistory()" />
                            </div>
                        }
                        <app-pet-card-timeline class="block flex-1 min-h-0" [petId]="p.id" [payments]="payments()" />
                    </div>
                    <section class="card mb-0 h-full min-w-0 col-span-12 @4xl:col-span-4" aria-labelledby="pet-record-title">
                        <h5 id="pet-record-title" class="mt-0 mb-2">Kayıt bilgileri</h5>
                        <!-- Klinik özetle aynı etiket/değer deseni: etiket üstte küçük/büyük harf, değer altında; satırlar ince çizgiyle ayrılır. -->
                        <dl [class]="fieldListClass">
                            @for (field of generalFields().filled; track field.label) {
                                <div>
                                    <dt>{{ field.label }}</dt>
                                    <dd class="font-medium text-surface-900 dark:text-surface-0">{{ field.value }}</dd>
                                </div>
                            }
                            @if (showEmptyFields()) {
                                @for (field of generalFields().empty; track field.label) {
                                    <div>
                                        <dt>{{ field.label }}</dt>
                                        <dd class="field-empty">{{ field.value }}</dd>
                                    </div>
                                }
                            }
                            @if (hasText(p.clientEmail)) {
                                <div>
                                    <dt>Müşteri e-posta</dt>
                                    <dd class="font-medium text-surface-900 dark:text-surface-0">{{ p.clientEmail }}</dd>
                                </div>
                            }
                        </dl>
                        @if (generalFields().empty.length > 0) {
                            <button type="button" class="mt-3 p-0 border-0 bg-transparent text-primary text-sm font-medium cursor-pointer" data-testid="toggle-empty-fields" (click)="showEmptyFields.set(!showEmptyFields())">
                                {{ showEmptyFields() ? 'Boş alanları gizle' : 'Boş alanları göster (' + generalFields().empty.length + ')' }}
                            </button>
                        }
                        @if (hasText(p.notes)) {
                            <h6 class="mt-4 mb-2 text-sm text-muted-color font-medium">Notlar</h6>
                            <p class="m-0 whitespace-pre-wrap" data-testid="pet-notes">{{ p.notes }}</p>
                        }
                    </section>
                </div>

                @if (canReadImaging && p.ownerId) {
                    <app-pet-imaging-section [petId]="p.id" [clientId]="p.ownerId" [entryClosed]="deleted()" />
                }

                <!-- Karta eklenen dosyalar (CARD_DOCUMENTS_API_CONTRACT.md): tahlil, fotoğraf, onam, eski kayıt. -->
                <app-card-documents-section subject="Pet" [subjectId]="p.id" [cardName]="p.name" [canWrite]="canUpdatePet && !ro.mutationBlocked() && !deleted()" />

                <!-- Cihaz numarası ve cihazdan gelen sonuçlar (ADR-059); lab ya da görüntüleme okuması yeter, paket kapalıyken gösterilmez. -->
                @if (canReadDeviceResults && !ro.lockedPlanFeature('DeviceIntegration')) {
                    <app-pet-device-section [petId]="p.id" [entryClosed]="deleted()" />
                }

                <!-- Eski programdan aktarılan klinik kayıtlar (ADR-048); kaydı olmayan hastada görünmez. -->
                @if (canReadExaminations) {
                    <app-pet-imported-records-section [petId]="p.id" />
                }
            </div>
        }
    `
})
export class PetDetailPageComponent implements OnInit, OnDestroy {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly petsService = inject(PetsService);
    private readonly cardData = inject(PetCardDataService);
    private readonly auth = inject(AuthService);
    private readonly recentlyViewed = inject(RecentlyViewedService);
    private readonly recentDeletion = inject(RecentDeletionService);
    private readonly messages = inject(MessageService);
    readonly ro = inject(TenantReadOnlyContextService);
    protected readonly aiPanel = inject(AiPanelService);
    readonly canReadImaging = this.auth.hasOperationClaim(IMAGING_READ_CLAIM);
    readonly canReadExaminations = this.auth.hasOperationClaim(EXAMINATIONS_READ_CLAIM);
    readonly canReadVaccinations = this.auth.hasOperationClaim(VACCINATIONS_READ_CLAIM);
    /** Hastanın cihaz sonuçları lab ya da görüntüleme okumasıyla açılır (sözleşme §5). */
    readonly canReadDeviceResults = this.auth.hasOperationClaim(LAB_RESULTS_READ_CLAIM) || this.canReadImaging;

    private readonly loader = new RouteEntityLoader<PetDetailVm>({
        fetch: (id) => this.petsService.getPetById(id),
        invalidIdMessage: 'Geçersiz pet.',
        onRouteChange: () => this.resetCard(),
        onReload: () => this.resetCard(),
        onLoaded: (p) => this.onPetLoaded(p)
    });

    readonly loading = this.loader.loading;
    readonly error = this.loader.error;
    readonly pet = this.loader.value;
    readonly showEmptyFields = signal(false);
    readonly generalFields = computed(() => {
        const p = this.pet();

        return p ? buildPetGeneralFields(p) : { filled: [], empty: [] };
    });

    readonly historyError = signal<string | null>(null);
    readonly history = signal<PetHistorySummaryVm | null>(null);
    readonly summaryLoading = signal(false);
    readonly summaryError = signal<string | null>(null);
    readonly summary = signal<PetSummaryVm | null>(null);

    /** Yapılacaklar ve başlıktaki açık borç/sonraki randevu tek uçtan (`GET /pets/{id}/open-items`). */
    readonly openItems = signal<PetCardSection<PetOpenItemsVm>>(null);
    readonly lastExamination = signal<PetCardSection<ExaminationDetailVm>>(null);
    readonly followUps = signal<PetCardSection<TreatmentListItemVm[]>>(null);

    readonly canUpdatePet = this.auth.hasOperationClaim(PETS_UPDATE_CLAIM);
    /** Silme, "Silinenler" ve geri yükleme (ADR-054 K8). */
    readonly canDeletePet = this.auth.hasOperationClaim(PETS_DELETE_CLAIM);
    /** Silinen kart salt okunur açılır: düzenleme ve yeni işlem eylemleri çizilmez (K3). */
    readonly deleted = computed(() => isRecordDeleted(this.pet()));
    readonly deleteDialogOpen = signal(false);
    /** Aşı planı önerisi (TIER-005): planlayabilen kullanıcıya, bakımı süren hayvanda; paket kilidi hedef sayfadadır (üst paket kutusu). */
    readonly vaccinationPlanLink = computed(() => {
        const p = this.pet();

        return p && p.status !== 'Deceased' && !this.deleted() && this.auth.hasOperationClaim(VACCINATIONS_CREATE_CLAIM) && !this.ro.mutationBlocked()
            ? ['/panel/pets', p.id, 'vaccination-plan']
            : null;
    });
    readonly emphasis = petCardEmphasis((claim) => this.auth.hasOperationClaim(claim));
    protected readonly fieldListClass = DETAIL_FIELD_LIST_CLASS;

    readonly payments = computed(() => this.historyBlock('Payments', (h) => h.recentPayments));
    readonly ownerOutstanding = computed(() => ownerOutstandingSection(this.openItems()));
    readonly nextAppointment = computed(() => openItemsSection(this.openItems(), (o) => o.nextAppointment));
    readonly statusDialogOpen = signal(false);
    /** "…" menüsü: durum eylemi (vefat olarak işaretle / aktife al) ve silme; her biri kendi izniyle, salt okunur kiracıda yok. */
    readonly moreMenuItems = computed<MenuItem[]>(() => {
        if (this.ro.mutationBlocked()) {
            return [];
        }

        const deceased = this.pet()?.status === 'Deceased';
        const items: MenuItem[] = [];

        if (this.canUpdatePet) {
            items.push({ label: deceased ? 'Aktife al' : 'Vefat olarak işaretle', icon: deceased ? 'pi pi-undo' : 'pi pi-minus-circle', id: 'pet-status-action', command: () => this.statusDialogOpen.set(true) });
        }

        if (this.canDeletePet) {
            items.push({ label: 'Sil', icon: 'pi pi-trash', id: 'pet-delete-action', command: () => this.deleteDialogOpen.set(true) });
        }

        return items;
    });
    /** Hasta klinikte mi: hasta özetindeki son geliş bekliyor ya da muayenede (eylem çubuğu Bugün'de aç / Muayeneye al gösterir). */
    readonly openVisit = computed<PatientOpenVisit | null>(() => {
        const visit = this.summary()?.lastVisit.data;

        return visit && (visit.careStatus === 'Waiting' || visit.careStatus === 'InProgress') ? { visitId: visit.id, waiting: visit.careStatus === 'Waiting' } : null;
    });
    /** Yan panelde bu hastanın geçmiş özeti açık mı (giriş düğmesi mor zeminle işaretlenir). */
    protected readonly aiHistoryOpenFor = (petId: string): boolean => this.aiPanel.content()?.kind === 'history' && this.aiPanel.history()?.petId === petId;

    readonly todo = computed(() =>
        buildPetTodo(this.openItems(), {
            petId: this.pet()?.id ?? '',
            clientId: this.pet()?.ownerId ?? null,
            hasClaim: (claim) => this.auth.hasOperationClaim(claim),
            mutationBlocked: this.ro.mutationBlocked() || this.deleted(),
            emphasis: this.emphasis
        })
    );

    private cardSubscriptions = new Subscription();
    private examinationSubscription: Subscription | null = null;
    private openItemsSubscription: Subscription | null = null;

    readonly hasText = (v: string | null | undefined) => !!v && !!v.trim() && v.trim() !== '—';

    ngOnInit(): void {
        // Yeni oluşturma sonrası kısa onay (query `saved=1`).
        if (this.route.snapshot.queryParamMap.get('saved') === '1') {
            addTracedToastOnOpen(this.messages, 'PetDetailPage', this.router.url, {
                severity: 'success',
                summary: 'Tamam',
                detail: 'Hasta kaydedildi.'
            });
            void this.router.navigate([], {
                relativeTo: this.route,
                queryParams: { saved: null },
                queryParamsHandling: '',
                replaceUrl: true
            });
        }

        this.loader.init();
    }

    ngOnDestroy(): void {
        this.resetCard();
    }

    reload(): void {
        this.loader.reload();
    }

    /** Durum yanıtı yeni `rowVersion` taşır; açık işler yeniden okunur (vefat eden hastada aşı bölümü boş gelir). */
    onStatusChanged(result: PetStatusUpdateResult): void {
        const p = this.pet();

        if (p) {
            this.pet.set({ ...p, ...result });
            this.loadOpenItems(p.id);
        }
    }

    /** Silindi: listeye dönülür, liste "Silindi · Geri al" bildirimini gösterir. */
    onDeleted(p: PetDetailVm): void {
        this.recentDeletion.remember({ kind: 'pet', id: p.id, name: p.name });
        void this.router.navigate(['/panel/pets']);
    }

    /** Yalnız hayvan kaydı (durum, rowVersion) yenilenir; kart bölümleri yerinde kalır (eşzamanlılık çakışması sonrası). */
    refreshPet(): void {
        if (!this.loader.id) {
            return;
        }

        this.petsService.getPetById(this.loader.id).subscribe({ next: (p) => this.pet.set(p), error: () => undefined });
    }

    retrySummary(): void {
        if (this.loader.id) {
            this.loadSummary(this.loader.id);
        }
    }

    retryHistory(): void {
        if (this.loader.id) {
            this.loadHistory(this.loader.id);
        }
    }

    /** Randevu iptali sonrası (sonraki randevu açık işlerdedir) ve Yapılacaklar'da "Tekrar dene"; okumadır, salt okunur kiracıda da çalışır. */
    reloadOpenItems(): void {
        if (this.loader.id) {
            this.loadOpenItems(this.loader.id);
        }
    }

    /** Geçmiş özeti bloğu kart bölümüne: blok `omittedBlocks`'ta ise `null` (yetki yok). */
    private historyBlock<T>(key: PetHistoryBlockKey, pick: (h: PetHistorySummaryVm) => T): PetCardSection<T> {
        if (this.historyError()) {
            return { state: 'error' };
        }

        const h = this.history();

        if (!h) {
            return { state: 'loading' };
        }

        return h.omittedBlocks.includes(key) ? null : { state: 'ok', data: pick(h) };
    }

    private onPetLoaded(p: PetDetailVm): void {
        this.recentlyViewed.record({ kind: 'pet', id: p.id, title: p.name, subtitle: recentlyViewedSubtitle(p.speciesName, p.clientName) });
        this.loadHistory(p.id);
        this.loadSummary(p.id);
        this.loadOpenItems(p.id);
        this.bind(this.cardData.followUpTreatments(p.id), this.followUps);
    }

    private bind<T>(source: Observable<PetCardSection<T>>, target: { set(value: PetCardSection<T>): void }): void {
        this.cardSubscriptions.add(source.subscribe((section) => target.set(section)));
    }

    private resetCard(): void {
        this.cardSubscriptions.unsubscribe();
        this.cardSubscriptions = new Subscription();
        this.examinationSubscription?.unsubscribe();
        this.examinationSubscription = null;
        this.openItemsSubscription?.unsubscribe();
        this.openItemsSubscription = null;

        for (const s of [this.openItems, this.lastExamination, this.followUps]) {
            s.set(null);
        }

        this.summary.set(null);
        this.summaryLoading.set(false);
        this.summaryError.set(null);
        this.history.set(null);
        this.historyError.set(null);
    }

    private loadSummary(petId: string): void {
        this.summaryLoading.set(true);
        this.summaryError.set(null);
        this.petsService.getPetSummary(petId).subscribe({
            next: (s) => {
                this.summary.set(s);
                this.summaryLoading.set(false);
                this.loadLastExamination(s.lastExamination.data?.id ?? null);
            },
            error: (e: Error) => {
                this.summaryError.set(panelHttpFailureMessage(e, 'Hasta özeti yüklenemedi.'));
                this.summaryLoading.set(false);
            }
        });
    }

    private loadLastExamination(examinationId: string | null): void {
        this.examinationSubscription?.unsubscribe();
        this.examinationSubscription = this.cardData.examination(examinationId).subscribe((section) => this.lastExamination.set(section));
    }

    private loadOpenItems(petId: string): void {
        this.openItemsSubscription?.unsubscribe();
        this.openItemsSubscription = this.cardData.openItems(petId).subscribe((section) => this.openItems.set(section));
    }

    private loadHistory(petId: string): void {
        this.historyError.set(null);
        this.petsService.getPetHistorySummary(petId).subscribe({
            next: (h) => {
                this.history.set(h);
            },
            error: (e: Error) => {
                this.historyError.set(panelHttpFailureMessage(e, 'Hasta geçmişi yüklenemedi.'));
            }
        });
    }
}
