import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { UnsavedChangesService } from '@/app/shared/ui/unsaved-changes/unsaved-changes.service';
import { TreatmentFormComponent } from '@/app/entities/procedure/components/treatment-form.component';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ExaminationDetailVm, ExaminationRelatedSummaryVm } from '@/app/entities/examination/models/examination-vm.model';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { ExaminationProceduresSectionComponent } from './examination-procedures-section.component';

const exam = { id: 'e1', clientId: 'client-1', clientName: 'Ali Veli', petId: 'pet-1', petName: 'Pamuk', status: 'Draft' } as ExaminationDetailVm;
const summary = {
    examinationId: 'e1',
    treatments: [{ id: 't1', treatmentDateUtc: '2026-10-08T11:00:00Z', clinicId: null, clinicName: null, title: 'Serum' }],
    prescriptions: [],
    labResults: [],
    hospitalizations: [],
    vaccinations: [
        { id: 'v9', vaccineName: 'Kuduz', status: 'Applied', appliedAtUtc: '2026-10-08T12:00:00Z', dueAtUtc: null, clinicId: null, clinicName: null },
        { id: 'v8', vaccineName: 'Karma', status: 'Scheduled', appliedAtUtc: null, dueAtUtc: '2026-11-08T12:00:00Z', clinicId: null, clinicName: null },
        { id: 'v7', vaccineName: 'Lösemi', status: 'Cancelled', appliedAtUtc: null, dueAtUtc: '2026-10-09T12:00:00Z', clinicId: null, clinicName: null }
    ],
    imaging: [
        { id: 'i1', performedAtUtc: '2026-10-08T13:00:00Z', modality: 'XRay', description: 'Sol arka bacak', cancelled: false, addedAfterFinalization: true, clinicId: null, clinicName: null },
        { id: 'i2', performedAtUtc: '2026-10-08T14:00:00Z', modality: 'Ultrasound', description: null, cancelled: true, addedAfterFinalization: false, clinicId: null, clinicName: null }
    ],
    payments: []
} as unknown as ExaminationRelatedSummaryVm;

