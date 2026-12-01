import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, EMPTY } from 'rxjs';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { AuthService } from '@/app/core/auth/auth.service';
import type { ExaminationDetailVm } from '@/app/entities/examination/models/examination-vm.model';
import { AdministrationsService } from '@/app/entities/administration/services/administrations.service';
import { StockBatchService } from '@/app/entities/inventory/services/stock-batch.service';
import { ProductService } from '@/app/entities/inventory/services/product.service';
import { ExaminationsService } from '@/app/entities/examination/services/examinations.service';
import { TenantReadOnlyContextService } from '@/app/core/tenant/tenant-read-only-context.service';
import { TreatmentsService } from '@/app/entities/treatment/services/treatments.service';
import { VaccinationsService } from '@/app/entities/vaccination/services/vaccinations.service';
import { DetailRelatedSummariesService } from '@/app/entities/patient/services/detail-related-summaries.service';
import { RecentlyViewedService } from '@/app/entities/patient/services/recently-viewed.service';
import { ExaminationTemplatesService } from '@/app/entities/examination-template/services/examination-templates.service';
import { VisitsService } from '@/app/entities/visit/services/visits.service';
import { ExaminationProceduresSectionComponent } from '@/app/features/examinations/components/examination-procedures-section.component';
import { ExaminationDetailPageComponent } from './examination-detail-page.component';

const recentlyViewed = { record: vi.fn() };

const detailVm: ExaminationDetailVm = {
    id: 'e1',
    clinicId: 'clinic-1',
    clinicName: null,
    examinedAtUtc: '2026-10-08T10:30:00Z',
    clientId: 'client-1',
    clientName: 'Ali Veli',
    petId: 'pet-1',
    petName: 'Pamuk',
    appointmentId: null,
    visitReason: 'İştahsızlık',
    notes: '—',
    findings: '—',
    assessment: '—',
    anamnesis: '—',
    plan: '—',
    weightKg: null,
    temperatureC: null,
    heartRateBpm: null,
    respiratoryRatePerMin: null,
    vitalsMeasuredAtUtc: null,
    status: 'Draft',
    finalizedAtUtc: null,
    finalizedByName: null,
    rowVersion: 'V1',
    createdAtUtc: null,
    updatedAtUtc: null
};

describe('ExaminationDetailPageComponent — kayıt sonrası toast', () => {
    const create = (queryParams: Record<string, string>) => {
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        const route = TestBed.inject(ActivatedRoute) as unknown as {
            snapshot: {
                queryParamMap: unknown;
            };
        };

        route.snapshot.queryParamMap = convertToParamMap(queryParams);
        const fixture = TestBed.createComponent(ExaminationDetailPageComponent);
        const toastAdd = vi.spyOn(fixture.debugElement.injector.get(MessageService), 'add').mockReturnValue(undefined);

        fixture.detectChanges();

        return { navigate, toastAdd };
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ExaminationDetailPageComponent],
            providers: [
                provideRouter([]),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: API_BASE_URL, useValue: 'http://api.test' },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { queryParamMap: convertToParamMap({}) }, paramMap: of(convertToParamMap({ id: 'e1' })) }
                },
                {
                    provide: ExaminationsService,
                    useValue: {
                        getExaminationById: () => of(detailVm),
                        getExaminationRelatedSummary: () => of({ examinationId: 'e1' })
                    }
                },
                {
                    provide: DetailRelatedSummariesService,
                    useValue: {
                        loadSiblingExaminationsForPet: () => of([]),
                        loadRecentAppointmentsForPetChronological: () => of([])
                    }
                },
                { provide: AdministrationsService, useValue: { getAdministrations: () => of({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 }) } },
                { provide: ProductService, useValue: { getProducts: () => of({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 }) } },
                { provide: StockBatchService, useValue: { getByProduct: () => EMPTY } },
                { provide: VaccinationsService, useValue: { getVaccinations: () => EMPTY } },
                { provide: TreatmentsService, useValue: { getTreatments: () => EMPTY } },
                { provide: AuthService, useValue: { hasOperationClaim: () => true, getClinicId: () => 'c1' } },
                { provide: RecentlyViewedService, useValue: recentlyViewed },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => false } }
            ]
        }).compileComponents();
    });

    it('?saved=1 ile açılınca "Muayene kaydedildi." toast ı gösterilir ve işaret URL den kaldırılır', async () => {
        const { navigate, toastAdd } = create({ saved: '1' });

        // Toast p-toast abone olduktan sonra, mikro görevde atılır.
        expect(toastAdd).not.toHaveBeenCalled();
        await Promise.resolve();
        expect(toastAdd).toHaveBeenCalledTimes(1);

        expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success', detail: 'Muayene kaydedildi.' }));
        expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { saved: null }, replaceUrl: true }));
    });

    it('yüklenen muayene son görüntülenenlere hasta adı, neden ve İstanbul tarihiyle eklenir', () => {
        recentlyViewed.record.mockClear();
        create({});

        expect(recentlyViewed.record).toHaveBeenCalledWith({ kind: 'examination', id: 'e1', title: 'Pamuk', subtitle: 'İştahsızlık · 08.10.2026' });
    });

    it('işaret yokken toast gösterilmez', async () => {
        const { navigate, toastAdd } = create({});

        await Promise.resolve();
        expect(toastAdd).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
    });

    it('AI-001 ile doldurulan muayenede kaydın başında iz satırı; hasta sahibine açıklama bölümü bu muayeneyi okur', () => {
        const aiProvenance = [{ draftId: 'd1', feature: 'ExamNoteStructure', edited: true, acceptedByName: 'Dr. Ayşe Kaya', acceptedAtUtc: '2026-11-19T11:36:00Z' }];

        vi.spyOn(TestBed.inject(ExaminationsService), 'getExaminationById').mockReturnValue(of({ ...detailVm, aiProvenance }));
        const fixture = TestBed.createComponent(ExaminationDetailPageComponent);

        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;

        expect(el.querySelector('[data-testid="ai-provenance-note"]')?.textContent).toContain('Serbest nottan AI taslağıyla dolduruldu; Dr. Ayşe Kaya 19.11.2026 14:36 tarihinde kabul etti.');
        expect(el.querySelector('[data-testid="ai-provenance-chip"]')?.textContent).toContain('AI taslağından · düzenlendi');
        TestBed.inject(HttpTestingController).expectOne('http://api.test/api/v1/examinations/e1/owner-explanations');
    });
});

