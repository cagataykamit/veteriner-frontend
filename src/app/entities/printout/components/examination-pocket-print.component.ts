import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { forkJoin, throwError } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ExaminationDetailVm, ExaminationRelatedSummaryVm } from '@/app/entities/examination/models/examination-vm.model';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import type { PetDetailVm } from '@/app/entities/pet/models/pet-vm.model';
import { PetsService } from '@/app/entities/pet/services/pets.service';
import { PocketFollowUpComponent } from '@/app/entities/printout/components/pocket-follow-up.component';
import { PocketPrintDialogComponent } from '@/app/entities/printout/components/pocket-print-dialog.component';
import { PocketSheetComponent } from '@/app/entities/printout/components/pocket-sheet.component';
import { PrintoutsService } from '@/app/entities/printout/services/printouts.service';
import { PocketDocumentLoader } from '@/app/entities/printout/utils/pocket-document-loader';
import { earliestFollowUpUtc, examinationDoneItems, examinationVitalTiles, isBeforeToday, petChips, printText } from '@/app/entities/printout/utils/printout.utils';
import { formatDateDisplay, formatTimeDisplay } from '@/app/shared/utils/date.utils';

/**
 * Muayene özeti çıktısı (B · Sıcak cep kartı, A5), hasta sahibine dönük: neden geldiniz, anlattıklarınız (anamnez), bulgular ve vitaller,
 * tanı, bugün yapılanlar (bağlı kayıtlardan, iptaller hariç), evde yapılacaklar ve kontrol günü. İç notlar basılmaz.
 */
@Component({
    selector: 'app-examination-pocket-print',
    standalone: true,
    imports: [ButtonModule, PocketPrintDialogComponent, PocketSheetComponent, PocketFollowUpComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <button pButton type="button" class="p-button-outlined p-button-secondary" (click)="doc.open()" data-testid="examination-print"><i class="pi pi-print"></i>Yazdır</button>
        <app-pocket-print-dialog [(visible)]="doc.visible" header="Muayene özeti" [loading]="doc.loading()" [error]="doc.error()" (retry)="doc.load()">
            @if (doc.value(); as d) {
                @let e = examination();
                <app-pocket-sheet
                    [header]="d.header"
                    kind="Muayene özeti"
                    [title]="title(d.pet.name)"
                    [dateLabel]="date(e.examinedAtUtc)"
                    [dateValue]="time(e.examinedAtUtc)"
                    [documentNumber]="e.documentNumber ?? null"
                    [chips]="chips(d.pet)"
                    [signatory]="e.signatory ?? null"
                >
                    @if (text(e.visitReason); as reason) {
                        <div class="blk">
                            <h2>Neden geldiniz</h2>
                            <p>{{ reason }}</p>
                        </div>
                    }
                    @if (text(e.anamnesis); as anamnesis) {
                        <div class="blk" data-testid="pocket-anamnesis">
                            <h2>Anlattıklarınız</h2>
                            <p>{{ anamnesis }}</p>
                        </div>
                    }
                    @let vitals = vitalTiles(e);
                    @if (vitals.length > 0 || text(e.findings)) {
                        <div class="blk">
                            <h2>Ne bulduk</h2>
                            @if (vitals.length > 0) {
                                <div class="vit">
                                    @for (v of vitals; track v.label) {
                                        <div>
                                            <b>{{ v.value }}</b
                                            >{{ v.label }}
                                        </div>
                                    }
                                </div>
                            }
                            @if (text(e.findings); as findings) {
                                <p>{{ findings }}</p>
                            }
                        </div>
                    }
                    @if (text(e.assessment); as dx) {
                        <div class="blk">
                            <h2>Tanı</h2>
                            <p class="dx">{{ dx }}</p>
                        </div>
                    }
                    @let done = doneItems(d.summary);
                    @if (done.length > 0) {
                        <div class="blk">
                            <h2>Bugün yapılanlar</h2>
                            <ul class="done">
                                @for (item of done; track item) {
                                    <li>{{ item }}</li>
                                }
                            </ul>
                        </div>
                    }
                    @if (text(e.plan); as plan) {
                        <div class="blk">
                            <h2>Evde yapmanız gerekenler</h2>
                            <p>{{ plan }}</p>
                        </div>
                    }
                    <app-pocket-follow-up [dateUtc]="followUp(d.summary)" [phone]="d.header.phone" />
                </app-pocket-sheet>
            }
        </app-pocket-print-dialog>
    `
})
export class ExaminationPocketPrintComponent {
    private readonly printouts = inject(PrintoutsService);
    private readonly pets = inject(PetsService);
    private readonly examinations = inject(ExaminationsService);
    private readonly auth = inject(AuthService);

    readonly examination = input.required<ExaminationDetailVm>();

    readonly doc = new PocketDocumentLoader(() => {
        const e = this.examination();
        const clinicId = e.clinicId ?? this.auth.getClinicId();

        return clinicId && e.petId
            ? forkJoin({ header: this.printouts.getPrintHeader(clinicId), pet: this.pets.getPetById(e.petId), summary: this.examinations.getExaminationRelatedSummary(e.id) })
            : throwError(() => new Error('Muayenenin kliniği ya da hastası bilinmiyor.'));
    }, 'Muayene özeti hazırlanamadı.');

    protected readonly text = printText;
    protected readonly date = formatDateDisplay;
    protected readonly time = formatTimeDisplay;
    protected readonly vitalTiles = examinationVitalTiles;
    protected readonly doneItems = examinationDoneItems;
    protected readonly followUp = (summary: ExaminationRelatedSummaryVm) => earliestFollowUpUtc(summary);
    protected readonly chips = (pet: PetDetailVm) => petChips(pet, 'examination');

    /** Muayene günü basılıyorsa "Karamel bugün", sonra basılıyorsa yalnız ad. */
    protected title(petName: string): string {
        const e = this.examination();
        const name = printText(petName) ?? printText(e.petName) ?? '';
        const examinedToday = !!e.examinedAtUtc && !isBeforeToday(e.examinedAtUtc);

        return examinedToday ? `${name} bugün` : name;
    }
}