describe('ExaminationProceduresSectionComponent', () => {
    let fixture: ComponentFixture<ExaminationProceduresSectionComponent>;
    let cmp: ExaminationProceduresSectionComponent;
    let changed: number;
    let blocked: boolean;

    const create = (vm: ExaminationDetailVm = exam, claims: string[] = ['Treatments.Create', 'Vaccinations.Create']) => {
        TestBed.configureTestingModule({
            imports: [ExaminationProceduresSectionComponent],
            providers: [
                provideRouter([]),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: API_BASE_URL, useValue: 'http://api.test' },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c), getClinicName: () => 'K', getClinicId: () => 'c', getUserId: () => 'u1' } },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => blocked } }
            ]
        });
        fixture = TestBed.createComponent(ExaminationProceduresSectionComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('exam', vm);
        fixture.componentRef.setInput('summary', summary);
        changed = 0;
        cmp.changed.subscribe(() => changed++);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    };

    beforeEach(() => {
        blocked = false;
    });

    it('özet kayıtlarını tek listede tür etiketiyle gösterir', () => {
        const el = create();
        const list = el.querySelector('[data-testid="procedure-list"]');

        expect(list?.textContent).toContain('Tedavi');
        expect(list?.textContent).toContain('Serum');
    });

    it('Ekle yan paneli açar; müşteri, hayvan ve muayene bağlamı forma taşınır', () => {
        create();
        cmp.open('treatment');
        fixture.detectChanges();

        expect(cmp.drawerVisible()).toBe(true);
        const ctx = cmp.contextParams();

        expect(ctx.get('clientId')).toBe('client-1');
        expect(ctx.get('petId')).toBe('pet-1');
        expect(ctx.get('examinationId')).toBe('e1');
        expect(document.body.querySelector('app-treatment-form')).not.toBeNull();
    });

    it('lab istemi ve reçete ekleme izinle görünür; aynı muayene bağlamıyla ilgili form yan panelde açılır (EXAM-010)', () => {
        const el = create(exam, ['LabResults.Create', 'Prescriptions.Create']);

        expect(el.querySelector('[data-testid="procedure-add-lab"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="procedure-add-prescription"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="procedure-add-treatment"]')).toBeNull();

        (el.querySelector('[data-testid="procedure-add-lab"]') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(cmp.drawerTitle()).toBe('Lab istemi ekle');
        expect(document.body.querySelector('app-lab-result-form')).not.toBeNull();
        expect(cmp.contextParams().get('examinationId')).toBe('e1');

        cmp.close();
        (el.querySelector('[data-testid="procedure-add-prescription"]') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(cmp.drawerTitle()).toBe('Reçete ekle');
        expect(document.body.querySelector('app-prescription-form')).not.toBeNull();
    });

    it('kayıttan sonra panel kapanır, aynı muayenede kalınır ve liste yenileme istenir', () => {
        create();
        cmp.open('treatment');
        cmp.onSaved('treatment');

        expect(cmp.drawerVisible()).toBe(false);
        expect(changed).toBe(1);
        expect(cmp.notice()).toBe('Tedavi kaydedildi.');
    });

    it('aşı satırları özetten gelir; planlı ve iptal etiketlenir, iptal silik ve üstü çizili görünür', () => {
        const el = create();
        const items = Array.from(el.querySelectorAll('[data-testid="procedure-list"] li'));
        const byText = (t: string) => items.find((li) => li.textContent?.includes(t)) as HTMLElement;

        expect(byText('Kuduz')).toBeDefined();
        expect(byText('Karma').textContent).toContain('Planlı');
        const cancelled = byText('Lösemi');

        expect(cancelled.textContent).toContain('İptal');
        expect(cancelled.getAttribute('data-cancelled')).toBe('true');
        expect(cancelled.querySelector('.line-through')).not.toBeNull();
        expect(byText('Kuduz').getAttribute('data-cancelled')).toBeNull();
    });

    it('görüntüleme satırları özetten gelir: tür etiketi, açıklama, detay bağlantısı; iptal silik, ek kayıt rozetli', () => {
        const el = create();
        const items = Array.from(el.querySelectorAll('[data-testid="procedure-list"] li'));
        const byText = (t: string) => items.find((li) => li.textContent?.includes(t)) as HTMLElement;
        const xray = byText('Röntgen');

        expect(xray.textContent).toContain('Görüntüleme');
        expect(xray.textContent).toContain('Sol arka bacak');
        expect(xray.querySelector('a')?.getAttribute('href')).toBe('/panel/imaging/i1');
        expect(xray.querySelector('[data-testid="procedure-late-entry"]')?.textContent).toContain('Kesinleştirmeden sonra eklendi');
        expect(xray.getAttribute('data-cancelled')).toBeNull();
        const cancelled = byText('Ultrason');

        expect(cancelled.textContent).toContain('İptal');
        expect(cancelled.getAttribute('data-cancelled')).toBe('true');
        expect(cancelled.querySelector('[data-testid="procedure-late-entry"]')).toBeNull();
    });

    it('aşı kaydı stok bildirimiyle gelir; liste yerel eklenmez, özetten tazelenmesi istenir (çift satır yok)', () => {
        create();
        const before = cmp.rows().length;

        cmp.onVaccinationSaved({ id: 'v1', stockNotice: { text: 'Aşı kaydedildi; kalan stok 8 doz.', warn: false } });

        expect(cmp.notice()).toContain('kalan stok 8 doz');
        expect(cmp.rows().length).toBe(before);
        expect(changed).toBe(1);
    });

    it('sonraki dozu olan aşı kaydında aşı hatırlatması gitmiyorsa bildirimin altında uyarı çıkar', () => {
        const el = create(exam, ['Vaccinations.Create', 'Reminders.Read']);
        const http = TestBed.inject(HttpTestingController);

        cmp.onVaccinationSaved({ id: 'v1', dueAtUtc: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString() });
        fixture.detectChanges();
        http.expectOne('http://api.test/api/v1/reminders/settings').flush({
            appointmentRemindersEnabled: true,
            appointmentReminderHoursBefore: 24,
            vaccinationRemindersEnabled: false,
            vaccinationReminderDaysBefore: 3,
            emailChannelEnabled: true,
            updatedAtUtc: null,
            sendsAppointmentReminders: true,
            sendsVaccinationReminders: false
        });
        fixture.detectChanges();

        expect(el.querySelector('[data-testid="vaccination-reminder-nudge"]')?.textContent).toContain('Sonraki doz için sahibine haber gitmeyecek.');

        cmp.onSaved('treatment');
        fixture.detectChanges();

        expect(el.querySelector('[data-testid="vaccination-reminder-nudge"]')).toBeNull();
        http.verify();
    });

    it('özet boşsa nötr ve kompakt (tek satır) boş durum gösterir', () => {
        const el = create();

        fixture.componentRef.setInput('summary', { ...summary, treatments: [], vaccinations: [], imaging: [] });
        fixture.detectChanges();

        expect(el.querySelector('[data-testid="procedure-list"]')).toBeNull();
        expect(el.querySelector('[data-testid="procedure-empty"]')?.textContent).toContain('Gösterilecek işlem kaydı yok.');
        expect(el.querySelector('app-empty-state')).toBeNull();
    });

    it('kesinleşmiş muayenede tedavi gerekçeli geç kayıt için açılır; kural özeti gösterilir (ADR-043 AK-6)', () => {
        const el = create({ ...exam, status: 'Finalized' } as ExaminationDetailVm);

        cmp.open('treatment');
        fixture.detectChanges();

        expect(cmp.drawerVisible()).toBe(true);
        expect(el.querySelector('[data-testid="procedure-lock-reason"]')?.textContent).toContain('Muayene kesinleşti');
    });

    it('kesinleşmiş muayenede reçete açılır; gerekçe formda istenir (ADR-013 eki)', () => {
        create({ ...exam, status: 'Finalized' } as ExaminationDetailVm);

        expect(cmp.state('prescription').disabled).toBe(false);
        expect(cmp.state('prescription').reason).toBeNull();
        expect(cmp.state('prescription').note).toContain('gerekçeyle');
    });

    it('salt okunur kurumda ekleme kapanır ve neden gösterilir', () => {
        blocked = true;
        const el = create();

        expect(el.querySelector('[data-testid="procedure-lock-reason"]')?.textContent).toContain('salt okunur');
        cmp.open('treatment');
        expect(cmp.drawerVisible()).toBe(false);
    });

    it('müşteri veya hayvanı olmayan muayenede ekleme kapalıdır', () => {
        create({ ...exam, petId: null } as ExaminationDetailVm);

        expect(cmp.state('treatment').disabled).toBe(true);
        expect(cmp.state('treatment').reason).toContain('hasta');
    });

    describe('yan panel kapanışı (tek kural: kaydedilmemiş değişiklik onayı)', () => {
        /** Ortak soru taklidi: `answer(true)` "Kaydetmeden çık", `answer(false)` "Sayfada kal". */
        const confirmSpy = () => {
            let resolve: (leave: boolean) => void = () => undefined;
            const spy = vi.spyOn(TestBed.inject(UnsavedChangesService), 'confirmLeave').mockImplementation(() => new Promise<boolean>((r) => (resolve = r)));
            const answer = async (leave: boolean) => {
                resolve(leave);
                await new Promise((r) => setTimeout(r));
                fixture.detectChanges();
            };

            return { spy, answer };
        };

        const treatmentForm = () => fixture.debugElement.query(By.directive(TreatmentFormComponent)).componentInstance as TreatmentFormComponent;
        const pressEscape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

        const clickMask = () => {
            const mask = document.createElement('div');

            mask.className = 'p-drawer-mask';
            document.body.appendChild(mask);
            mask.click();
            mask.remove();
        };

        it('temiz formda İptal, Esc ve dışarı tıklama sorusuz kapatır', () => {
            create();
            const { spy } = confirmSpy();

            for (const closeBy of [() => treatmentForm().cancel(), pressEscape, clickMask]) {
                cmp.open('treatment');
                fixture.detectChanges();
                expect(cmp.drawerVisible()).toBe(true);
                closeBy();
                fixture.detectChanges();
                expect(cmp.drawerVisible()).toBe(false);
            }

            expect(spy).not.toHaveBeenCalled();
        });

        it('çarpı düğmesi panelin kendi kapatıcısı değil, aynı kuraldan geçer', () => {
            create();
            cmp.open('treatment');
            fixture.detectChanges();

            (document.body.querySelector('[data-testid="procedure-drawer-close"]') as HTMLButtonElement).click();
            fixture.detectChanges();

            expect(cmp.drawerVisible()).toBe(false);
        });

        it('kirli formda sorulur; "Kaydetmeden çık" kapatır', async () => {
            create();
            const { spy, answer } = confirmSpy();

            cmp.open('treatment');
            fixture.detectChanges();
            treatmentForm().form.controls.title.setValue('Serum');
            treatmentForm().form.controls.title.markAsDirty();

            pressEscape();
            fixture.detectChanges();

            expect(spy).toHaveBeenCalledTimes(1);
            expect(cmp.drawerVisible()).toBe(true);
            expect(cmp.hasUnsavedChanges()).toBe(true);

            await answer(true);

            expect(cmp.drawerVisible()).toBe(false);
        });

        it('"Sayfada kal" paneli açık bırakır ve girilen bilgi korunur', async () => {
            create();
            const { answer } = confirmSpy();

            cmp.open('treatment');
            fixture.detectChanges();
            treatmentForm().form.controls.title.setValue('Serum');
            treatmentForm().form.controls.title.markAsDirty();

            treatmentForm().cancel();
            fixture.detectChanges();
            await answer(false);

            expect(cmp.drawerVisible()).toBe(true);
            expect(treatmentForm().form.controls.title.value).toBe('Serum');
        });

        it('kayıt başarılıysa onay sorulmaz', () => {
            create();
            const { spy } = confirmSpy();

            cmp.open('treatment');
            fixture.detectChanges();
            treatmentForm().form.controls.title.setValue('Serum');
            treatmentForm().form.controls.title.markAsDirty();
            cmp.onSaved('treatment');

            expect(cmp.drawerVisible()).toBe(false);
            expect(spy).not.toHaveBeenCalled();
        });
    });
});
