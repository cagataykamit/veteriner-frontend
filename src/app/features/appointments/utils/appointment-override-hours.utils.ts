import { panelBookingHours } from '@/app/entities/clinic/data/clinic-working-hours.mapper';
import type { ClinicWorkingHourVm } from '@/app/entities/clinic/models/clinic-working-hours-vm.model';
import type { SelectOption } from '@/app/shared/forms/client-pet-selection.utils';

/**
 * Randevu formunun saat listesi (süreç denetimi bulgu 5/52): `Appointments.Override` izni olan kullanıcı mesai dışı ve kapalı günde de
 * saat seçebilir; liste kısıtsız haftadan kurulur ve sunucu kaydı gerekçe ister. İzni olmayan için klinik kısıtı aynen geçerlidir.
 */
export function bookingDayForUser(hours: readonly ClinicWorkingHourVm[], enforceWorkingHours: boolean, canOverride: boolean, dayOfWeek: number): ClinicWorkingHourVm | null {
    return panelBookingHours(hours, enforceWorkingHours && !canOverride).find((x) => x.dayOfWeek === dayOfWeek) ?? null;
}

function minutes(hm: string | null): number | null {
    const m = /^(\d{1,2}):(\d{2})/.exec(hm ?? '');

    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * Tanımlı çalışma gününün dışında kalan saatleri etiketler ("· mesai dışı", "· kapalı gün", "· mola"); kullanıcı aşmayı bilerek seçer.
 * `definedDay` kliniğin gerçek günüdür (`panelBookingHours`); kısıt kapalıysa etiket yoktur.
 */
export function markOutOfHoursOptions(options: readonly SelectOption[], definedDay: ClinicWorkingHourVm | null, durationMinutes: number, enforceWorkingHours: boolean): SelectOption[] {
    if (!enforceWorkingHours) {
        return [...options];
    }

    const open = minutes(definedDay?.opensAt ?? null);
    const close = minutes(definedDay?.closesAt ?? null);
    const breakStart = minutes(definedDay?.breakStartsAt ?? null);
    const breakEnd = minutes(definedDay?.breakEndsAt ?? null);

    return options.map((o) => {
        const start = minutes(o.value);

        if (start === null) {
            return o;
        }

        const end = start + durationMinutes;
        const tag =
            !definedDay || definedDay.isClosed || open === null || close === null
                ? 'kapalı gün'
                : start < open || end > close
                  ? 'mesai dışı'
                  : breakStart !== null && breakEnd !== null && start < breakEnd && end > breakStart
                    ? 'mola'
                    : null;

        return tag ? { value: o.value, label: `${o.label} · ${tag}` } : o;
    });
}