describe('ExaminationDetailPageComponent — kesinleştirme ve ek not', () => {
    const finalizedVm: ExaminationDetailVm = {
        ...detailVm,
        status: 'Finalized',
        finalizedAtUtc: '2026-10-11T09:30:00Z',
        finalizedByName: 'Dr. Ayşe',
        rowVersion: 'V2'
    };

    const setup = async (vm: ExaminationDetailVm, claims: string[], relatedSummary: object = { examinationId: 'e1' }, readOnly = false, extraProviders: Provider[] = []) => {
        const service = {
            getExaminationById: vi.fn().mockName('ExaminationsService.getExaminationById'),
            getExaminationRelatedSummary: vi.fn().mockName('ExaminationsService.getExaminationRelatedSummary'),
            getAddenda: vi.fn().mockName('ExaminationsService.getAddenda'),
            finalizeExamination: vi.fn().mockName('ExaminationsService.finalizeExamination')
        };

        service.getExaminationById.mockReturnValue(of(vm));
        service.getExaminationRelatedSummary.mockReturnValue(of(relatedSummary) as never);
        service.getAddenda.mockReturnValue(of([{ id: 'a1', reason: 'Hatalı kilo', text: 'Doğru kilo 12,4', createdAtUtc: '2026-10-11T10:05:00Z', createdByName: 'Dr. Ayşe' }]));
        await TestBed.configureTestingModule({
            imports: [ExaminationDetailPageComponent],
            providers: [
                provideRouter([]),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: API_BASE_URL, useValue: 'http://api.test' },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { queryParamMap: convertToParamMap({}) }, paramMap: of(convertToParamMap({ id: 'e1' })) }
                },
                { provide: ExaminationsService, useValue: service },
                {
                    provide: DetailRelatedSummariesService,
                    useValue: {
                        loadSiblingExaminationsForPet: () => of([]),
                        loadRecentAppointmentsForPetChronological: () => of([])
                    }
                },
                { provide: AdministrationsService, useValue: { getAdministrations: () => of({ items: [], page: 1, pageSize: 50, totalItems: 0, totalPages: 0 }) } },
                { provide: ProductService, useValue: { getProducts: () => of({ items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 }) } },
                { provide: StockBatchService, useValue: { getByProduct: () => EMPTY } },
                { provide: VaccinationsService, useValue: { getVaccinations: () => EMPTY } },
                { provide: TreatmentsService, useValue: { getTreatments: () => EMPTY } },
                { provide: AuthService, useValue: { hasOperationClaim: (c: string) => claims.includes(c) } },
                { provide: RecentlyViewedService, useValue: recentlyViewed },
                { provide: TenantReadOnlyContextService, useValue: { mutationBlocked: () => readOnly } },
                ...extraProviders
            ]
        }).compileComponents();
        const fixture = TestBed.createComponent(ExaminationDetailPageComponent);

        fixture.detectChanges();

        return { fixture, service, el: fixture.nativeElement as HTMLElement };
    };

    const has = (el: HTMLElement, testId: string) => el.querySelector(`[data-testid="${testId}"]`) !== null;
    const label = (el: HTMLElement) => el.textContent ?? '';

    it('Veteriner (Finalize+Update) taslakta Kesinleştir ve Düzenle görür; ek not bölümü yok', async () => {
        const { el } = await setup(detailVm, ['Examinations.Update', 'Examinations.Finalize', 'Examinations.Addendum']);

        expect(has(el, 'finalize-open')).toBe(true);
        expect(label(el)).toContain('Düzenle');
        expect(has(el, 'addenda-section')).toBe(false);
        expect(label(el)).toContain('Taslak');
    });

    it('Kesinleştir yalnız kontrol listesi kartında, listenin altındadır; üst eylem çubuğunda yoktur (ADR-027)', async () => {
        const { el } = await setup(detailVm, ['Examinations.Update', 'Examinations.Finalize']);
        const card = el.querySelector('[data-testid="finalize-checklist"]')!;
        const button = card.querySelector('[data-testid="finalize-open"]')!;

        expect(el.querySelectorAll('[data-testid="finalize-open"]').length).toBe(1);
        expect(el.querySelector('[data-testid="exam-identity-card"] [data-testid="finalize-open"]')).toBeNull();
        expect(el.querySelector('[data-testid="detail-action-bar"] [data-testid="finalize-open"]')).toBeNull();
        expect(button).not.toBeNull();
        expect(card.lastElementChild).toBe(button);
        expect(button.previousElementSibling?.tagName).toBe('UL');
        expect(el.querySelector('[data-testid="exam-identity-card"]')?.textContent).toContain('Düzenle');
    });

    it('kart içindeki Kesinleştir onay diyaloğunu açar', async () => {
        const { fixture, el } = await setup(detailVm, ['Examinations.Update', 'Examinations.Finalize']);

        (el.querySelector('[data-testid="finalize-checklist"] [data-testid="finalize-open"]') as HTMLButtonElement).click();

        expect(fixture.componentInstance.finalizeDialogVisible()).toBe(true);
    });

    it('kurum salt okunurken kartta Kesinleştir görünmez', async () => {
        const { el } = await setup(detailVm, ['Examinations.Update', 'Examinations.Finalize'], { examinationId: 'e1' }, true);

        expect(has(el, 'finalize-checklist')).toBe(true);
        expect(has(el, 'finalize-open')).toBe(false);
    });

    it('kontrol listesi sütunu geniş ekranda üst çubuğun altında sabit, dar ekranda akışta kalır', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read']);
        const aside = el.querySelector('[data-testid="finalize-aside"]')!;

        // Kırılım içerik alanına göre (container sorgusu): geniş alanda sabit, dar alanda akışta.
        expect(aside.classList).toContain('@4xl:sticky');
        expect(aside.classList).toContain('@4xl:top-20');
        expect(aside.classList).not.toContain('sticky');
        expect(aside.querySelector('[data-testid="finalize-checklist"]')).not.toBeNull();
        expect(aside.querySelector('[data-testid="patient-context"]')).not.toBeNull();
    });

    it('Sekreter (izinsiz) taslakta Kesinleştir görmez', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read']);

        expect(has(el, 'finalize-open')).toBe(false);
    });

    it('kesinleşmiş muayenede Düzenle ve Kesinleştir gizli; kesinleştiren ve ek notlar görünür', async () => {
        const { el } = await setup(finalizedVm, ['Examinations.Update', 'Examinations.Finalize', 'Examinations.Addendum']);

        expect(has(el, 'finalize-open')).toBe(false);
        expect(el.querySelector('a[href$="/e1/edit"]')).toBeNull();
        expect(label(el)).toContain('Kesinleşti');
        expect(el.querySelector('[data-testid="finalized-info"]')?.textContent).toContain('Dr. Ayşe');
        expect(el.querySelectorAll('[data-testid="addendum-item"]').length).toBe(1);
        expect(has(el, 'addendum-open')).toBe(true);
    });

    const ADD_CLAIMS = ['Treatments.Create', 'Prescriptions.Create', 'Vaccinations.Create', 'LabResults.Create', 'Hospitalizations.Create'];
    const addButton = (el: HTMLElement, kind: string) => el.querySelector(`button[data-testid="procedure-add-${kind}"]`) as HTMLButtonElement | null;

    it('taslakta işlem ekleme düğmeleri tek İşlemler bölümünde etkin görünür; kilit nedeni yok', async () => {
        const { el } = await setup(detailVm, ADD_CLAIMS);

        expect(has(el, 'procedures-section')).toBe(true);

        for (const kind of ['treatment', 'prescription', 'vaccination', 'lab', 'hospitalization']) {
            expect(addButton(el, kind), kind).not.toBeNull();
            expect(addButton(el, kind)?.disabled, kind).toBe(false);
        }

        expect(has(el, 'procedure-lock-reason')).toBe(false);
        expect(el.querySelector('a[href*="/panel/treatments/new"]')).toBeNull();
    });

    it('işlem yan panelindeki form kirliyse sayfa kaydedilmemiş değişiklik bildirir (O2)', async () => {
        const { fixture } = await setup(detailVm, ADD_CLAIMS);
        const section = fixture.debugElement.query(By.directive(ExaminationProceduresSectionComponent)).componentInstance as ExaminationProceduresSectionComponent;

        expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
        vi.spyOn(section, 'hasUnsavedChanges').mockReturnValue(true);
        expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    });

    it('işlem ekleme düğmeleri yalnız ilgili Create yetkisiyle görünür', async () => {
        const { el } = await setup(detailVm, ['Treatments.Create', 'LabResults.Create']);

        expect(addButton(el, 'treatment')).not.toBeNull();
        expect(addButton(el, 'lab')).not.toBeNull();

        for (const kind of ['prescription', 'vaccination', 'hospitalization']) {
            expect(addButton(el, kind), kind).toBeNull();
        }
    });

    it('yetkisiz kullanıcı İşlemler listesini görür ama ekleme çubuğu çizilmez', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read']);

        expect(has(el, 'procedures-section')).toBe(true);
        expect(has(el, 'procedure-add-bar')).toBe(false);
    });

    it('hasta bandı ve uyarı rozet alanı muayene sayfasında çizilir', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read']);

        expect(el.querySelector('app-examination-patient-header')).not.toBeNull();
    });

    it('hasta satırı kimlik kartının içindedir; kendi kartı yoktur', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read']);
        const header = el.querySelector('[data-testid="exam-identity-card"] app-examination-patient-header')!;

        expect(header).not.toBeNull();
        expect(header.classList).not.toContain('card');
        expect(header.querySelector('.card')).toBeNull();
        expect(el.querySelector('[data-testid="exam-workspace"]')).not.toBeNull();
    });

    it('Hesabı kapat yalnız kesinleşmiş, gelişe bağlı muayenede ve ön büro yetkisiyle görünür; paneli o gelişle açar (CHECKOUT-001)', async () => {
        const linkedFinal = { ...finalizedVm, visitId: 'visit-1' };
        const hekim = await setup(linkedFinal, ['Examinations.Update']);

        expect(has(hekim.el, 'exam-checkout')).toBe(false);
        TestBed.resetTestingModule();

        const taslak = await setup({ ...detailVm, visitId: 'visit-1' }, ['Payments.Create']);

        expect(has(taslak.el, 'exam-checkout')).toBe(false);
        TestBed.resetTestingModule();

        const resepsiyon = await setup(linkedFinal, ['Payments.Create']);

        (resepsiyon.el.querySelector('[data-testid="exam-checkout"]') as HTMLButtonElement).click();
        expect(resepsiyon.fixture.componentInstance.checkoutVisitId()).toBe('visit-1');
    });

    it('Ödeme al yalnız Payments.Create izniyle görünür (Update tek başına yetmez)', async () => {
        const hekim = await setup(detailVm, ['Examinations.Update']);

        expect(hekim.el.querySelector('a[href*="/panel/payments/new"]')).toBeNull();
        TestBed.resetTestingModule();

        const yetkili = await setup(detailVm, ['Examinations.Update', 'Payments.Create']);

        expect(yetkili.el.querySelector('a[href*="/panel/payments/new"]')).not.toBeNull();
    });

    it('Ücret ekle yalnız Charges.Create izniyle görünür ve müşteri + hasta + muayene bağlamını taşır; Payments.Create tek başına yetmez', async () => {
        const odemeci = await setup(detailVm, ['Payments.Create']);

        expect(odemeci.el.querySelector('a[href*="/panel/charges/new"]')).toBeNull();
        expect(odemeci.el.querySelector('a[href*="/panel/payments/new"]')).not.toBeNull();
        TestBed.resetTestingModule();

        const resepsiyon = await setup(detailVm, ['Charges.Create']);
        const link = resepsiyon.el.querySelector<HTMLAnchorElement>('a[href*="/panel/charges/new"]');

        expect(link).not.toBeNull();
        expect(link!.textContent).toContain('Ücret ekle');
        const params = new URL(link!.href, 'http://x').searchParams;

        expect(params.get('clientId')).toBe('client-1');
        expect(params.get('petId')).toBe('pet-1');
        expect(params.get('examinationId')).toBe('e1');
    });

    it('kurum salt okunurken Ücret ekle ve Ödeme kilitli düğme olarak görünür', async () => {
        const { el } = await setup(detailVm, ['Charges.Create', 'Payments.Create'], { examinationId: 'e1' }, true);

        expect(el.querySelector('a[href*="/panel/charges/new"]')).toBeNull();
        expect(el.querySelector('a[href*="/panel/payments/new"]')).toBeNull();
        expect(label(el)).toContain('Ücret ekle (salt okunur)');
        expect(label(el)).toContain('Ödeme (salt okunur)');
    });

    it('"Tümünü gör" yalnız kayıt varken listenin altında çizilir ve hayvan bağlamını (petId) taşır', async () => {
        const payment = { id: 'p1', paidAtUtc: '2026-10-10T10:00:00Z', clinicId: null, clinicName: null, amount: 250, currency: 'TRY', method: 'Cash' };
        const { el } = await setup(detailVm, ['Examinations.Read'], { examinationId: 'e1', payments: [payment] });
        const links = Array.from(el.querySelectorAll('[data-testid="see-all-link"]')).map((a) => a.getAttribute('href'));

        // Bağlı ödeme var → bağlantı var; aynı hastanın randevuları ve son muayeneler boş → bağlantı yok.
        expect(links).toEqual(['/panel/payments?petId=pet-1']);
        expect(el.querySelector('[data-testid="related-payments"] ul + app-detail-see-all-link')).not.toBeNull();
    });

    it('kesinleşmiş muayenede tüm tür düğmeleri açık; kural özeti tek not satırında (ADR-043 AK-6)', async () => {
        const { el } = await setup(finalizedVm, ADD_CLAIMS);

        for (const kind of ['treatment', 'vaccination', 'prescription', 'lab', 'hospitalization']) {
            expect(addButton(el, kind)?.disabled, kind).toBe(false);
        }

        expect(el.querySelector('[data-testid="procedure-lock-reason"]')?.textContent).toContain('aşı ve uygulama yalnız gerekçeyle');
        expect(el.querySelectorAll('[data-testid="procedures-section"] p[role="note"]').length).toBe(1);
    });

    it('kesinleştirme onayı eksik tanı ve işlem uyarılarını listeler ama engellemez', async () => {
        const { fixture } = await setup(detailVm, ['Examinations.Update', 'Examinations.Finalize']);

        const warnings = fixture.componentInstance.finalizeWarnings();

        expect(warnings.some((w) => w.includes('tanı'))).toBe(true);
        expect(warnings.some((w) => w.includes('Plan'))).toBe(true);
        expect(warnings.some((w) => w.includes('Muayeneye bağlı'))).toBe(true);
    });

    it('çalışma alanı: ana sütunda kayıt ve işlemler, yan sütunda kesinleştirme kontrolü ve hasta bağlamı', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read', 'Examinations.Finalize']);

        const workspace = el.querySelector('[data-testid="exam-workspace"]')!;
        const order = Array.from(workspace.querySelectorAll('[data-testid="patient-context"], [data-testid="exam-record"], [data-testid="finalize-checklist"]')).map((x) => x.getAttribute('data-testid'));

        expect(order).toEqual(['exam-record', 'finalize-checklist', 'patient-context']);
        expect(workspace.querySelector('[data-testid="procedures-section"]')).not.toBeNull();
        expect(workspace.querySelector('[data-testid="finalize-aside"] [data-testid="patient-context"]')).not.toBeNull();
    });

    it('kimlik kartı tarih ve durumu tekrar etmez; gösterge şeridi kesinleştirme, klinik ve randevu bağlantısı taşır', async () => {
        const { el } = await setup({ ...detailVm, appointmentId: 'a1' }, ['Examinations.Read']);
        const card = el.querySelector('[data-testid="exam-identity-card"]')!;
        const labels = Array.from(card.querySelectorAll('dt')).map((d) => d.textContent?.trim());

        expect(labels).toEqual(['Kesinleştirme', 'Klinik', 'Randevu']);
        expect(card.textContent).toContain('Kesinleştirilmedi');
        expect(card.querySelector('[data-testid="appointment-link"]')?.getAttribute('href')).toBe('/panel/appointments/a1');
    });

    it('ilgili kayıtlar tek kartta iki sütun; boşken yalnız birer satır', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read']);
        const related = el.querySelector('[data-testid="exam-related"]')!;

        expect(related.classList).toContain('card');
        expect(related.querySelector('[data-testid="related-payments"] .field-empty')).not.toBeNull();
        expect(related.querySelector('[data-testid="related-appointments"] .field-empty')?.textContent).toContain('Kayıt bulunamadı');
        expect(related.querySelectorAll('.card').length).toBe(0);
    });

    it('boş metin bölümleri tek satırda toplanır; vital yoksa satır "Ölçülmemiş" der', async () => {
        const { el } = await setup(detailVm, ['Examinations.Read']);

        const record = el.querySelector('[data-testid="exam-record"]')!;

        expect(record.querySelector('[data-testid="record-empty-sections"]')?.textContent).toContain('Anamnez, Klinik bulgular, Değerlendirme / tanı, Plan / tedavi planı, Ek notlar');
        expect(Array.from(record.querySelectorAll('h6')).map((h) => h.textContent?.trim())).toEqual(['Şikâyet / geliş nedeni', 'Vital']);
        expect(record.querySelector('[data-testid="vital-row"]')?.textContent).toContain('Ölçülmemiş');
        expect(record.querySelector('app-empty-state')).toBeNull();
    });

    it('vital satırı yalnız ölçülen değerleri birimiyle tek satırda gösterir', async () => {
        const { el } = await setup({ ...detailVm, weightKg: 4.25, temperatureC: 38.6, findings: 'Mukozalar soluk' }, ['Examinations.Read']);

        const vitals = Array.from(el.querySelectorAll('[data-testid="vital"]')).map((v) => Array.from(v.children).map((c) => c.textContent?.trim()));

        expect(vitals).toEqual([
            ['Kilo', '4,25 kg'],
            ['Sıcaklık', '38,6 °C']
        ]);
        expect(el.querySelector('[data-testid="record-empty-sections"]')?.textContent).not.toContain('Klinik bulgular');
    });

    it('kontrol listesi eksik maddeleri uyarı olarak gösterir; ücret bekleyen madde Ücretlendir bağlantısı taşır', async () => {
        const { el } = await setup({ ...detailVm, assessment: 'Gastrit' }, ['Examinations.Read'], { examinationId: 'e1', pendingChargeCount: 2 });

        const item = (key: string) => el.querySelector(`[data-testid="check-${key}"]`);

        expect(item('assessment')?.getAttribute('data-ok')).toBe('true');
        expect(item('plan')?.getAttribute('data-ok')).toBe('false');
        expect(item('pendingCharges')?.getAttribute('data-ok')).toBe('false');
        expect(el.querySelector('[data-testid="pending-charges-link"]')?.getAttribute('href')).toContain('examinationId=e1');
    });

    it('kesinleşmiş muayenede kontrol listesi kartı çizilmez; kesinleştiren kimlik kartında, kilit nedeni İşlemler bölümünde', async () => {
        const { el } = await setup({ ...detailVm, status: 'Finalized', finalizedAtUtc: '2026-10-11T09:30:00Z', finalizedByName: 'Dr. Ayşe' }, ['Examinations.Read', 'Treatments.Create']);

        expect(el.querySelector('[data-testid="finalize-checklist"]')).toBeNull();
        expect(el.querySelector('[data-testid="check-plan"]')).toBeNull();
        expect(el.querySelector('[data-testid="exam-identity-card"] [data-testid="finalized-info"]')?.textContent).toContain('Dr. Ayşe');
        expect(el.querySelectorAll('[data-testid="procedure-lock-reason"]').length).toBe(1);
        expect(label(el).split('aşı ve uygulama yalnız gerekçeyle').length - 1).toBe(1);
    });

    it('kesinleşmiş muayenede ücret bekliyorsa yan sütunda yalnız o madde kalır', async () => {
        const { el } = await setup({ ...detailVm, status: 'Finalized', finalizedAtUtc: '2026-10-11T09:30:00Z' }, ['Examinations.Read'], { examinationId: 'e1', pendingChargeCount: 2 });
        const panel = el.querySelector('[data-testid="finalize-checklist"]')!;

        expect(panel.textContent).toContain('Bekleyen iş');
        expect(panel.textContent).not.toContain('aşı ve uygulama yalnız gerekçeyle');
        expect(Array.from(panel.querySelectorAll('li')).map((li) => li.getAttribute('data-testid'))).toEqual(['check-pendingCharges']);
    });

    it('Addendum izni olmayan kullanıcı ek notları okur ama "Ek not ekle" görmez', async () => {
        const { el } = await setup(finalizedVm, ['Examinations.Read']);

        expect(el.querySelectorAll('[data-testid="addendum-item"]').length).toBe(1);
        expect(has(el, 'addendum-open')).toBe(false);
    });

    const TEMPLATE_CLAIMS = ['ExaminationTemplates.Read', 'ExaminationTemplates.Apply', 'Examinations.Update', 'Administrations.Create'];

    it('Şablon uygula taslakta dört izin birlikteyken görünür; biri eksikse veya muayene kesinleşmişse görünmez', async () => {
        expect(has((await setup(detailVm, TEMPLATE_CLAIMS)).el, 'template-apply-open')).toBe(true);
        TestBed.resetTestingModule();
        expect(
            has(
                (
                    await setup(
                        detailVm,
                        TEMPLATE_CLAIMS.filter((c) => c !== 'Administrations.Create')
                    )
                ).el,
                'template-apply-open'
            )
        ).toBe(false);
        TestBed.resetTestingModule();
        expect(has((await setup(finalizedVm, TEMPLATE_CLAIMS)).el, 'template-apply-open')).toBe(false);
    });

    it('şablon uygulandıktan sonra muayene ve ilgili kayıt özeti yeniden okunur', async () => {
        const { fixture, service } = await setup(detailVm, TEMPLATE_CLAIMS);

        service.getExaminationById.mockReturnValue(of({ ...detailVm, visitReason: 'İştahsızlık, Kulak kaşıntısı', rowVersion: 'V2' }));
        const relatedBefore = vi.mocked(service.getExaminationRelatedSummary).mock.calls.length;

        fixture.componentInstance.onTemplateApplied({
            template: { id: 't1', name: 'Otitis paketi', visitReason: 'Kulak kaşıntısı', findings: null, plan: null, isActive: true, isSystem: false, lines: [], rowVersion: 'T1' },
            result: { examinationId: 'e1', rowVersion: 'V2', updatedFields: ['visitReason'], text: { visitReason: 'Filled', findingsLinesAdded: 0, planLinesAdded: 0 }, pendingChargeCount: 0, administrations: [], services: [] }
        });

        expect(fixture.componentInstance.exam()?.rowVersion).toBe('V2');
        expect(fixture.componentInstance.exam()?.visitReason).toContain('Kulak kaşıntısı');
        expect(vi.mocked(service.getExaminationRelatedSummary).mock.calls.length).toBe(relatedBefore + 1);
    });

    describe('bağlı geliş açıkken Bugün\'e dön / Gelişi tamamla', () => {
        const linked = { ...detailVm, visitId: 'visit-1' };
        const visitsMock = (careStatus: string) => ({
            getVisitById: vi.fn().mockReturnValue(of({ id: 'visit-1', careStatus, isVoided: false, preparedExaminationTemplateId: null })),
            completeVisit: vi.fn().mockReturnValue(of({}))
        });

        it('muayenedeki gelişte iki düğme; Tamamla gelişi kapatıp Bugün\'e döner', async () => {
            const visits = visitsMock('InProgress');
            const { fixture, el } = await setup(linked, ['Visits.Read', 'Visits.Update', 'Charges.Create'], undefined, false, [{ provide: VisitsService, useValue: visits }]);
            const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

            fixture.detectChanges();
            expect(el.querySelector('[data-testid="exam-back-to-today"]')).not.toBeNull();
            (el.querySelector('[data-testid="exam-complete-visit"]') as HTMLButtonElement).click();
            expect(visits.completeVisit).toHaveBeenCalledWith('visit-1');
            expect(navigate).toHaveBeenCalledWith(['/panel/today']);
        });

        it('tamamlanmış gelişte ya da geliş okuma izni yoksa düğmeler yok', async () => {
            const done = visitsMock('Completed');
            const a = await setup(linked, ['Visits.Read', 'Visits.Update', 'Charges.Create'], undefined, false, [{ provide: VisitsService, useValue: done }]);

            a.fixture.detectChanges();
            expect(a.el.querySelector('[data-testid="exam-back-to-today"]')).toBeNull();
            TestBed.resetTestingModule();

            const open = visitsMock('InProgress');
            const b = await setup(linked, ['Visits.Update', 'Charges.Create'], undefined, false, [{ provide: VisitsService, useValue: open }]);

            b.fixture.detectChanges();
            expect(open.getVisitById).not.toHaveBeenCalled();
            expect(b.el.querySelector('[data-testid="exam-complete-visit"]')).toBeNull();
        });
    });

    describe('gelişte hazırlanan şablon önerisi (CHECKIN-003)', () => {
        const prepared = { id: 't1', name: 'Karma aşı', visitReason: null, findings: null, plan: null, isActive: true, isSystem: false, lines: [], rowVersion: 'T1' };
        const claims = [...TEMPLATE_CLAIMS, 'Visits.Read'];
        const visitWith = (preparedExaminationTemplateId: string | null) => ({ id: 'visit-1', preparedExaminationTemplateId, arrivalReason: null });

        const mocks = (templateId: string | null, template: object = prepared) => {
            const visits = { getVisitById: vi.fn().mockReturnValue(of(visitWith(templateId))) };
            const templates = {
                getById: vi.fn().mockReturnValue(of(template)),
                list: vi.fn().mockReturnValue(of({ items: [], page: 1, pageSize: 20, totalItems: 0, totalPages: 0 }))
            };

            return { visits, templates, providers: [{ provide: VisitsService, useValue: visits }, { provide: ExaminationTemplatesService, useValue: templates }] };
        };

        const linked = { ...detailVm, visitId: 'visit-1' };

        it('taslak + geliş + aktif hazırlanan şablon: şerit görünür; Uygula diyaloğu bu şablonun ön izlemesinde açar', async () => {
            const m = mocks('t1');
            const { fixture, el } = await setup(linked, claims, undefined, false, m.providers);

            fixture.detectChanges();
            expect(m.visits.getVisitById).toHaveBeenCalledWith('visit-1');
            expect(el.querySelector('[data-testid="prepared-template-strip"]')?.textContent).toContain('Gelişte hazırlanan: Karma aşı');

            (el.querySelector('[data-testid="prepared-template-apply"]') as HTMLButtonElement).click();
            fixture.detectChanges();

            expect(fixture.componentInstance.templateDialogVisible()).toBe(true);
            expect(fixture.componentInstance.templateDialogPreselect()).toBe('t1');
            expect(m.templates.getById).toHaveBeenLastCalledWith('t1');
            expect(document.body.querySelector('[data-testid="template-preview"]')?.textContent).toContain('Karma aşı');
        });

        it('genel "Şablon uygula" düğmesi ön seçimsiz (listeyle) açar', async () => {
            const m = mocks('t1');
            const { fixture } = await setup(linked, claims, undefined, false, m.providers);

            fixture.componentInstance.openTemplateDialog(null);
            expect(fixture.componentInstance.templateDialogPreselect()).toBeNull();
        });

        it('hazırlanan şablon uygulanınca şerit bu oturumda gizlenir (yeniden yüklemede de)', async () => {
            const m = mocks('t1');
            const { fixture, service, el } = await setup(linked, claims, undefined, false, m.providers);

            service.getExaminationById.mockReturnValue(of(linked));
            fixture.componentInstance.onTemplateApplied({ template: prepared, result: { examinationId: 'e1', rowVersion: 'V2', updatedFields: [], text: { visitReason: 'NotInTemplate', findingsLinesAdded: 0, planLinesAdded: 0 }, pendingChargeCount: 0, administrations: [], services: [] } });
            fixture.detectChanges();
            expect(el.querySelector('[data-testid="prepared-template-strip"]')).toBeNull();

            fixture.componentInstance.reload();
            fixture.detectChanges();
            expect(el.querySelector('[data-testid="prepared-template-strip"]')).toBeNull();
        });

        it('pasif şablon, hazırlıksız geliş, gelişsiz muayene, Visits.Read yokluğu ve kesinleşmiş muayenede şerit yok', async () => {
            const cases: Array<{ vm: ExaminationDetailVm; c: string[]; m: ReturnType<typeof mocks> }> = [
                { vm: linked, c: claims, m: mocks('t1', { ...prepared, isActive: false }) },
                { vm: linked, c: claims, m: mocks(null) },
                { vm: detailVm, c: claims, m: mocks('t1') },
                { vm: linked, c: TEMPLATE_CLAIMS, m: mocks('t1') },
                { vm: { ...finalizedVm, visitId: 'visit-1' }, c: claims, m: mocks('t1') }
            ];

            for (const { vm, c, m } of cases) {
                TestBed.resetTestingModule();
                const { fixture, el } = await setup(vm, c, undefined, false, m.providers);

                fixture.detectChanges();
                expect(el.querySelector('[data-testid="prepared-template-strip"]')).toBeNull();
            }
        });
    });

    it('kesinleştirme sonrası durum Kesinleşti olur, sürüm yenilenir ve düğme kalkar', async () => {
        const { fixture, service, el } = await setup(detailVm, ['Examinations.Update', 'Examinations.Finalize']);

        service.getExaminationById.mockReturnValue(of(finalizedVm));

        fixture.componentInstance.onFinalized({ id: 'e1', rowVersion: 'V2', status: 'Finalized', finalizedAtUtc: '2026-10-11T09:30:00Z' });
        fixture.detectChanges();

        expect(fixture.componentInstance.exam()?.status).toBe('Finalized');
        expect(fixture.componentInstance.exam()?.rowVersion).toBe('V2');
        expect(has(el, 'finalize-open')).toBe(false);
    });
});
