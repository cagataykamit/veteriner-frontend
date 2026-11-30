import type { ClinicWorkingHourVm } from '@/app/entities/clinic/models/clinic-working-hours-vm.model';
import { appointmentOverrideSummary } from '@/app/entities/appointment/utils/appointment-override.utils';
import { isOverridableAppointmentError } from '@/app/features/appointments/utils/appointment-upsert-error.utils';
import { HttpErrorResponse } from '@angular/common/http';
import { bookingDayForUser, markOutOfHoursOptions } from './appointment-override-hours.utils';

const MONDAY: ClinicWorkingHourVm = { dayOfWeek: 1, dayLabel: 'Pazartesi', isClosed: false, opensAt: '09:00', closesAt: '18:00', breakStartsAt: '12:00', breakEndsAt: '13:00' };
const SUNDAY: ClinicWorkingHourVm = { dayOfWeek: 0, dayLabel: 'Pazar', isClosed: true, opensAt: null, closesAt: null, breakStartsAt: null, breakEndsAt: null };
const opt = (hm: string) => ({ value: hm, label: hm });

/** Süreç denetimi bulgu 5/52: yetkili kullanıcı mesai dışı ve kapalı günde de saat seçer; saatler etiketlenir. */
describe('randevu kuralı aşma — saat listesi', () => {
    it('yetkili kullanıcıya kapalı gün de tüm gün açılır; yetkisize kliniğin günü kalır', () => {
        expect(bookingDayForUser([MONDAY, SUNDAY], true, false, 0)?.isClosed).toBe(true);
        expect(bookingDayForUser([MONDAY, SUNDAY], true, true, 0)).toEqual(expect.objectContaining({ isClosed: false, opensAt: '00:00', closesAt: '23:59' }));
    });

    it('tanımlı günün dışındaki saatler mesai dışı, mola ya da kapalı gün diye etiketlenir', () => {
        const labels = markOutOfHoursOptions([opt('08:00'), opt('10:00'), opt('12:15'), opt('17:45')], MONDAY, 30, true).map((o) => o.label);

        expect(labels).toEqual(['08:00 · mesai dışı', '10:00', '12:15 · mola', '17:45 · mesai dışı']);
        expect(markOutOfHoursOptions([opt('10:00')], SUNDAY, 30, true)[0].label).toBe('10:00 · kapalı gün');
        expect(markOutOfHoursOptions([opt('08:00')], MONDAY, 30, false)[0].label).toBe('08:00');
    });

    it('sunucunun overridable eki ve takvim özeti', () => {
        expect(isOverridableAppointmentError(new HttpErrorResponse({ status: 400, error: { code: 'Appointments.ClinicClosed', overridable: true } }))).toBe(true);
        expect(isOverridableAppointmentError(new HttpErrorResponse({ status: 409, error: { code: 'Appointments.PetTimeConflict' } }))).toBe(false);
        expect(appointmentOverrideSummary(['ClinicClosed', 'OutsideWorkingHours'])).toBe('kapalı gün, mesai dışı');
        expect(appointmentOverrideSummary([])).toBeNull();
    });
});
