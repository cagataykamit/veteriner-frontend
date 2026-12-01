import type { Mock } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '@/app/core/auth/auth.service';
import { WhatsAppReminderService } from '@/app/entities/whatsapp-reminder/services/whatsapp-reminder.service';
import { APPOINTMENTS_CANCEL_CLAIM, APPOINTMENTS_RESCHEDULE_CLAIM } from '@/app/core/auth/operation-claims.constants';
import type { AppointmentListItemVm } from '@/app/entities/appointment/models/appointment-vm.model';
import { ReasonConfirmDialogComponent } from '@/app/shared/ui/reason-confirm-dialog/reason-confirm-dialog.component';
import { isLastRowAction, isRightAfterDetail, rowDangerActions, rowEditActions } from '@/app/shared/ui/row-action-button/row-action-button.testing';
import { AppointmentsService } from '@/app/entities/appointment/services/appointments.service';
import { WaitlistService } from '@/app/entities/waitlist/services/waitlist.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { istanbulTodayYmd } from '@/app/features/appointments/utils/appointment-schedule-validation.utils';
import { addGregorianDaysToYmd } from '@/app/shared/utils/date.utils';
import { AppointmentsListPageComponent } from './appointments-list-page.component';

const STATE_KEY = 'panel:appointments:listState';

