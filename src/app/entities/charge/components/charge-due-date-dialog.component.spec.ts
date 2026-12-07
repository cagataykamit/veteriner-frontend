import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ChargeDueDateService } from '@/app/entities/charge/services/charge-due-date.service';
import { istanbulTodayYmd } from '@/app/entities/charge/utils/charge-due-date.utils';
import { addGregorianDaysToYmd } from '@/app/shared/utils/date.utils';
import { ChargeDueDateDialogComponent, type ChargeDueDateTarget } from './charge-due-date-dialog.component';

const target = (id: string, dueDate: string | null): ChargeDueDateTarget => ({ id, description: `Ücret ${id}`, petName: null, outstandingAmount: 100, dueDate });

describe('ChargeDueDateDialogComponent (M7)', () => {
    const today = istanbulTodayYmd();
    const setDueDate = vi.fn(() => of([]));

    const open = (charges: ChargeDueDateTarget[]) => {
        TestBed.configureTestingModule({ imports: [ChargeDueDateDialogComponent], providers: [{ provide: ChargeDueDateService, useValue: { setDueDate } }] });
        const fixture = TestBed.createComponent(ChargeDueDateDialogComponent);

        fixture.componentRef.setInput('charges', charges);
        fixture.componentInstance.visible.set(true);
        TestBed.flushEffects();

        return fixture.componentInstance;
    };

    it('ortak vade hâlâ geçerliyse dolu gelir; geçmiş vade doldurulmaz (yenisi seçilir)', () => {
        const future = addGregorianDaysToYmd(today, 10)!;

        expect(open([target('a', future), target('b', future)]).dueDate()).toBe(future);
        TestBed.resetTestingModule();
        expect(open([target('a', addGregorianDaysToYmd(today, -3)!)]).dueDate()).toBe('');
    });

    it('seçili ücretlere vade kaydeder; seçimden çıkarılan gönderilmez', () => {
        const c = open([target('a', null), target('b', null)]);
        const due = addGregorianDaysToYmd(today, 7)!;

        c.toggle('b', false);
        c.dueDate.set(due);
        c.save(c.dueDate());

        expect(setDueDate).toHaveBeenLastCalledWith(['a'], due);
        expect(c.visible()).toBe(false);
    });
});
