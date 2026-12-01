import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppointmentOverridePromptComponent } from './appointment-override-prompt.component';

/** Süreç denetimi bulgu 5/52: "Yine de kaydet" gerekçe ister. */
describe('AppointmentOverridePromptComponent', () => {
    let fixture: ComponentFixture<AppointmentOverridePromptComponent>;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [AppointmentOverridePromptComponent] });
        fixture = TestBed.createComponent(AppointmentOverridePromptComponent);
        fixture.componentRef.setInput('message', 'Seçilen gün klinik kapalı.');
        fixture.detectChanges();
    });

    const el = (testId: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

    it('kural metnini gösterir; gerekçe en az 5 karakter olmadan kayıt düğmesi kapalıdır', () => {
        expect(el('appointment-override-prompt')?.textContent).toContain('Seçilen gün klinik kapalı.');
        expect((el('appointment-override-confirm') as HTMLButtonElement).disabled).toBe(true);

        fixture.componentInstance.reason.set('Acil');
        fixture.detectChanges();
        expect((el('appointment-override-confirm') as HTMLButtonElement).disabled).toBe(true);
    });

    it('gerekçe kırpılarak yayılır', () => {
        const confirmed = vi.fn().mockName('confirmed');

        fixture.componentInstance.confirmed.subscribe(confirmed);
        fixture.componentInstance.reason.set('  Acil zehirlenme vakası ');
        fixture.detectChanges();
        (el('appointment-override-confirm') as HTMLButtonElement).click();

        expect(confirmed).toHaveBeenCalledWith('Acil zehirlenme vakası');
    });
});
