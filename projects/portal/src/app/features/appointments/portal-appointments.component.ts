import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { PortalSessionService } from '@portal/app/core/auth/portal-session.service';
import { PortalClinicContact, PortalClinicContactService } from '@portal/app/features/clinic/portal-clinic-contact.service';
import { portalPagedLoad } from '@portal/app/shared/data/portal-load';
import { formatPortalDay, formatPortalTime, formatPortalWeekday } from '@portal/app/shared/format/portal-date';
import { appointmentStatus, appointmentTypeLabel, telHref } from '@portal/app/shared/format/portal-labels';
import { PortalAddToCalendar } from '@portal/app/shared/ui/portal-add-to-calendar.component';
import { PortalEmptyState, PortalErrorState, PortalSkeleton } from '@portal/app/shared/ui/portal-states.component';
import { PortalAppointment, PortalAppointmentScope, PortalAppointmentsApi } from './portal-appointments.api';

const TABS: readonly { readonly scope: PortalAppointmentScope; readonly label: string }[] = [
    { scope: 'upcoming', label: 'Yaklaşan' },
    { scope: 'past', label: 'Geçmiş' }
];

/**
 * Randevularım (sözleşme §6.4): yaklaşan ve geçmiş (varsayılan son 12 ay; "Daha eskileri göster" ile tamamı) sekmeleri,
 * "Daha fazla göster" ile sayfalama.
 * İptal edilen ve gelinmeyen randevular da durum rozetiyle listelenir. Sekme adres çubuğunda (`?scope=past`) tutulur.
 * Takvime eklenebilen randevuda (backend `googleCalendarUrl` verir) "Takvime ekle" düğmeleri çıkar (TIER-020).
 */
@Component({
    selector: 'portal-appointments',
    standalone: true,
    imports: [RouterLink, ButtonModule, PortalAddToCalendar, PortalEmptyState, PortalErrorState, PortalSkeleton],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './portal-appointments.component.html'
})
export class PortalAppointmentsComponent {
    protected readonly session = inject(PortalSessionService);
    private readonly api = inject(PortalAppointmentsApi);
    private readonly contacts = inject(PortalClinicContactService);
    private readonly router = inject(Router);

    readonly tabs = TABS;

    /** Sorgu parametresi `scope`; bilinmeyen değer "yaklaşan" sayılır. */
    readonly scope = input<string | undefined>(undefined);
    readonly activeScope = computed<PortalAppointmentScope>(() => (this.scope() === 'past' ? 'past' : 'upcoming'));

    readonly list = portalPagedLoad<PortalAppointment>();
    /** Geçmiş sekmesinde 12 aydan eski randevular da isteniyor mu (veri gizlenmez kuralı). Sekme ya da klinik değişince sıfırlanır. */
    readonly includeOlder = signal(false);

    private readonly calendarRequests = new Map<string, () => Observable<Blob>>();

    /** Gelemeyecek sahibin yolu (PO-02): planlı randevuda "kliniği ara"; telefon yoksa satır yazılmaz (H9). */
    private readonly contact = signal<PortalClinicContact | null>(null);
    readonly callHref = computed(() => telHref(this.contact()?.phone));

    /** Randevular bağın kliniğinden farklı bir klinikteyse (aynı işletmenin şubesi) klinik adı her satırda yazılır. */
    readonly showClinic = computed(() => {
        const clinicId = this.session.activeLink()?.clinicId;

        return this.list.items().some((a) => a.clinicId !== clinicId);
    });

    constructor() {
        effect((onCleanup) => {
            const linkId = this.session.activeLink()?.linkId;

            untracked(() => {
                this.contact.set(null);

                if (linkId) {
                    const sub = this.contacts.contact(linkId).subscribe((c) => this.contact.set(c));

                    onCleanup(() => sub.unsubscribe());
                }
            });
        });
        effect(() => {
            const link = this.session.activeLink();
            const scope = this.activeScope();

            untracked(() => {
                this.includeOlder.set(false);

                if (link) {
                    this.list.run((page) => this.api.appointments(link.linkId, scope, page));
                }
            });
        });
    }

    /** Geçmişte 12 aydan eskileri de getirir: liste baştan, sınırsız ve sayfalı yüklenir. */
    showOlder(): void {
        const link = this.session.activeLink();

        if (!link || this.activeScope() !== 'past' || this.includeOlder()) {
            return;
        }

        this.includeOlder.set(true);
        this.list.run((page) => this.api.appointments(link.linkId, 'past', page, undefined, true));
    }

    selectTab(scope: PortalAppointmentScope): void {
        if (scope !== this.activeScope()) {
            void this.router.navigate([], { queryParams: { scope: scope === 'past' ? 'past' : null }, replaceUrl: true });
        }
    }

    when(a: PortalAppointment): string {
        return `${formatPortalWeekday(a.scheduledAtUtc)}, ${formatPortalDay(a.scheduledAtUtc)} · ${formatPortalTime(a.scheduledAtUtc)}`;
    }

    detail(a: PortalAppointment): string {
        return [a.petName, appointmentTypeLabel(a.appointmentType), a.durationMinutes > 0 ? `${a.durationMinutes} dk` : ''].filter(Boolean).join(' · ');
    }

    status(a: PortalAppointment) {
        return appointmentStatus(a.status);
    }

    /** Satırın .ics isteği; aynı randevu için aynı işlev döner (girdi her çizimde değişmez). */
    calendarFile(a: PortalAppointment): () => Observable<Blob> {
        let request = this.calendarRequests.get(a.appointmentId);

        if (!request) {
            request = () => this.api.calendar(this.session.activeLink()?.linkId ?? '', a.appointmentId);
            this.calendarRequests.set(a.appointmentId, request);
        }

        return request;
    }

    emptyMessage(): string {
        if (this.activeScope() !== 'past') {
            return 'Yaklaşan randevunuz yok.';
        }

        return this.includeOlder() ? 'Geçmiş randevunuz yok.' : 'Son 12 ayda geçmiş randevunuz yok.';
    }
}
