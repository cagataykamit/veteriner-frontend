import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { forkJoin, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import type { PrescriptionDetailVm } from '@/app/entities/prescription/models/prescription-vm.model';
import { PocketFollowUpComponent } from '@/app/entities/printout/components/pocket-follow-up.component';
import { PocketPrintDialogComponent } from '@/app/entities/printout/components/pocket-print-dialog.component';
import { PocketSheetComponent } from '@/app/entities/printout/components/pocket-sheet.component';
import { PrintoutsService } from '@/app/entities/printout/services/printouts.service';
import { PocketDocumentLoader } from '@/app/entities/printout/utils/pocket-document-loader';
import { medicineMetaParts, petChips, possessiveName, printText } from '@/app/entities/printout/utils/printout.utils';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';

/**
 * Reçete çıktısı (B · Sıcak cep kartı, A5): "Yazdır" düğmesi ve önizleme. İlaç kartı sayfa arasında bölünmez; HBS'e girilmiş e-Reçete
 * numarası varsa imzanın altında, "bilgilendirme amaçlıdır" notuyla basılır.
 */
@Component({
    selector: 'app-prescription-pocket-print',
    standalone: true,
    imports: [ButtonModule, PocketPrintDialogComponent, PocketSheetComponent, PocketFollowUpComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <button pButton type="button" class="p-button-outlined p-button-secondary" (click)="doc.open()" data-testid="prescription-print"><i class="pi pi-print"></i>Yazdır</button>
        <app-pocket-print-dialog [(visible)]="doc.visible" header="Reçete çıktısı" [loading]="doc.loading()" [error]="doc.error()" (retry)="doc.load()">
            @if (doc.value(); as d) {
                @let p = prescription();
                <app-pocket-sheet
                    [header]="d.header"
                    kind="Reçete"
                    [title]="title(d.pet.name)"
                    dateLabel="Tarih"
                    [dateValue]="date(p.prescribedAtUtc)"
                    [documentNumber]="p.documentNumber"
                    [chips]="chips(d.pet)"
                    [signatory]="p.prescribedBy"
                    [eReceteNumber]="eReceteNumber()"
                >
                    @if (text(p.title); as t) {
                        <h2>{{ t }}</h2>
                    }
                    @for (item of p.items; track item.id; let i = $index) {
                        <div class="med" data-testid="pocket-med">
                            <div class="med-n">{{ i + 1 }}</div>
                            <div>
                                <div class="med-name">{{ item.name }}</div>
                                @let parts = meta(item);
                                @if (parts.length > 0) {
                                    <div class="med-meta">
                                        @for (part of parts; track part.label; let last = $last) {
                                            {{ part.label + ': ' }}
                                            @if (part.strong) {
                                                <b>{{ part.value }}</b>
                                            } @else {
                                                <span>{{ part.value }}</span>
                                            }
                                            @if (!last) {
                                                <span>{{ ' · ' }}</span>
                                            }
                                        }
                                    </div>
                                }
                                @if (text(item.instructions); as how) {
                                    <div class="med-how">{{ how }}</div>
                                }
                            </div>
                        </div>
                    }
                    @if (text(p.content); as content) {
                        <p class="pre">{{ content }}</p>
                    }
                    @if (text(p.notes); as notes) {
                        <div class="tip"><b>Unutmayın:</b> {{ notes }}</div>
                    }
                    <app-pocket-follow-up [dateUtc]="p.followUpDateUtc" [phone]="d.header.phone" />
                </app-pocket-sheet>
            }
        </app-pocket-print-dialog>
    `
})
export class PrescriptionPocketPrintComponent {
    private readonly printouts = inject(PrintoutsService);
    private readonly pets = inject(PetsService);
    private readonly auth = inject(AuthService);

    readonly prescription = input.required<PrescriptionDetailVm>();

    readonly doc = new PocketDocumentLoader(() => {
        const p = this.prescription();
        const clinicId = p.clinicId ?? this.auth.getClinicId();

        return clinicId && p.petId ? forkJoin({ header: this.printouts.getPrintHeader(clinicId), pet: this.pets.getPetById(p.petId) }) : throwError(() => new Error('Reçetenin kliniği ya da hastası bilinmiyor.'));
    }, 'Reçete çıktısı hazırlanamadı.');

    protected readonly eReceteNumber = computed(() => {
        const hbs = this.prescription().hbs;

        return hbs?.status === 'Entered' ? printText(hbs.referenceNumber) : null;
    });

    protected readonly text = printText;
    protected readonly meta = medicineMetaParts;
    protected readonly date = formatDateDisplay;
    protected readonly chips = (pet: Parameters<typeof petChips>[0]) => petChips(pet, 'prescription');

    protected title(petName: string): string {
        const name = printText(petName) ?? printText(this.prescription().petName);

        return name ? `${possessiveName(name)} ilaçları` : 'İlaçlar';
    }
}