describe('AppointmentsListPageComponent — karttan gelen süzgeç bağlantısı', () => {
    const setup = (query: Record<string, string>) => {
        const getAppointments = vi
            .fn()
            .mockName('getAppointments')
            .mockReturnValue(of({ items: [], page: 1, pageSize: 10, totalItems: 0, totalPages: 0 }));

        TestBed.configureTestingModule({
            imports: [AppointmentsListPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
                { provide: AppointmentsService, useValue: { getAppointments } },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: WhatsAppReminderService, useValue: { sendAndOpen: () => of(null) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        const fixture = TestBed.createComponent(AppointmentsListPageComponent);

        fixture.detectChanges();

        return { fixture, getAppointments, navigate, cmp: fixture.componentInstance };
    };

    beforeEach(() => sessionStorage.removeItem(STATE_KEY));
    afterEach(() => sessionStorage.removeItem(STATE_KEY));

    it('status ve fromDate API çağrısına gider, süzgeç çubuğunda etkin görünür ve adres çubuğundan kaldırılır', () => {
        const { getAppointments, navigate, cmp } = setup({ petId: 'pet-1', status: '0', fromDate: '2026-10-16' });
        const args = vi.mocked(getAppointments).mock.lastCall![0];

        expect(args.petId).toBe('pet-1');
        expect(args.status).toBe('0');
        expect(args.fromDate).toBe('2026-10-16');
        expect(args.toDate).toBeUndefined();
        expect(cmp.statusFilter).toBe('0');
        expect(cmp.fromDateInput).toBe('2026-10-16');
        expect(cmp.isStatusActive()).toBe(true);
        expect(cmp.isFromDateActive()).toBe(true);
        expect(cmp.isToDateActive()).toBe(false);
        expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { status: null, fromDate: null, toDate: null }, replaceUrl: true }));
    });

    it('bağlantı süzgeçleri oturumdaki eski süzgeçlerin (arama, sayfa) yerine geçer', () => {
        sessionStorage.setItem(STATE_KEY, JSON.stringify({ search: 'eski', status: '2', fromDate: '2025-01-01', toDate: '2025-01-31', page: 3, pageSize: 20 }));

        const { getAppointments } = setup({ fromDate: '2026-10-16', toDate: '2026-10-16' });
        const args = vi.mocked(getAppointments).mock.lastCall![0];

        expect(args.search).toBeUndefined();
        expect(args.status).toBeUndefined();
        expect(args.fromDate).toBe('2026-10-16');
        expect(args.toDate).toBe('2026-10-16');
        expect(args.page).toBe(1);
        expect(JSON.parse(sessionStorage.getItem(STATE_KEY)!).fromDate).toBe('2026-10-16');
    });

    it('geçersiz değerler yok sayılır; süzgeç parametresi yoksa oturum durumu korunur ve adres değiştirilmez', () => {
        sessionStorage.setItem(STATE_KEY, JSON.stringify({ search: '', status: '1', fromDate: '', toDate: '', page: 2, pageSize: 10 }));

        const { getAppointments, navigate } = setup({ status: 'x', fromDate: '16.10.2026' });
        const args = vi.mocked(getAppointments).mock.lastCall![0];

        expect(args.status).toBe('1');
        // Geçersiz fromDate uygulanmaz; varsayılan dönem (yaklaşan) bugünden başlatır.
        expect(args.fromDate).toBe(istanbulTodayYmd());
        expect(args.page).toBe(2);
        expect(navigate).not.toHaveBeenCalled();
    });
});

describe('AppointmentsListPageComponent — dönem (Yaklaşan / Geçmiş / Tümü)', () => {
    const PERIOD_KEY = 'vetinity.appointments.period';

    const setup = () => {
        const getAppointments = vi
            .fn()
            .mockName('getAppointments')
            .mockReturnValue(of({ items: [], page: 1, pageSize: 10, totalItems: 0, totalPages: 0 }));

        TestBed.configureTestingModule({
            imports: [AppointmentsListPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: AppointmentsService, useValue: { getAppointments } },
                { provide: AuthService, useValue: { hasOperationClaim: () => true } },
                { provide: WhatsAppReminderService, useValue: { sendAndOpen: () => of(null) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        });
        const fixture = TestBed.createComponent(AppointmentsListPageComponent);

        fixture.detectChanges();

        return { fixture, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance, last: () => vi.mocked(getAppointments).mock.lastCall![0] };
    };

    beforeEach(() => {
        sessionStorage.removeItem(STATE_KEY);
        localStorage.removeItem(PERIOD_KEY);
    });
    afterEach(() => {
        sessionStorage.removeItem(STATE_KEY);
        localStorage.removeItem(PERIOD_KEY);
    });

    it('varsayılan yaklaşan: bugünden itibaren, en yakın üstte; boş listede "Yaklaşan randevu yok."', () => {
        const { el, last } = setup();

        expect(last()).toEqual(expect.objectContaining({ fromDate: istanbulTodayYmd(), toDate: undefined, sort: 'scheduledAtUtc', order: 'asc' }));
        expect(el.querySelector('[data-testid="appt-period"]')?.textContent).toContain('Yaklaşan');
        expect(el.textContent).toContain('Yaklaşan randevu yok.');
    });

    it('Geçmiş: dünün sonuna kadar, en yeni üstte; seçim tarayıcıda hatırlanır', () => {
        const { fixture, cmp, last } = setup();

        cmp.setPeriod('past');
        fixture.detectChanges();
        expect(last()).toEqual(expect.objectContaining({ fromDate: undefined, toDate: addGregorianDaysToYmd(istanbulTodayYmd(), -1), order: 'desc', page: 1 }));
        expect(localStorage.getItem(PERIOD_KEY)).toBe('past');
        TestBed.resetTestingModule();
        expect(setup().cmp.period()).toBe('past');
    });

    it('Tümü: tarih sınırı yok, en yeni üstte', () => {
        localStorage.setItem(PERIOD_KEY, 'all');
        const { last } = setup();

        expect(last()).toEqual(expect.objectContaining({ fromDate: undefined, toDate: undefined, order: 'desc' }));
    });

    it('tarih aralığı girilince aralık artan sıralanır ve dönem seçimi devre dışı kalır', () => {
        localStorage.setItem(PERIOD_KEY, 'past');
        const { fixture, el, cmp, last } = setup();

        cmp.fromDateInput = '2026-12-01';
        cmp.toDateInput = '2026-12-31';
        cmp.applyFilters();
        fixture.detectChanges();
        expect(last()).toEqual(expect.objectContaining({ fromDate: '2026-12-01', toDate: '2026-12-31', order: 'asc' }));
        expect(cmp.isRangeActive()).toBe(true);
        expect(el.textContent).toContain('aralık eskiden yeniye sıralanır');
    });
});

/** ADR-026 madde 6: Düzenle, detay sayfasındaki Düzenle ile aynı yetki (Appointments.Reschedule) ve salt okunur koşuluyla satırda Detay'ın yanındadır. */
describe('AppointmentsListPageComponent — satırda Düzenle', () => {
    const appt: AppointmentListItemVm = {
        id: 'a1',
        scheduledAtUtc: '2026-10-16T07:00:00Z',
        scheduledEndUtc: '2026-10-16T07:30:00Z',
        durationMinutes: 30,
        durationLabel: '30 dk',
        clientId: 'c1',
        clientName: 'Ali Veli',
        petId: 'p1',
        petName: 'Pamuk',
        speciesName: 'Kedi',
        appointmentType: 0,
        appointmentTypeName: null,
        status: 0,
        lifecycleStatus: null
    };

    const create = (claims: string[], mutationBlocked = false): HTMLElement => {
        TestBed.configureTestingModule({
            imports: [AppointmentsListPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: AppointmentsService, useValue: { getAppointments: () => of({ items: [appt], page: 1, pageSize: 10, totalItems: 1, totalPages: 1 }) } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: WhatsAppReminderService, useValue: { sendAndOpen: () => of(null) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => mutationBlocked } }
            ]
        });
        const fixture = TestBed.createComponent(AppointmentsListPageComponent);

        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    beforeEach(() => sessionStorage.removeItem(STATE_KEY));
    afterEach(() => sessionStorage.removeItem(STATE_KEY));

    it("Appointments.Reschedule varsa tabloda Detay'dan hemen sonra düzenleme sayfasına gider", () => {
        const edits = rowEditActions(create([APPOINTMENTS_RESCHEDULE_CLAIM]));

        expect(edits.length, 'tablo; telefonda eylem satır açılınca').toBe(1);

        for (const edit of edits) {
            expect(edit.getAttribute('href')).toBe('/panel/appointments/a1/edit');
            expect(isRightAfterDetail(edit)).toBe(true);
        }
    });

    it('yetki yoksa Düzenle görünmez; salt okunur kiracıda pasiftir', () => {
        expect(rowEditActions(create([])).length).toBe(0);

        TestBed.resetTestingModule();
        const readOnly = rowEditActions(create([APPOINTMENTS_RESCHEDULE_CLAIM], true));

        expect(readOnly.length).toBe(1);
        expect(readOnly.every((e) => e.tagName === 'BUTTON' && e.getAttribute('aria-disabled') === 'true')).toBe(true);
    });
});

/** ADR-026 madde 7: İptal simgesi `Appointments.Cancel` ile yalnız Planlandı randevuda; salt okunur kiracıda yok. */
describe('AppointmentsListPageComponent — satırda İptal', () => {
    const appt = (status: number): AppointmentListItemVm => ({
        id: 'a1',
        scheduledAtUtc: '2026-10-16T07:00:00Z',
        scheduledEndUtc: '2026-10-16T07:30:00Z',
        durationMinutes: 30,
        durationLabel: '30 dk',
        clientId: 'c1',
        clientName: 'Ali Veli',
        petId: 'p1',
        petName: 'Pamuk',
        speciesName: 'Kedi',
        appointmentType: 0,
        appointmentTypeName: null,
        status,
        lifecycleStatus: null
    });

    let getAppointments: Mock;
    let cancelAppointment: Mock;
    let revertCancellation: Mock;

    const create = (
        claims: string[],
        opts: {
            status?: number;
            mutationBlocked?: boolean;
        } = {}
    ) => {
        getAppointments = vi
            .fn()
            .mockName('getAppointments')
            .mockReturnValue(of({ items: [appt(opts.status ?? 0)], page: 1, pageSize: 10, totalItems: 1, totalPages: 1 }));
        cancelAppointment = vi
            .fn()
            .mockName('cancelAppointment')
            .mockReturnValue(of({ undoWindowSeconds: 10 }));
        revertCancellation = vi
            .fn()
            .mockName('revertCancellation')
            .mockReturnValue(of(void 0));
        TestBed.configureTestingModule({
            imports: [AppointmentsListPageComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: AppointmentsService, useValue: { getAppointments, cancelAppointment, revertCancellation } },
                { provide: WaitlistService, useValue: { slot: () => of(null) } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: WhatsAppReminderService, useValue: { sendAndOpen: () => of(null) } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => !!opts.mutationBlocked, planFeatureReady: () => false } }
            ]
        });
        const fixture = TestBed.createComponent(AppointmentsListPageComponent);

        fixture.detectChanges();

        return { fixture, el: fixture.nativeElement as HTMLElement };
    };

    const dialogOf = (fixture: ReturnType<typeof create>['fixture']) => fixture.debugElement.query((d) => d.name === 'app-reason-confirm-dialog').componentInstance as ReasonConfirmDialogComponent;

    beforeEach(() => sessionStorage.removeItem(STATE_KEY));
    afterEach(() => sessionStorage.removeItem(STATE_KEY));

    it("Appointments.Cancel ile Planlandı randevuda tabloda Detay, Düzenle'den sonra son eylemdir", () => {
        const voids = rowDangerActions(create([APPOINTMENTS_RESCHEDULE_CLAIM, APPOINTMENTS_CANCEL_CLAIM]).el);

        expect(voids.length, 'tablo; telefonda eylem satır açılınca').toBe(1);

        for (const v of voids) {
            expect(v.getAttribute('aria-label')).toBe('İptal et');
            expect(isLastRowAction(v)).toBe(true);
            expect(v.closest('app-row-action-button')?.previousElementSibling?.querySelector('.fa-pen-to-square')).not.toBeNull();
        }
    });

    it("Planlandı randevuda müşteri okuma izniyle WhatsApp'tan hatırlat eylemi görünür; başka durumda ve salt okunurda görünmez", () => {
        const whatsapp = (el: HTMLElement) => el.querySelectorAll('app-whatsapp-remind-action').length;

        expect(whatsapp(create(['Clients.Read']).el)).toBe(1);

        TestBed.resetTestingModule();
        expect(whatsapp(create([]).el)).toBe(0);

        TestBed.resetTestingModule();
        expect(whatsapp(create(['Clients.Read'], { mutationBlocked: true }).el)).toBe(0);

        TestBed.resetTestingModule();
        expect(whatsapp(create(['Clients.Read'], { status: 2 }).el)).toBe(0);
    });

    it('yetki yoksa, salt okunur kiracıda ve Planlandı dışındaki durumlarda İptal görünmez', () => {
        expect(rowDangerActions(create([]).el).length).toBe(0);

        TestBed.resetTestingModule();
        expect(rowDangerActions(create([APPOINTMENTS_CANCEL_CLAIM], { mutationBlocked: true }).el).length).toBe(0);

        for (const status of [1, 2, 3]) {
            TestBed.resetTestingModule();
            expect(rowDangerActions(create([APPOINTMENTS_CANCEL_CLAIM], { status }).el).length, `durum ${status}`).toBe(0);
        }
    });

    it('İptal tıklanınca diyalog açılır, onaylanmadan servis çağrılmaz; onayda cancelAppointment çağrılır ve liste yenilenir', () => {
        const { fixture, el } = create([APPOINTMENTS_CANCEL_CLAIM]);

        rowDangerActions(el)[0].click();
        fixture.detectChanges();

        expect(fixture.debugElement.query((d) => d.name === 'app-appointment-cancel-dialog')).not.toBeNull();
        const dialog = dialogOf(fixture);

        expect(dialog.visible()).toBe(true);
        expect(dialog.reasonOptional()).toBe(true);
        expect(dialog.summary()).toContain('Pamuk · Ali Veli · 16.10.2026');
        expect(dialog.description()).toContain('Geri al');
        expect(cancelAppointment).not.toHaveBeenCalled();

        getAppointments.mockClear();
        dialog.form.controls.reason.setValue('Sahibi aradı');
        dialog.onSubmit();

        expect(cancelAppointment).toHaveBeenCalledTimes(1);

        expect(cancelAppointment).toHaveBeenCalledWith('a1', 'Sahibi aradı');
        expect(getAppointments).toHaveBeenCalledTimes(1);
        expect(dialog.visible()).toBe(false);
    });

    it('iptalden sonra "Geri al" bandı süreyle görünür; geri alınca liste yenilenir ve bekleme listesi bilgisi kalkar', () => {
        const { fixture, el } = create([APPOINTMENTS_CANCEL_CLAIM]);

        rowDangerActions(el)[0].click();
        fixture.detectChanges();
        dialogOf(fixture).onSubmit();
        fixture.detectChanges();

        const undo = el.querySelector<HTMLButtonElement>('[data-testid="appointment-cancel-undo-button"]');

        expect(el.querySelector('[data-testid="appointment-cancel-undo"]')?.textContent).toContain('Randevu iptal edildi.');
        expect(undo?.textContent).toContain('Geri al (10)');
        expect(fixture.componentInstance.lastCancelledId()).toBe('a1');

        getAppointments.mockClear();
        undo!.click();
        fixture.detectChanges();

        expect(revertCancellation).toHaveBeenCalledWith('a1');
        expect(getAppointments).toHaveBeenCalledTimes(1);
        expect(fixture.componentInstance.lastCancelledId()).toBeNull();
        expect(el.querySelector('[data-testid="appointment-cancel-undo"]')?.textContent).toContain('İptal geri alındı.');
    });

    it('telefon satırı açılıp İptal et seçilir, vazgeçilirse servis çağrılmaz ve liste yenilenmez (G-04)', () => {
        const { fixture, el } = create([APPOINTMENTS_CANCEL_CLAIM]);

        el.querySelector<HTMLButtonElement>('[data-testid="phone-list-row"]')!.click();
        fixture.detectChanges();
        Array.from(el.querySelectorAll<HTMLButtonElement>('[data-testid="phone-list-detail"] button')).find((b) => b.textContent?.trim() === 'İptal et')!.click();
        fixture.detectChanges();
        const dialog = dialogOf(fixture);

        expect(dialog.visible()).toBe(true);
        getAppointments.mockClear();
        dialog.close();
        fixture.detectChanges();

        expect(cancelAppointment).not.toHaveBeenCalled();
        expect(getAppointments).not.toHaveBeenCalled();
    });
});
