import { CommonModule } from '@angular/common';
import { Component, computed, ElementRef, inject, OnDestroy, OnInit, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService, type MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { ToastModule } from 'primeng/toast';
import type { AppointmentListItemVm } from '@/app/entities/appointment/models/appointment-vm.model';
import { appointmentStatusLabel } from '@/app/entities/appointment/utils/appointment-status.utils';
import type { ChargeSuggestionsPagedVm, ChargeSuggestionVm } from '@/app/entities/charge/models/charge-suggestion-vm.model';
import { type ClientCardChipTarget, ClientCardHeaderComponent } from '@/app/features/clients/components/client-card-header.component';
import { ClientKvkkConsentDialogComponent } from '@/app/features/clients/components/client-kvkk-consent-dialog.component';
import { ClientPetsPanelComponent } from '@/app/features/clients/components/client-pets-panel.component';
import { ClientPortalAccessPanelComponent } from '@/app/features/clients/components/client-portal-access-panel.component';
import { CardDocumentsSectionComponent } from '@/app/entities/card-document/components/card-documents-section.component';
import { ClientContactNotesSectionComponent } from '@/app/entities/client-contact-note/components/client-contact-notes-section.component';
import { ClientCreditsPanelComponent } from '@/app/features/clients/components/client-credits-panel.component';
import type { ClientBalanceVm } from '@/app/entities/client/models/client-balance-vm.model';
import { ChargeDueDateDialogComponent, type ChargeDueDateTarget } from '@/app/entities/charge/components/charge-due-date-dialog.component';
import type { ExaminationListItemVm } from '@/app/entities/examination/models/examination-vm.model';
import type { ClientDetailVm, ClientKvkkConsentUpdateResult, ClientPaymentSummaryVm } from '@/app/entities/client/models/client-vm.model';
import { ClientsService } from '@/app/entities/client/services/clients.service';
import { buildClientPetRows, buildClientTodo, type ClientPetRow, soleActivePet } from '@/app/features/clients/utils/client-card.utils';
import { PetTodoPanelComponent } from '@/app/entities/patient/components/pet-todo-panel.component';
import type { PetListItemVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetCardDataService } from '@/app/entities/patient/services/pet-card-data.service';
import { nextScheduledAppointment, okData, type PetCardSection, petCardEmphasis } from '@/app/entities/patient/utils/pet-card.utils';
import { paymentMethodLabel } from '@/app/entities/payment/utils/payment-method.utils';
import type { PetSuggestion } from '@/app/entities/visit/models/visit-vm.model';
import { sliceDetailRelatedList } from '@/app/shared/panel/detail-related-list.utils';
import { AppEmptyStateComponent } from '@/app/shared/ui/empty-state/app-empty-state.component';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { PatientActionBarComponent } from '@/app/entities/patient/components/patient-action-bar/patient-action-bar.component';
import { AppPageHeaderComponent } from '@/app/shared/ui/page-header/app-page-header.component';
import { PANEL_COPY } from '@/app/shared/copy/panel-tr';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { addTracedToast, addTracedToastOnOpen } from '@/app/shared/utils/toast-trace.utils';
import { flashHighlight, revealSection } from '@/app/shared/utils/reveal-section.utils';
import { MessagingSummaryState } from '@/app/entities/messaging/services/messaging-summary.state';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { Subscription } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { CHARGES_CREATE_CLAIM, CHARGES_READ_CLAIM, CLIENT_CONTACT_NOTES_CREATE_CLAIM, CLIENTS_ANONYMIZE_CLAIM, CLIENTS_DELETE_CLAIM, CLIENTS_UPDATE_CLAIM, MESSAGES_READ_CLAIM, MESSAGES_REPLY_CLAIM, OWNER_PORTAL_INVITE_ACCESS_CLAIMS, OWNER_PORTAL_MANAGE_CLAIM, PAYMENTS_READ_CLAIM } from '@/app/core/auth/operation-claims.constants';
import { DeletedRecordBannerComponent } from '@/app/entities/record-deletion/components/deleted-record-banner.component';
import { RecordDeleteDialogComponent } from '@/app/entities/record-deletion/components/record-delete-dialog.component';
import { ClientAnonymizeDialogComponent } from '@/app/entities/record-deletion/components/client-anonymize-dialog.component';
import { RecentDeletionService } from '@/app/entities/record-deletion/services/recent-deletion.service';
import { isRecordDeleted } from '@/app/entities/record-deletion/utils/record-deletion.utils';
import { TrDateTimePipe } from '@/app/shared/pipes/tr-date.pipe';
import { RouteEntityLoader } from '@/app/shared/panel/route-entity-loader';
import { panelHttpFailureMessage } from '@/app/shared/utils/api-error.utils';
import { RecentlyViewedService, recentlyViewedSubtitle } from '@/app/entities/patient/services/recently-viewed.service';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';
import { AppDetailSeeAllLinkComponent } from '@/app/shared/ui/detail-see-all-link/app-detail-see-all-link.component';
import { AppDetailRowLinkComponent } from '@/app/shared/ui/detail-row-link/app-detail-row-link.component';
import { ClientImportedAccountEntriesPanelComponent } from '@/app/entities/imported-history/components/client-imported-account-entries-panel.component';

/**
 * Müşteri kartı — okuma öncelikli 360 görünüm (ADR-020 karar 6, hasta kartıyla aynı ilke): kimlik kartı (iletişim, rıza rozeti, gösterge şeridi),
 * her zaman görünür eylem çubuğu; ana sütunda hayvanlar ve son muayene/randevular, yan sütunda para Yapılacakları, ödeme özeti, portal erişimi
 * ve belgeler (KVKK formu, aydınlatma metni, veri kopyası); düzenleme formu "Düzenle" arkasında.
 * Rol vurgusu yalnız sütun sırasıdır (hasta kartıyla aynı kural): muayene açabilen hayvanları ve geçmişi, ücret/ödeme alan parayı öne alır.
 */
@Component({
    selector: 'app-client-detail-page',
    standalone: true,
    imports: [
        AppDetailRowLinkComponent, AppDetailSeeAllLinkComponent, CommonModule,
        RouterLink,
        ButtonModule,
        MenuModule,
        RecordDeleteDialogComponent,
        ClientAnonymizeDialogComponent,
        ChargeDueDateDialogComponent,
        DeletedRecordBannerComponent,
        ToastModule,
        AppPageHeaderComponent,
        PatientActionBarComponent,
        ClientCardHeaderComponent,
        ClientKvkkConsentDialogComponent,
        ClientPetsPanelComponent,
        ClientPortalAccessPanelComponent,
        ClientCreditsPanelComponent,
        ClientImportedAccountEntriesPanelComponent,
        CardDocumentsSectionComponent,
        ClientContactNotesSectionComponent,
        PetTodoPanelComponent,
        AppLoadingStateComponent,
        AppEmptyStateComponent,
        AppErrorStateComponent,
        TrDateTimePipe
    ],
    providers: [MessageService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-toast position="top-right" />

        @if (loading()) {
            <app-loading-state message="Müşteri yükleniyor…" />
        } @else if (error()) {
            <div class="card">
                <app-error-state [detail]="error()!" (retry)="reload()" />
            </div>
        } @else if (client(); as c) {
            <app-page-header categoryLink="/panel/clients" categoryLinkLabel="Müşteri listesine dön" />

            <!-- Silinen kart (ADR-054): bant ve geri yükleme; düzenleme ve yeni işlem eylemleri çizilmez. -->
            @if (c.deletedAtUtc; as deletedAt) {
                <app-deleted-record-banner kind="client" [recordId]="c.id" [deletedAtUtc]="deletedAt" [deletedByName]="c.deletedByUserName" [anonymizedAtUtc]="c.anonymizedAtUtc ?? null" [canRestore]="canDeleteClient && !ro.mutationBlocked() && !c.anonymizedAtUtc" (restored)="reload()" />
                @if (canAnonymize && !c.anonymizedAtUtc && !ro.mutationBlocked()) {
                    <div class="-mt-2 mb-4"><button pButton type="button" [text]="true" class="p-0" (click)="openAnonymize(null)" data-testid="client-anonymize-deleted"><i class="p-button-icon pi pi-eye-slash"></i>KVKK: anonimleştir</button></div>
                }
            }

            <app-client-card-header [client]="c" [balance]="balance()" [pendingCharges]="pendingCharges()" [lastExamination]="lastExamination()" [nextAppointment]="nextAppointment()" [portalChip]="portalChip()" [canEditPreferences]="canUpdateClient && !ro.mutationBlocked() && !deleted()" (chipSelect)="onChipSelect($event)">
                <!-- Eylemler tek kökte: denetim akışı bloğunda birden çok kök [editAction] yuvasına yansıtılmaz. -->
                <ng-container editAction>
                    @if (!deleted()) {
                        @if (canUpdateClient && !ro.mutationBlocked()) {
                            <a [routerLink]="['/panel/clients', c.id, 'edit']" pButton type="button" class="p-button-outlined p-button-secondary"><i class="pi pi-pencil"></i>Düzenle</a>
                        } @else if (canUpdateClient && ro.mutationBlocked()) {
                            <button pButton type="button" [disabled]="true" class="p-button-outlined p-button-secondary"><i class="pi pi-lock"></i>Düzenle (salt okunur)</button>
                        }
                        <!-- Seyrek ve geri dönüşlü eylem (silme) "Düzenle"nin yanında aynı görünürlükte değil, "…" menüsünde (hasta kartıyla aynı). -->
                        @if (moreMenuItems().length > 0) {
                            <button
                                pButton
                                type="button"
                                class="p-button-outlined p-button-secondary"
                                aria-label="Diğer eylemler"
                                aria-haspopup="true"
                                (click)="moreMenu.toggle($event)"
                                data-testid="client-more-actions"
                            ><i class="pi pi-ellipsis-h" aria-hidden="true"></i></button>
                            <p-menu #moreMenu [model]="moreMenuItems()" [popup]="true" appendTo="body" />
                        }
                    }
                </ng-container>
            </app-client-card-header>
            @if (canUpdateClient && !ro.mutationBlocked() && !deleted()) {
                <app-client-kvkk-consent-dialog [(visible)]="kvkkDialogOpen" [client]="c" (changed)="onKvkkChanged($event)" (stale)="refreshClient()" />
            }
            @if (canSetDueDate()) {
                <app-charge-due-date-dialog [(visible)]="dueDateOpen" [charges]="dueDateTargets()" (saved)="reloadBalance(c.id)" />
            }
            @if (canDeleteClient && !ro.mutationBlocked() && !deleted()) {
                <app-record-delete-dialog kind="client" [(visible)]="deleteDialogOpen" [recordId]="c.id" [recordName]="c.fullName" [clientId]="c.id" [petCount]="petCount()" (deleted)="onDeleted(c)" (anonymizeRequested)="openAnonymize($event)" />
            }
            <!-- KVKK anonimleştirme (ADR-055): kart menüsünden, silme penceresinden ya da gelen kutusundaki talepten (?anonymize=1) açılır. -->
            @if (canAnonymize && !ro.mutationBlocked() && !c.anonymizedAtUtc) {
                <app-client-anonymize-dialog [(visible)]="anonymizeOpen" [clientId]="c.id" [dataRequestId]="anonymizeRequestId()" (anonymized)="onAnonymized()" />
            }

            @if (!deleted()) {
                <app-patient-action-bar [sticky]="true" [clientId]="c.id" [clientName]="c.fullName" [arrivalPet]="arrivalPet()" />
            }

            <!--
                Satır ızgarası: hastalar | Yapılacaklar (8/4); son muayene/randevu | ödeme özeti (8/4); portal | belgeler (6/6) — satırdaki kartlar eşit yükseklikte.
                Rol vurgusu her satırda sırayı belirler (klinik → hasta/geçmiş solda, ön büro → para solda).
                Kırılımlar görünüm değil içerik alanına göredir (container sorgusu): menü açıkken dar kalan alanda kartlar alt alta iner.
            -->
            <div class="@container flex flex-col gap-4">
                <!-- 1. satır: hastalar | Yapılacaklar (eşit yükseklik) -->
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 @4xl:col-span-8 min-w-0" [class.order-first]="emphasis === 'clinical'" data-testid="pets-column">
                        <app-client-pets-panel [rows]="petRows()" [clientId]="c.id" [currency]="currency()" [ownerDeleted]="deleted()" />
                    </div>
                    <div class="col-span-12 @4xl:col-span-4 min-w-0" [class.order-first]="emphasis === 'frontDesk'" data-testid="todo-column">
                        <app-pet-todo-panel [view]="todo()" />
                    </div>
                </div>

                <!-- 2. satır: son muayeneler | son randevular | ödeme özeti (eşit yükseklik) -->
                <div class="grid grid-cols-12 gap-4">
                    <div class="col-span-12 @4xl:col-span-8 grid grid-cols-1 @2xl:grid-cols-2 gap-4 min-w-0" [class.order-first]="emphasis === 'clinical'" data-testid="history-column">
                        <div class="card mb-0 min-w-0 h-full">
                            <h5 class="mt-0 mb-3">Son muayeneler</h5>
                            @if (recentSummaryLoading()) {
                                <p class="text-muted-color text-sm m-0">{{ copy.loadingDefault }}</p>
                            } @else if (recentSummaryError()) {
                                <p class="text-muted-color m-0">{{ recentSummaryError() }}</p>
                            } @else if (examListView().total === 0) {
                                <app-empty-state message="Bu müşteriye ait muayene kaydı yok." />
                            } @else {
                                <ul class="list-none m-0 p-0">
                                    @for (row of examListView().displayed; track row.id) {
                                        <li class="py-2 border-b border-surface-200 dark:border-surface-700 last:border-b-0 last:pb-0 min-w-0">
                                            <div class="flex flex-wrap gap-2 justify-between items-center">
                                                <span class="text-muted-color text-sm min-w-0">{{ row.examinedAtUtc | trDateTime }}</span>
                                                <app-detail-row-link [link]="['/panel/examinations', row.id]" [ariaLabel]="'Muayene detayı: ' + (row.examinedAtUtc | trDateTime)" />
                                            </div>
                                            <div class="font-medium min-w-0 break-words">{{ row.petName }}</div>
                                            <div class="text-sm text-muted-color min-w-0 break-words">{{ row.visitReason }}</div>
                                        </li>
                                    }
                                </ul>
                                <app-detail-see-all-link link="/panel/examinations" [queryParams]="{ clientId: c.id }" [itemCount]="examListView().displayed.length" />
                            }
                        </div>
                        <div class="card mb-0 min-w-0 h-full">
                            <h5 class="mt-0 mb-3">Son randevular</h5>
                            @if (recentSummaryLoading()) {
                                <p class="text-muted-color text-sm m-0">{{ copy.loadingDefault }}</p>
                            } @else if (recentSummaryError()) {
                                <p class="text-muted-color m-0">{{ recentSummaryError() }}</p>
                            } @else if (apptListView().total === 0) {
                                <app-empty-state message="Bu müşteriye ait randevu kaydı yok." />
                            } @else {
                                <ul class="list-none m-0 p-0">
                                    @for (row of apptListView().displayed; track row.id) {
                                        <li class="py-2 border-b border-surface-200 dark:border-surface-700 last:border-b-0 last:pb-0 min-w-0">
                                            <div class="flex flex-wrap gap-2 justify-between items-center">
                                                <span class="text-muted-color text-sm min-w-0">{{ row.scheduledAtUtc | trDateTime }}</span>
                                                <app-detail-row-link [link]="['/panel/appointments', row.id]" [ariaLabel]="'Randevu detayı: ' + (row.scheduledAtUtc | trDateTime)" />
                                            </div>
                                            <div class="font-medium min-w-0 break-words">{{ row.petName }}</div>
                                            <div class="text-sm text-muted-color min-w-0 break-words">
                                                {{ statusLabel(row.status) }}
                                                @if (row.notes?.trim()) {
                                                    <span> · {{ row.notes }}</span>
                                                }
                                            </div>
                                        </li>
                                    }
                                </ul>
                                <app-detail-see-all-link link="/panel/appointments" [queryParams]="{ clientId: c.id }" [itemCount]="apptListView().displayed.length" />
                            }
                        </div>
                    </div>

                    <div class="col-span-12 @4xl:col-span-4 min-w-0" [class.order-first]="emphasis === 'frontDesk'" data-testid="payments-column">
                    <div class="card mb-0 min-w-0 h-full">
                        <div class="flex flex-wrap gap-x-3 gap-y-1 items-center mb-3">
                            <h5 class="mt-0 mb-0 min-w-0">Ödeme özeti</h5>
                            <!-- Bağlantılar başlığın yanında; dar sütunda altına sola yaslı iner (sağa yaslı yüzmez, M-04). -->
                            <span class="flex flex-wrap gap-x-3">
                                @if (canReadCharges) {
                                    <a routerLink="/panel/charges" [queryParams]="{ clientId: c.id }" class="text-primary font-medium no-underline text-sm whitespace-nowrap touch:touch-hit">Ücretler →</a>
                                }
                                <a routerLink="/panel/payments" [queryParams]="{ clientId: c.id }" class="text-primary font-medium no-underline text-sm whitespace-nowrap touch:touch-hit">Tahsilatlar →</a>
                                @if (canReadStatement) {
                                    <a [routerLink]="['/panel/clients', c.id, 'statement']" class="text-primary font-medium no-underline text-sm whitespace-nowrap touch:touch-hit" data-testid="client-statement-link">Hesap ekstresi →</a>
                                }
                                @if (canSetDueDate() && dueDateTargets().length > 0) {
                                    <button type="button" class="p-0 border-0 bg-transparent cursor-pointer text-primary font-medium text-sm whitespace-nowrap touch:touch-hit" (click)="dueDateOpen.set(true)" data-testid="client-due-date-action">Vade ver</button>
                                }
                            </span>
                        </div>
                        @if (paymentSummaryLoading()) {
                            <p class="text-muted-color text-sm m-0">{{ copy.loadingDefault }}</p>
                        } @else if (paymentSummaryError()) {
                            <app-error-state [detail]="paymentSummaryError()!" (retry)="retryPaymentSummary()" />
                        } @else if (paymentSummary()) {
                            <div class="grid grid-cols-3 gap-3 text-sm">
                                <div class="min-w-0">
                                    <p class="text-muted-color text-xs m-0 mb-0.5">Ödeme sayısı</p>
                                    <p class="m-0 font-semibold text-surface-900 dark:text-surface-0 tabular-nums" data-testid="payment-count">{{ paymentSummary()!.totalPaymentsCount }}</p>
                                </div>
                                <div class="min-w-0">
                                    <p class="text-muted-color text-xs m-0 mb-0.5">Son ödeme</p>
                                    <p class="m-0 font-semibold text-surface-900 dark:text-surface-0 break-words" [title]="paymentSummary()!.lastPaymentAtUtc ? (paymentSummary()!.lastPaymentAtUtc | trDateTime) : ''">
                                        {{ paymentSummary()!.lastPaymentAtUtc ? (paymentSummary()!.lastPaymentAtUtc | trDateTime) : '—' }}
                                    </p>
                                </div>
                                <div class="min-w-0">
                                    <p class="text-muted-color text-xs m-0 mb-0.5">Toplam</p>
                                    @if (paymentSummary()!.currencyTotals.length > 0) {
                                        <ul class="list-none m-0 p-0 space-y-0.5">
                                            @for (ct of paymentSummary()!.currencyTotals; track ct.currency) {
                                                <li class="font-semibold text-sm text-surface-900 dark:text-surface-0 leading-tight tabular-nums">{{ money(ct.totalAmount, ct.currency) }}</li>
                                            }
                                        </ul>
                                    } @else if (paymentSummary()!.totalPaidAmount != null && paymentSummary()!.totalPaidAmount !== 0) {
                                        <p class="m-0 font-semibold text-sm text-surface-900 dark:text-surface-0 tabular-nums">{{ money(paymentSummary()!.totalPaidAmount, 'TRY') }}</p>
                                        <p class="text-muted-color text-[0.7143rem] m-0 mt-0.5 leading-tight">Genel toplam (rapor)</p>
                                    } @else if (paymentSummary()!.totalPaidAmount === 0 && paymentSummary()!.totalPaymentsCount > 0) {
                                        <p class="text-muted-color text-xs m-0 leading-snug">Farklı para birimlerindeki tutarlar toplanmaz; her para birimi ayrı gösterilir.</p>
                                    } @else if (paymentSummary()!.totalPaymentsCount === 0) {
                                        <p class="m-0 font-semibold text-sm text-surface-900 dark:text-surface-0 tabular-nums" data-testid="payment-total">{{ money(0, 'TRY') }}</p>
                                    } @else {
                                        <p class="m-0 font-semibold text-surface-900 dark:text-surface-0">—</p>
                                    }
                                </div>
                            </div>
                            <div class="mt-3 pt-3 border-t border-surface-200 dark:border-surface-700">
                                <h6 class="mt-0 mb-1 text-surface-900 dark:text-surface-0 font-semibold text-sm">Son ödemeler</h6>
                                @if (paymentRecentView().total === 0) {
                                    <app-empty-state [message]="copy.listEmptyMessage" />
                                } @else {
                                    <!-- Komşu kartlar gibi iki satır: üstte tarih ve tutar, altta hayvan ve ödeme türü; her satır aynı kenardan başlar, dar kartta da kısalmaz. Klinik adı yalnız listede farklı klinikler varsa görünür. -->
                                    <ul class="list-none m-0 p-0 text-sm" data-testid="recent-payments">
                                        @for (row of paymentRecentView().displayed; track row.id) {
                                            <!-- Tutar ödeme detayına bağlantıdır. -->
                                            <li class="py-2 border-b border-surface-200 dark:border-surface-700 last:border-b-0 last:pb-0 min-w-0">
                                                <div class="flex gap-3 items-baseline justify-between">
                                                    <span class="text-muted-color tabular-nums">{{ row.paidAtUtc | trDateTime }}</span>
                                                    <a
                                                        [routerLink]="['/panel/payments', row.id]"
                                                        class="shrink-0 font-semibold tabular-nums no-underline text-surface-900 dark:text-surface-0 hover:text-primary touch:touch-hit"
                                                        [attr.aria-label]="'Ödeme detayı: ' + money(row.amount, row.currency)"
                                                        >{{ money(row.amount, row.currency) }}</a
                                                    >
                                                </div>
                                                <div class="mt-0.5 break-words" data-testid="recent-payment-detail">
                                                    @if (row.petName?.trim()) {
                                                        <span class="font-semibold text-surface-900 dark:text-surface-0">{{ row.petName }}</span><span class="text-muted-color"> · </span>
                                                    }
                                                    <span>{{ payMethodLabel(row.method) }}</span>
                                                    @if (paymentShowClinic() && row.clinicName?.trim()) {
                                                        <span class="text-muted-color"> · {{ row.clinicName }}</span>
                                                    }
                                                </div>
                                            </li>
                                        }
                                    </ul>
                                }
                            </div>
                        }
                    </div>
                    </div>
                </div>

                <!-- Görüşme defteri (P4-14, CLIENT_CONTACT_NOTES_API_CONTRACT.md): sekreterin tarihli arama/görüşme kayıtları; tam genişlik. -->
                <app-client-contact-notes-section [clientId]="c.id" [pets]="contactNotePets()" [canWrite]="canWriteContactNotes && !ro.mutationBlocked() && !deleted()" [showConversations]="canReadMessages" [canMessage]="canMessage() && !deleted()" />

                <!-- Müşteri kredisi (FIN-005): tam genişlik; kredi yoksa panel kendini gizler. -->
                <app-client-credits-panel class="empty:hidden" [clientId]="c.id" />

                <!-- Eski programdan aktarılan hesap hareketleri (ADR-048 T4): bilgi amaçlı; hareket yoksa panel kendini gizler. -->
                @if (canReadCharges) {
                    <app-client-imported-account-entries-panel class="empty:hidden" [clientId]="c.id" />
                }

                <!-- 3. satır: portal erişimi | belgeler ve rıza (yarım genişlik, eşit yükseklik) -->
                <div class="grid grid-cols-12 gap-4">
                    @if (canInvitePortal) {
                        <app-client-portal-access-panel class="col-span-12 @4xl:col-span-6 min-w-0" [client]="c" [entryClosed]="deleted()" [canManage]="canManagePortal" (chipLabelChange)="portalChip.set($event)" />
                    }

                    <div #documentsCard class="card mb-0 min-w-0 h-full col-span-12 @4xl:col-span-6" aria-labelledby="client-documents-title" data-testid="client-documents">
                        <h5 id="client-documents-title" class="mt-0 mb-2">Belgeler ve rıza</h5>
                        <ul class="list-none m-0 p-0 flex flex-col">
                            <li><a [routerLink]="['/panel/clients', c.id, 'kvkk-form']" class="inline-flex items-center gap-2 py-1.5 text-primary font-medium no-underline touch:min-h-(--touch-target)" data-testid="kvkk-print-action"><i class="pi pi-print text-sm" aria-hidden="true"></i>KVKK formu yazdır</a></li>
                            <li><a [routerLink]="['/panel/clients', c.id, 'kvkk-disclosure']" class="inline-flex items-center gap-2 py-1.5 text-primary font-medium no-underline touch:min-h-(--touch-target)" data-testid="kvkk-disclosure-print-action"><i class="pi pi-print text-sm" aria-hidden="true"></i>Aydınlatma metni yazdır</a></li>
                            <li><a [routerLink]="['/panel/clients', c.id, 'data-export']" class="inline-flex items-center gap-2 py-1.5 text-primary font-medium no-underline touch:min-h-(--touch-target)" data-testid="client-data-export-action"><i class="pi pi-file-export text-sm" aria-hidden="true"></i>Veri kopyası</a></li>
                            @if (canReadStatement) {
                                <li><a [routerLink]="['/panel/clients', c.id, 'statement']" class="inline-flex items-center gap-2 py-1.5 text-primary font-medium no-underline touch:min-h-(--touch-target)" data-testid="client-statement-action"><i class="pi pi-list text-sm" aria-hidden="true"></i>Hesap ekstresi</a></li>
                            }
                            @if (canUpdateClient && !deleted()) {
                                <li>
                                    <button
                                        #kvkkMarkButton
                                        type="button"
                                        class="inline-flex items-center gap-2 py-1.5 p-0 border-0 bg-transparent text-primary font-medium cursor-pointer rounded-sm disabled:text-muted-color disabled:cursor-not-allowed touch:min-h-(--touch-target)"
                                        [disabled]="ro.mutationBlocked()"
                                        data-testid="kvkk-mark-action"
                                        (click)="kvkkDialogOpen.set(true)"
                                    ><i class="text-sm" [class]="ro.mutationBlocked() ? 'pi pi-lock' : 'pi pi-pencil'" aria-hidden="true"></i>{{ ro.mutationBlocked() ? 'Rıza durumunu işaretle (salt okunur)' : 'Rıza durumunu işaretle' }}</button>
                                </li>
                            }
                        </ul>
                    </div>
                </div>

                <!-- Karta eklenen dosyalar (CARD_DOCUMENTS_API_CONTRACT.md): imzalı onam taraması, eski programdan belge. -->
                <app-card-documents-section subject="Client" [subjectId]="c.id" [cardName]="c.fullName" [canWrite]="canUpdateClient && !ro.mutationBlocked() && !deleted()" />
            </div>
        }
    `
})
export class ClientDetailPageComponent implements OnInit, OnDestroy {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly clientsService = inject(ClientsService);
    private readonly cardData = inject(PetCardDataService);
    private readonly auth = inject(AuthService);
    private readonly messaging = inject(MessagingSummaryState);
    private readonly recentlyViewed = inject(RecentlyViewedService);
    private readonly messages = inject(MessageService);
    private readonly recentDeletion = inject(RecentDeletionService);
    readonly ro = inject(TenantReadOnlyContextService);

    readonly copy = PANEL_COPY;

    private readonly loader = new RouteEntityLoader<ClientDetailVm>({
        fetch: (id) => this.clientsService.getClientById(id),
        invalidIdMessage: 'Geçersiz client.',
        onRouteChange: () => this.resetCard(),
        onReload: () => this.resetCard(),
        onLoaded: (c) => this.onClientLoaded(c)
    });

    readonly loading = this.loader.loading;
    readonly error = this.loader.error;
    readonly client = this.loader.value;
    readonly kvkkDialogOpen = signal(false);
    /** Kimlik kartı portal rozeti; etiketi "Portal erişimi" paneli verir (yetki yoksa panel çizilmez, rozet de yok). */
    readonly portalChip = signal<string | null>(null);
    /** Kimlik kartı rozetlerinin götürdüğü kartlar (2026-12-03). */
    private readonly portalPanel = viewChild(ClientPortalAccessPanelComponent);
    private readonly documentsCard = viewChild<ElementRef<HTMLElement>>('documentsCard');
    private readonly kvkkMarkButton = viewChild<ElementRef<HTMLButtonElement>>('kvkkMarkButton');

    readonly pets = signal<PetCardSection<PetListItemVm[]>>(null);
    readonly balance = signal<PetCardSection<ClientBalanceVm>>(null);
    /** Müşteri süzgeçli tek istek; başlık sayı/tutarı, Yapılacaklar ve hayvan satırları kalemleri kullanır. */
    readonly pendingCharges = signal<PetCardSection<ChargeSuggestionsPagedVm>>(null);
    readonly pendingChargeItems = computed<PetCardSection<ChargeSuggestionVm[]>>(() => {
        const s = this.pendingCharges();

        return s?.state === 'ok' ? { state: 'ok', data: s.data.items } : s;
    });

    readonly recentSummaryLoading = signal(false);
    readonly recentSummaryError = signal<string | null>(null);
    readonly apptItems = signal<AppointmentListItemVm[]>([]);
    readonly examItems = signal<ExaminationListItemVm[]>([]);

    readonly paymentSummaryLoading = signal(false);
    readonly paymentSummaryError = signal<string | null>(null);
    readonly paymentSummary = signal<ClientPaymentSummaryVm | null>(null);

    readonly apptListView = computed(() => sliceDetailRelatedList(this.apptItems()));
    readonly examListView = computed(() => sliceDetailRelatedList(this.examItems()));
    readonly paymentRecentView = computed(() => sliceDetailRelatedList(this.paymentSummary()?.recentPayments));
    /** Tek klinikte her satırda aynı adı tekrarlamamak için (portal gelen kutusuyla aynı kural). */
    readonly paymentShowClinic = computed(() => new Set(this.paymentRecentView().displayed.map((r) => r.clinicId)).size > 1);

    readonly money = (amount: number | null, currency: string | null | undefined) => formatMoney(amount, currency?.trim() ? currency.trim() : 'TRY');
    readonly statusLabel = appointmentStatusLabel;
    readonly payMethodLabel = paymentMethodLabel;
    readonly canUpdateClient = this.auth.hasOperationClaim(CLIENTS_UPDATE_CLAIM);
    readonly canWriteContactNotes = this.auth.hasOperationClaim(CLIENT_CONTACT_NOTES_CREATE_CLAIM);
    readonly canReadMessages = this.auth.hasOperationClaim(MESSAGES_READ_CLAIM);
    /** Portaldan yazma: izin, açık mesajlaşma ve yazılabilir işletme. */
    readonly canMessage = computed(() => this.canReadMessages && this.auth.hasOperationClaim(MESSAGES_REPLY_CLAIM) && this.messaging.isEnabled() && !this.ro.mutationBlocked());
    readonly canReadCharges = this.auth.hasOperationClaim(CHARGES_READ_CLAIM);
    /** Hesap ekstresi (muhasebe M4): ücret ve tahsilat görme izinleri birlikte. */
    readonly canReadStatement = this.canReadCharges && this.auth.hasOperationClaim(PAYMENTS_READ_CLAIM);
    /** Açık ücretlere vade (M7, `CHARGE_DUE_DATE_API_CONTRACT.md` K4): ücret oluşturma yetkisi; salt okunur ve silinen kartta yok. */
    readonly canSetDueDate = computed(() => this.canReadCharges && this.auth.hasOperationClaim(CHARGES_CREATE_CLAIM) && !this.ro.mutationBlocked() && !this.deleted());
    readonly dueDateOpen = signal(false);
    readonly dueDateTargets = computed<ChargeDueDateTarget[]>(() =>
        (okData(this.balance())?.openCharges ?? []).map((c) => ({ id: c.chargeId, description: c.description, petName: c.petName, outstandingAmount: c.outstandingAmount, dueDate: c.dueDate }))
    );
    /** Portal erişimi bölümü ve rozeti (ADR-031): davet yetkisi yoksa hiç çizilmez; iptal/kapatma ayrıca `OwnerPortal.Manage` ister. */
    readonly canInvitePortal = OWNER_PORTAL_INVITE_ACCESS_CLAIMS.some((c) => this.auth.hasOperationClaim(c));
    readonly canManagePortal = this.auth.hasOperationClaim(OWNER_PORTAL_MANAGE_CLAIM);
    readonly emphasis = petCardEmphasis((claim) => this.auth.hasOperationClaim(claim));
    /** Silme, "Silinenler" ve geri yükleme (ADR-054 K8). */
    readonly canDeleteClient = this.auth.hasOperationClaim(CLIENTS_DELETE_CLAIM);
    /** Silinen kart salt okunur açılır: düzenleme ve yeni işlem eylemleri çizilmez (K3). */
    readonly deleted = computed(() => isRecordDeleted(this.client()));
    readonly deleteDialogOpen = signal(false);
    /** KVKK anonimleştirme (ADR-055 K7). */
    readonly canAnonymize = this.auth.hasOperationClaim(CLIENTS_ANONYMIZE_CLAIM);
    readonly anonymizeOpen = signal(false);
    readonly anonymizeRequestId = signal<string | null>(null);
    /** "…" menüsü: yalnız seyrek eylemler (silme, KVKK anonimleştirme). */
    readonly moreMenuItems = computed<MenuItem[]>(() => {
        if (this.ro.mutationBlocked()) {
            return [];
        }

        const items: MenuItem[] = [];

        if (this.canDeleteClient) {
            items.push({ label: 'Sil', icon: 'pi pi-trash', id: 'client-delete-action', command: () => this.deleteDialogOpen.set(true) });
        }

        if (this.canAnonymize) {
            items.push({ label: 'KVKK: anonimleştir', icon: 'pi pi-eye-slash', id: 'client-anonymize-action', command: () => this.openAnonymize(null) });
        }

        return items;
    });
    /** Onay penceresinde "ve N hastası silinecek"; hasta okuma yetkisi yoksa ya da yüklenmediyse bilinmez. */
    readonly petCount = computed(() => okData(this.pets())?.length ?? null);
    /** Görüşme notunda "ilgili hasta" seçenekleri. */
    readonly contactNotePets = computed(() => (okData(this.pets()) ?? []).map((p) => ({ id: p.id, name: p.name })));

    readonly lastExamination = computed(() => this.recentSection((s) => s.examinations[0] ?? null));
    readonly nextAppointment = computed(() => this.recentSection((s) => nextScheduledAppointment(s.appointments)));

    readonly todo = computed(() =>
        buildClientTodo(
            { pendingCharges: this.pendingChargeItems(), balance: this.balance() },
            {
                clientId: this.client()?.id ?? '',
                hasClaim: (claim) => this.auth.hasOperationClaim(claim),
                mutationBlocked: this.ro.mutationBlocked() || this.deleted(),
                emphasis: this.emphasis
            }
        )
    );

    readonly petRows = computed<PetCardSection<ClientPetRow[]>>(() => {
        const p = this.pets();

        if (p?.state !== 'ok') {
            return p;
        }

        return { state: 'ok', data: buildClientPetRows(p.data, okData(this.balance()), okData(this.pendingChargeItems()), this.apptItems()) };
    });

    readonly currency = computed(() => okData(this.balance())?.currency || 'TRY');

    /** Tek aktif hayvanlı müşteride "Geldi" o hayvanı seçili açar; aksi halde hasta diyalogda aranır. */
    readonly arrivalPet = computed<PetSuggestion | null>(() => {
        const c = this.client();
        const pet = soleActivePet(okData(this.pets()) ?? []);

        if (!c || !pet) {
            return null;
        }

        return { id: pet.id, label: `${pet.name} — ${pet.speciesName} · Müşteri: ${c.fullName}`, clientId: c.id, clientName: c.fullName };
    });

    private cardSubscriptions = new Subscription();

    /**
     * Kimlik kartı rozeti tıklandı (2026-12-03): KVKK → "Belgeler ve rıza" (işaretleme düğmesi açıksa odak onda), portal → "Portal erişimi"
     * (davet gönderilebiliyorsa düğmesi vurgulu). Kart kaydırılır ve kısa süre vurgulanır.
     */
    onChipSelect(target: ClientCardChipTarget): void {
        if (target === 'portal') {
            this.portalPanel()?.reveal();

            return;
        }

        const card = this.documentsCard()?.nativeElement;
        const mark = this.kvkkMarkButton()?.nativeElement;

        if (!card) {
            return;
        }

        const markEnabled = !!mark && !mark.disabled;

        revealSection(card, markEnabled ? mark : null);

        if (markEnabled) {
            flashHighlight(mark);
        }
    }

    ngOnInit(): void {
        // Yeni oluşturma sonrası kısa onay (query `saved=1`); formdan portal daveti istendiyse sonucu (`portalInvite=sent|failed`).
        if (this.route.snapshot.queryParamMap.get('saved') === '1') {
            const portalInvite = this.route.snapshot.queryParamMap.get('portalInvite');

            addTracedToastOnOpen(this.messages, 'ClientDetailPage', this.router.url, {
                severity: portalInvite === 'failed' ? 'warn' : 'success',
                summary: 'Tamam',
                detail:
                    portalInvite === 'sent'
                        ? 'Müşteri kaydedildi ve portal daveti gönderildi.'
                        : portalInvite === 'failed'
                          ? 'Müşteri kaydedildi; portal daveti gönderilemedi. Nedeni "Portal erişimi" kartında.'
                          : 'Müşteri kaydedildi.'
            });
            void this.router.navigate([], {
                relativeTo: this.route,
                queryParams: { saved: null, portalInvite: null },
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

    /**
     * Rıza yanıtı (durum, hatırlatma bayrağı, yeni `rowVersion`) karta birleştirilir; sonraki yazım yeni sürümle yapılır.
     * Ret bayrağı sunucuda açar (ADR-025); kart yanıttaki değeri gösterir ve kısa bildirim verir.
     */
    onKvkkChanged(result: ClientKvkkConsentUpdateResult): void {
        const c = this.client();

        if (c) {
            this.client.set({ ...c, ...result });
        }

        if (result.kvkkConsent.status === 'Declined' && result.remindersOptedOut) {
            addTracedToast(this.messages, 'ClientDetailPage', this.router.url, { severity: 'info', summary: 'Ret işaretlendi; hatırlatmalar kapatıldı.', life: 5000 });
        }
    }

    openAnonymize(dataRequestId: string | null): void {
        this.anonymizeRequestId.set(dataRequestId);
        this.anonymizeOpen.set(true);
    }

    /** Anonimleştirildi: kart yeniden okunur ("Anonimleştirildi" bandı, geri yükleme yok). */
    onAnonymized(): void {
        this.messages.add({ severity: 'success', summary: 'Müşteri anonimleştirildi', detail: 'Kişisel veriler silindi; klinik ve mali kayıtlar korundu.', life: 6000 });
        this.reload();
    }

    /** Silindi: listeye dönülür, liste "Silindi · Geri al" bildirimini gösterir. */
    onDeleted(c: ClientDetailVm): void {
        this.recentDeletion.remember({ kind: 'client', id: c.id, name: c.fullName });
        void this.router.navigate(['/panel/clients']);
    }

    /** Yalnız müşteri kaydını yeniler (409 sonrası güncel rıza ve `rowVersion`); kartın diğer bölümleri yeniden yüklenmez. */
    refreshClient(): void {
        if (!this.loader.id) {
            return;
        }

        this.clientsService.getClientById(this.loader.id).subscribe({
            next: (c) => this.client.set(c),
            error: () => undefined
        });
    }

    retryPaymentSummary(): void {
        if (!this.loader.id) {
            return;
        }

        this.loadPaymentSummary(this.loader.id);
    }

    /** Son özet (randevu/muayene) kart bölümüne; özet yetki ayrımı yapmaz, hata `error` olur. */
    private recentSection<T>(pick: (s: { appointments: AppointmentListItemVm[]; examinations: ExaminationListItemVm[] }) => T): PetCardSection<T> {
        if (this.recentSummaryError()) {
            return { state: 'error' };
        }

        if (this.recentSummaryLoading()) {
            return { state: 'loading' };
        }

        return { state: 'ok', data: pick({ appointments: this.apptItems(), examinations: this.examItems() }) };
    }

    private onClientLoaded(c: ClientDetailVm): void {
        // Portal gelen kutusundaki KVKK talebinden gelindi (`?anonymize=1&dataRequestId=…`; ADR-055 K5): araç talep seçili açılır.
        const query = this.route.snapshot.queryParamMap;

        if (query.get('anonymize') === '1' && this.canAnonymize && !c.anonymizedAtUtc) {
            this.openAnonymize(query.get('dataRequestId'));
        }

        // Telefon, aynı adlı müşterileri global aramada ayırt eder.
        this.recentlyViewed.record({ kind: 'client', id: c.id, title: c.fullName, subtitle: recentlyViewedSubtitle(formatClientPhoneForDisplay(c.phone)) });
        this.loadRecentSummary(c.id);
        this.loadPaymentSummary(c.id);
        this.cardSubscriptions.add(this.cardData.ownerBalance(c.id).subscribe((s) => this.balance.set(s)));
        this.cardSubscriptions.add(this.cardData.clientPets(c.id).subscribe((s) => this.pets.set(s)));
        this.cardSubscriptions.add(this.cardData.clientPendingCharges(c.id).subscribe((s) => this.pendingCharges.set(s)));
    }

    /** Vade kaydından sonra başlıktaki "Açık borç · vadesi geçti" satırı ve açık ücretler tazelenir. */
    reloadBalance(clientId: string): void {
        this.cardSubscriptions.add(this.cardData.ownerBalance(clientId).subscribe((s) => this.balance.set(s)));
    }

    private resetCard(): void {
        this.cardSubscriptions.unsubscribe();
        this.cardSubscriptions = new Subscription();
        this.pets.set(null);
        this.balance.set(null);
        this.pendingCharges.set(null);
        this.apptItems.set([]);
        this.examItems.set([]);
        this.recentSummaryLoading.set(false);
        this.recentSummaryError.set(null);
        this.paymentSummary.set(null);
        this.paymentSummaryLoading.set(false);
        this.paymentSummaryError.set(null);
    }

    private loadPaymentSummary(clientId: string): void {
        this.paymentSummaryLoading.set(true);
        this.paymentSummaryError.set(null);
        this.clientsService.getClientPaymentSummary(clientId).subscribe({
            next: (s) => {
                this.paymentSummary.set(s);
                this.paymentSummaryLoading.set(false);
            },
            error: (e: Error) => {
                this.paymentSummaryError.set(panelHttpFailureMessage(e, 'Ödeme özeti yüklenemedi.'));
                this.paymentSummaryLoading.set(false);
            }
        });
    }

    private loadRecentSummary(clientId: string): void {
        this.recentSummaryLoading.set(true);
        this.recentSummaryError.set(null);
        this.clientsService.getClientRecentSummary(clientId).subscribe({
            next: (s) => {
                this.apptItems.set(s.appointments);
                this.examItems.set(s.examinations);
                this.recentSummaryLoading.set(false);
            },
            error: (e: Error) => {
                this.apptItems.set([]);
                this.examItems.set([]);
                this.recentSummaryError.set(panelHttpFailureMessage(e, 'Müşteri özeti yüklenemedi.'));
                this.recentSummaryLoading.set(false);
            }
        });
    }
}
