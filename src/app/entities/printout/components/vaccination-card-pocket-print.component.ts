import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { forkJoin, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { PocketPrintDialogComponent } from '@/app/entities/printout/components/pocket-print-dialog.component';
import { PocketSheetComponent } from '@/app/entities/printout/components/pocket-sheet.component';
import { PrintoutsService } from '@/app/entities/printout/services/printouts.service';
import { PocketDocumentLoader } from '@/app/entities/printout/utils/pocket-document-loader';
import { dayTile, isBeforeToday, petChips, vaccinationDetailLine } from '@/app/entities/printout/utils/printout.utils';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';

/**
 * Aşı kartı çıktısı (B · Sıcak cep kartı, A5): sıradaki aşı büyük kutuda, sonrakiler yanında; yapılan aşılar zaman çizgisinde (en yeni önce).
 * Hasta kartından ve aşı detayından açılır. İmza en son uygulanan aşıyı yapan hekimdir.
 */
@Component({
    selector: 'app-vaccination-card-pocket-print',
    standalone: true,
    imports: [ButtonModule, PocketPrintDialogComponent, PocketSheetComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <button pButton type="button" class="p-button-outlined p-button-secondary" (click)="doc.open()" data-testid="vaccination-card-print"><i class="pi pi-print"></i>{{ label() }}</button>
        <app-pocket-print-dialog [(visible)]="doc.visible" header="Aşı kartı" [loading]="doc.loading()" [error]="doc.error()" (retry)="doc.load()">
            @if (doc.value(); as d) {
                <app-pocket-sheet [header]="d.header" kind="Aşı kartı" [title]="d.pet.name" dateLabel="Düzenlenme" [dateValue]="date(today)" [chips]="chips(d.pet)" [signatory]="d.card.signatory">
                    @if (d.card.upcoming[0]; as next) {
                        <h2>Sıradaki aşı</h2>
                        <div class="next" data-testid="pocket-next-vaccine">
                            @if (tile(next.dueAtUtc); as t) {
                                <div class="day-tile">
                                    <div class="d">{{ t.day }}</div>
                                    <div class="m">{{ t.month + ' ' + t.year }}</div>
                                </div>
                            }
                            <div class="day-text">
                                <b>{{ next.vaccineName }}</b>
                                @if (overdue(next.dueAtUtc)) {
                                    <span class="overdue">Tarihi geçti; en kısa sürede gelin.</span>
                                }
                                {{ d.header.phone ? 'Gelmeden önce bizi arayın: ' + d.header.phone : 'Gelmeden önce bizi arayın.' }}
                            </div>
                        </div>
                        @if (d.card.upcoming.length > 1) {
                            <div class="later">
                                @for (later of d.card.upcoming.slice(1); track later.id) {
                                    <div>
                                        <b>{{ date(later.dueAtUtc) }}</b
                                        >{{ later.vaccineName }}
                                    </div>
                                }
                            </div>
                        }
                    }
                    <h2>Yapılan aşılar</h2>
                    @if (d.card.applied.length > 0) {
                        <ul class="tl" data-testid="pocket-vaccine-timeline">
                            @for (item of d.card.applied; track item.id) {
                                <li>
                                    <div class="when">{{ date(item.appliedAtUtc) }}</div>
                                    <div class="dot"></div>
                                    <div class="what">
                                        <b>{{ item.vaccineName }}</b>
                                        @if (detail(item); as line) {
                                            <span>{{ line }}</span>
                                        }
                                    </div>
                                </li>
                            }
                        </ul>
                    } @else {
                        <p class="empty">Henüz kayıtlı aşı yok.</p>
                    }
                </app-pocket-sheet>
            }
        </app-pocket-print-dialog>
    `
})
export class VaccinationCardPocketPrintComponent {
    private readonly printouts = inject(PrintoutsService);
    private readonly pets = inject(PetsService);
    private readonly auth = inject(AuthService);

    readonly petId = input.required<string>();
    /** Başlığın kliniği; verilmezse etkin klinik. */
    readonly clinicId = input<string | null>(null);
    readonly label = input('Aşı kartı');

    protected readonly today = new Date().toISOString();

    readonly doc = new PocketDocumentLoader(() => {
        const clinicId = this.clinicId() ?? this.auth.getClinicId();

        return clinicId ? forkJoin({ header: this.printouts.getPrintHeader(clinicId), pet: this.pets.getPetById(this.petId()), card: this.printouts.getVaccinationCard(this.petId()) }) : throwError(() => new Error('Önce bir klinik seçin.'));
    }, 'Aşı kartı hazırlanamadı.');

    protected readonly date = formatDateDisplay;
    protected readonly tile = dayTile;
    protected readonly detail = vaccinationDetailLine;
    protected readonly overdue = (dueAtUtc: string | null) => isBeforeToday(dueAtUtc);
    protected readonly chips = (pet: PetDetailVm) => petChips(pet, 'vaccination-card');
}
