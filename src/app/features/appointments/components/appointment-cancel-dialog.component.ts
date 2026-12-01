import { ChangeDetectionStrategy, Component, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CheckboxModule } from 'primeng/checkbox';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { type AppointmentCancelResult, AppointmentsService } from '@/app/entities/appointment/services/appointments.service';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { formatUtcIsoAsLocalDateDisplay, formatUtcIsoAsLocalTimeDisplay } from '@/app/shared/utils/date.utils';

/** İptal edilecek randevu (liste satırından yeterli alanlar). */
export interface AppointmentCancelTarget {
    id: string;
    petName: string;
    clientName: string;
    scheduledAtUtc: string | null;
}

/**
 * Randevu iptali (`Appointments.Cancel`, `POST …/cancel`); gerekçe opsiyonel (en çok 500), yazılırsa sunucu randevu notuna ekler.
 * Başarıda `cancelled` sunucunun "Geri al" süresini taşır (APPOINTMENT_CANCEL_UNDO_API_CONTRACT.md); bandı çağıran gösterir.
 * "Sahibine e-postayla haber ver" seçilirse iptalden sonra bildirim ucu çağrılır; bildirim gittiyse "Geri al" sunulmaz (sahip yanlış
 * bilgilenmesin). Bildirim gidemezse (ör. e-posta yok) iptal geçerli kalır, neden bantta yazar.
 * Yetki ve durum (`canCancelAppointment`) denetimi çağıran bileşende yapılır.
 */
@Component({
    selector: 'app-appointment-cancel-dialog',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, CheckboxModule, ReasonConfirmDialogComponent],
    template: `
        <app-reason-confirm-dialog
            [(visible)]="visible"
            header="Randevuyu iptal et"
            [summary]="summary()"
            description="Randevu iptal edilecek. Birkaç saniye içinde Geri al ile vazgeçebilirsiniz. Gerekçe yazarsanız randevu notlarına eklenir."
            confirmLabel="Randevuyu iptal et"
            failureFallback="Randevu iptal edilemedi."
            [reasonOptional]="true"
            [execute]="execute"
            (confirmed)="cancelled.emit(lastResult ?? { undoWindowSeconds: 0 })"
        >
            <label class="flex items-start gap-2 mb-3 text-sm">
                <p-checkbox inputId="apptCancelNotify" [binary]="true" [ngModel]="notifyOwner()" (ngModelChange)="notifyOwner.set($event)" data-testid="appointment-cancel-notify" />
                <span>Sahibine e-postayla haber ver <span class="text-muted-color">(gönderilirse iptal geri alınamaz)</span></span>
            </label>
        </app-reason-confirm-dialog>
    `
})
export class AppointmentCancelDialogComponent {
    readonly visible = model(false);
    readonly target = input<AppointmentCancelTarget | null>(null);
    readonly cancelled = output<AppointmentCancelResult>();

    private readonly appointmentsService = inject(AppointmentsService);

    protected summary(): string | null {
        const t = this.target();

        if (!t) {
            return null;
        }

        const when = t.scheduledAtUtc ? `${formatUtcIsoAsLocalDateDisplay(t.scheduledAtUtc)} ${formatUtcIsoAsLocalTimeDisplay(t.scheduledAtUtc)}` : null;

        return [t.petName, t.clientName, when].filter((x) => !!x).join(' · ');
    }

    /** Son başarılı iptalin sonucu; `confirmed` olayında dışarı verilir. */
    protected lastResult: AppointmentCancelResult | null = null;

    /** Pencere her açılışta işaretsiz başlar (bildirim bilinçli seçilir). */
    readonly notifyOwner = signal(false);

    protected readonly execute = (reason: string) => {
        const id = this.target()!.id;
        const notify = this.notifyOwner();

        return this.appointmentsService.cancelAppointment(id, reason).pipe(
            switchMap((result) =>
                notify
                    ? this.appointmentsService.notifyCancellation(id).pipe(
                          map((): AppointmentCancelResult => ({ undoWindowSeconds: 0, ownerNotice: 'Sahibine e-postayla bildirildi.' })),
                          catchError((e: unknown) => of<AppointmentCancelResult>({ ...result, ownerNotice: `Sahibine bildirilemedi: ${e instanceof Error ? e.message : 'bilinmeyen hata'}` }))
                      )
                    : of(result)
            ),
            tap((result) => {
                this.lastResult = result;
                this.notifyOwner.set(false);
            })
        );
    };
}
