import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { portalLoad } from '@portal/app/shared/data/portal-load';
import { formatPortalCalendarDate, formatPortalDay } from '@portal/app/shared/format/portal-date';
import { genderLabel } from '@portal/app/shared/format/portal-labels';
import { formatPortalWeight } from '@portal/app/shared/format/portal-money';
import { PortalClinicActions } from '@portal/app/features/clinic/portal-clinic-actions.component';
import { PortalErrorState, PortalSkeleton } from '@portal/app/shared/ui/portal-states.component';
import { PortalResultListItem, PortalResultsApi, routeKindOf } from '@portal/app/features/results/portal-results.api';
import { isDeceased, PortalCareInstruction, PortalPetDetail, PortalPetsApi, PortalPetVaccinations, PortalUpcomingVaccination, PortalVaccinationHistoryItem } from './portal-pets.api';

interface PetInfoRow {
    readonly label: string;
    readonly value: string;
}

/**
 * Hayvan detayı: temel bilgiler, hekimin paylaştığı sonuçlar, yaklaşan aşılar, aşı geçmişi ve bakım talimatları (sözleşme §6.2, §6.3,
 * §6.4, §15.4).
 * Gecikmiş işareti sunucunun `isOverdue` alanıdır (ADR-028). Vefat eden hayvanda yaklaşan aşı bölümü ve gecikme
 * işareti gösterilmez; yalnız sade bir not ve geçmiş kalır.
 */
@Component({
    selector: 'portal-pet-detail',
    standalone: true,
    imports: [RouterLink, PortalClinicActions, PortalErrorState, PortalSkeleton],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './portal-pet-detail.component.html'
})
export class PortalPetDetailComponent {
    protected readonly session = inject(PortalSessionService);
    private readonly api = inject(PortalPetsApi);
    private readonly resultsApi = inject(PortalResultsApi);

    /** Rota parametresi (`pets/:petId`). */
    readonly petId = input.required<string>();

    readonly pet = portalLoad<PortalPetDetail>();
    readonly vaccinations = portalLoad<PortalPetVaccinations>();
    /** Bakım ve taburcu talimatları (süreç denetimi bulgu 41). */
    readonly careInstructions = portalLoad<PortalCareInstruction[]>();
    /** Hekimin paylaştığı lab ve görüntüleme sonuçları (PORTAL-012), en yeni önce. */
    readonly results = portalLoad<PortalResultListItem[]>();

    readonly deceased = computed(() => {
        const pet = this.pet.data();

        return pet ? isDeceased(pet) : false;
    });

    readonly infoRows = computed<PetInfoRow[]>(() => {
        const pet = this.pet.data();

        if (!pet) {
            return [];
        }

        const rows: PetInfoRow[] = [
            { label: 'Tür', value: pet.speciesName ?? '' },
            { label: 'Irk', value: pet.breedName ?? '' },
            { label: 'Cinsiyet', value: genderLabel(pet.gender) },
            { label: 'Doğum tarihi', value: formatPortalCalendarDate(pet.birthDate) },
            // Bilinmeyen kısırlaştırma (null) satırı gizlenir; sahibe "Hayır" diye yanlış bilgi verilmez (süreç denetimi bulgu 2).
            { label: 'Kısırlaştırılmış', value: pet.isNeutered === true ? 'Evet' : pet.isNeutered === false ? 'Hayır' : '' },
            { label: 'Renk', value: pet.colorName ?? '' },
            { label: 'Mikroçip', value: pet.microchipNumber ?? '' },
            { label: 'Son kayıtlı kilo', value: formatPortalWeight(pet.weightKg) }
        ];

        return rows.filter((r) => r.value.trim() !== '');
    });

    constructor() {
        effect(() => {
            const link = this.session.activeLink();
            const petId = this.petId();

            untracked(() => {
                if (link) {
                    this.pet.run(() => this.api.pet(link.linkId, petId));
                    this.vaccinations.run(() => this.api.vaccinations(link.linkId, petId));
                    this.careInstructions.run(() => this.api.careInstructions(link.linkId, petId));
                    this.results.run(() => this.resultsApi.results(link.linkId, petId));
                }
            });
        });
    }

    day(utc: string | null): string {
        return formatPortalDay(utc);
    }

    historyDate(item: PortalVaccinationHistoryItem): string {
        return item.status === 'Applied' ? formatPortalDay(item.appliedAtUtc) : formatPortalDay(item.dueAtUtc);
    }

    resultLink(item: PortalResultListItem): string[] {
        return ['/pets', this.petId(), 'results', routeKindOf(item.kind), item.resultId];
    }

    /** Gecikmiş aşı varsa randevu eylemi gösterilir (H7). */
    hasOverdue(items: readonly PortalUpcomingVaccination[]): boolean {
        return items.some((i) => i.isOverdue);
    }
}
