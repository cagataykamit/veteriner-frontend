import type { MockedObject } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ImportCommitStepComponent } from '@/app/features/imports/components/import-commit-step.component';
import type { ImportBatchDto, ImportCommitProgressDto, ImportPreviewDto, ImportTableSummaryDto } from '@/app/features/imports/models/import-api.model';
import { ImportsService } from '@/app/features/imports/services/imports.service';

const zero: ImportTableSummaryDto = { total: 0, valid: 0, warning: 0, error: 0, willCreate: 0, willMatch: 0, willSkip: 0, created: 0, matched: 0, skipped: 0, failed: 0 };
const customers: ImportTableSummaryDto = { ...zero, total: 5, valid: 5, willCreate: 5 };

const batch = (status: ImportBatchDto['status']): ImportBatchDto => ({
    id: 'b1',
    status,
    name: null,
    clinicId: null,
    validationId: 'v1',
    createdAtUtc: '2026-10-14T08:00:00Z',
    updatedAtUtc: null,
    validatedAtUtc: null,
    committedAtUtc: null,
    rolledBackAtUtc: null,
    remindersReleasedAtUtc: null,
    payloadPurgedAtUtc: null,
    summary: { customers, pets: zero, vaccinations: zero, clinicalRecords: zero, accountEntries: zero, appointments: zero, products: zero }
});

const preview = { validationId: 'v1', canCommit: true, blockers: [] } as unknown as ImportPreviewDto;
const committedPreview = {
    validationId: 'v1',
    canCommit: false,
    blockers: [],
    summary: { customers, pets: zero, vaccinations: { ...zero, total: 4 }, clinicalRecords: zero, accountEntries: zero, appointments: zero, products: zero },
    reminderImpact: { emailsWithinReminderWindow: 5, reminderWindowDays: 30, tenantRemindersEnabled: true },
    issueCounts: [{ code: 'Imports.MatchedAtCommit', severity: 'Info', rowCount: 2 }]
} as unknown as ImportPreviewDto;
const committed = (): ImportBatchDto => ({ ...batch('Committed'), committedAtUtc: '2026-10-14T09:00:00Z' });

describe('ImportCommitStepComponent', () => {
    let fixture: ComponentFixture<ImportCommitStepComponent>;
    let imports: MockedObject<ImportsService>;

    function create(
        b: ImportBatchDto,
        opts: {
            preview?: ImportPreviewDto;
            claim?: boolean;
            progress?: ImportCommitProgressDto;
        } = {}
    ): HTMLElement {
        fixture = TestBed.createComponent(ImportCommitStepComponent);
        fixture.componentRef.setInput('batch', b);
        fixture.componentRef.setInput('preview', opts.preview ?? preview);
        fixture.componentRef.setInput('canCommitClaim', opts.claim ?? true);
        fixture.componentRef.setInput('progress', opts.progress ?? null);
        fixture.detectChanges();

        return fixture.nativeElement as HTMLElement;
    }

    beforeEach(() => {
        imports = {
            commit: vi.fn().mockName('ImportsService.commit'),
            releaseReminders: vi.fn().mockName('ImportsService.releaseReminders'),
            downloadErrorReport: vi.fn().mockName('ImportsService.downloadErrorReport'),
            downloadOverdueVaccinations: vi.fn().mockName('ImportsService.downloadOverdueVaccinations')
        } as unknown as MockedObject<ImportsService>;
        TestBed.configureTestingModule({ imports: [ImportCommitStepComponent], providers: [provideRouter([]), { provide: ImportsService, useValue: imports }] });
    });

    it('uç yayında değilken (404 gövdesiz) nazik mesaj gösterir ve başarı bildirmez', () => {
        imports.commit.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
        const emitted: ImportBatchDto[] = [];

        create(batch('Validated'));
        fixture.componentInstance.batchChange.subscribe((b) => emitted.push(b));
        const cmp = fixture.componentInstance as unknown as {
            confirmed: boolean;
            commit(): void;
        };

        cmp.confirmed = true;
        cmp.commit();
        fixture.detectChanges();
        expect(imports.commit).toHaveBeenCalledWith('b1', { validationId: 'v1', onErrors: 'SkipErrorRows' });
        expect(emitted).toEqual([]);
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Uygulama henüz etkin değil');
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Aktarma tamamlandı');
    });

    it('gerçek hata kodunu "henüz etkin değil" saymaz', () => {
        imports.commit.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'Imports.ValidationStale' } })));
        create(batch('Validated'));
        const cmp = fixture.componentInstance as unknown as {
            confirmed: boolean;
            commit(): void;
        };

        cmp.confirmed = true;
        cmp.commit();
        fixture.detectChanges();
        const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

        expect(text).not.toContain('Uygulama henüz etkin değil');
        expect(text).toContain('Yeniden doğrulayın');
    });

    it('K-26: onaydan önce yeni müşterilere açılacak devir toplamını söyler; devir yoksa satır yok', () => {
        const withBalances = { ...preview, openingBalances: { debtCount: 2, debtTotal: 550.5, creditCount: 1, creditTotal: 120.75 } } as ImportPreviewDto;

        const text = create(batch('Validated'), { preview: withBalances }).querySelector('[data-testid="import-opening-balances"]')?.textContent ?? '';

        expect(text).toContain('2 müşteriye toplam');
        expect(text).toContain('1 müşteriye toplam');
        expect(create(batch('Validated')).querySelector('[data-testid="import-opening-balances"]')).toBeNull();
    });

    it('onay işaretlenmeden aktarmayı başlatmaz', () => {
        create(batch('Validated'));
        (
            fixture.componentInstance as unknown as {
                commit(): void;
            }
        ).commit();
        expect(imports.commit).not.toHaveBeenCalled();
    });

    it('aktarma sürerken ilerleme gösterir', () => {
        const el = create({ ...batch('Committing'), progress: { phase: 'Committing', processed: 50, total: 200 } });

        expect(el.textContent).toContain('50 / 200');
    });

    it('yoklama yanıtındaki ilerlemeyi ve sırada bekleme notunu gösterir', () => {
        const el = create(batch('Committing'), { progress: { id: 'b1', status: 'Committing', phase: 'Committing', processed: 30, total: 120, updatedAtUtc: null, committedAtUtc: null, leaseActive: false } });

        expect(el.textContent).toContain('30 / 120');
        expect(el.textContent).toContain('Sayfayı kapatabilirsiniz');
    });

    it('409 CommitBlocked engelleri Türkçe listeler ve önizlemenin yenilenmesini ister', () => {
        imports.commit.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'Imports.CommitBlocked', blockers: ['Imports.OwnerLinkUnavailable'] } })));
        create(batch('Validated'));
        let stale = 0;

        fixture.componentInstance.previewStale.subscribe(() => stale++);
        const cmp = fixture.componentInstance as unknown as {
            confirmed: boolean;
            commit(): void;
        };

        cmp.confirmed = true;
        cmp.commit();
        fixture.detectChanges();
        const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

        expect(text).toContain('başlatılamıyor');
        expect(text).toContain('Hastalar veya hesap hareketleri müşterilere bağlanamıyor');
        expect(text).not.toContain('Uygulama henüz etkin değil');
        expect(stale).toBe(1);
    });

    it('403 AccessDenied sade yetki mesajı gösterir', () => {
        imports.commit.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { code: 'Imports.AccessDenied' } })));
        create(batch('Validated'));
        const cmp = fixture.componentInstance as unknown as {
            confirmed: boolean;
            commit(): void;
        };

        cmp.confirmed = true;
        cmp.commit();
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('yetkiniz yok');
    });

    it('commit yetkisi yoksa onay adımı salt okunurdur', () => {
        const el = create(batch('Validated'), { claim: false });

        expect(el.textContent).toContain('aktarma yetkisi gerekir');
        expect(el.querySelector('#importConfirm')).toBeNull();
    });

    it('CommitFailed durumunda nazik hata ve sayıları gösterir', () => {
        const el = create(batch('CommitFailed'));

        expect(el.textContent).toContain('beklenmeyen bir sorun');
        expect(el.textContent).toContain('Oluşturuldu');
    });

    it('tamamlanınca uygulama satır sorunlarını sade metinle gösterir', () => {
        const el = create(committed(), { preview: committedPreview });

        expect(el.textContent).toContain('mevcutla eşleşti');
        expect(el.textContent).toContain('2 satır');
    });

    it('aşı oluşturan aktarmada eski programdan gelen gecikmiş aşılar listesi indirilir (ADR-028 eki); aşısızda bölüm yok', () => {
        imports.downloadOverdueVaccinations.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { code: 'Imports.BatchNotFound' } })));
        const withVaccines = { ...committed(), summary: { ...committed().summary, vaccinations: { ...zero, total: 4, created: 3 } } };

        const el = create(withVaccines, { preview: committedPreview });
        const section = el.querySelector('[data-testid="import-overdue-vaccinations"]')!;

        expect(section.textContent).toContain('Eski programdan gelen gecikmiş aşılar');
        (section.querySelector('button') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(imports.downloadOverdueVaccinations).toHaveBeenCalledWith('b1', 'xlsx');
        expect(section.textContent).toContain('İçe aktarma kaydı bulunamadı.');
        expect(create(committed(), { preview: committedPreview }).querySelector('[data-testid="import-overdue-vaccinations"]')).toBeNull();
    });

    it('randevulu partide hatırlatma onayı aşı + randevu toplamıyla gönderilir (sözleşme 12.6)', () => {
        const withAppointments = {
            ...committedPreview,
            summary: { ...committedPreview.summary, appointments: { ...zero, total: 3 } },
            reminderImpact: { ...committedPreview.reminderImpact, appointmentEmailsWithinReminderWindow: 2, appointmentReminderWindowHours: 24, totalEmailsWithinReminderWindow: 7 }
        } as ImportPreviewDto;

        imports.releaseReminders.mockReturnValue(of({ batch: committed(), reminderImpact: withAppointments.reminderImpact, alreadyReleased: false, note: null }));
        const el = create(committed(), { preview: withAppointments });

        expect(el.textContent).toContain('Aşı ve randevu hatırlatmaları');
        expect(el.textContent).toContain('2 randevu');
        (fixture.componentInstance as unknown as { release(p: ImportPreviewDto): void }).release(withAppointments);
        expect(imports.releaseReminders).toHaveBeenCalledWith('b1', 7);
    });

    it('hatırlatma açma: sayı onayıyla gönderir, kiracı notunu gösterir, parti güncellemesini bildirir', () => {
        const released = { ...committed(), remindersReleasedAtUtc: '2026-10-14T09:05:00Z' };

        imports.releaseReminders.mockReturnValue(of({ batch: released, reminderImpact: committedPreview.reminderImpact, alreadyReleased: false, note: 'Ayar kapalı.' }));
        create(committed(), { preview: committedPreview });
        const emitted: ImportBatchDto[] = [];

        fixture.componentInstance.batchChange.subscribe((b) => emitted.push(b));
        const cmp = fixture.componentInstance as unknown as {
            release(p: ImportPreviewDto): void;
        };

        cmp.release(committedPreview);
        expect(imports.releaseReminders).toHaveBeenCalledWith('b1', 5);
        expect(emitted).toEqual([released]);
        fixture.componentRef.setInput('batch', released);
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ayar kapalı.');
    });

    it('sayı tutmazsa 409 sonrası güncel sayıyı gösterip yeniden onay ister', () => {
        imports.releaseReminders
            .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'Imports.ReminderImpactChanged', emailsWithinReminderWindow: 9 } })))
            .mockReturnValueOnce(of({ batch: committed(), reminderImpact: committedPreview.reminderImpact, alreadyReleased: true, note: null }));
        create(committed(), { preview: committedPreview });
        const cmp = fixture.componentInstance as unknown as {
            release(p: ImportPreviewDto): void;
            confirmingRelease: {
                set(v: boolean): void;
            };
        };

        cmp.confirmingRelease.set(true);
        cmp.release(committedPreview);
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('9 e-postalık hatırlatma açılsın mı');
        cmp.release(committedPreview);
        expect(vi.mocked(imports.releaseReminders).mock.lastCall).toEqual(['b1', 9]);
    });

    describe('geri alma süresi bilgisi (sözleşme 9.1)', () => {
        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date('2026-11-17T12:57:00Z'));
        });

        afterEach(() => vi.useRealTimers());

        it('aktarmayı başlatmadan önce süreyi sunucunun verdiği günle söyler', () => {
            const el = create({ ...batch('Validated'), rollbackWindowDays: 15 });

            expect(el.querySelector('[data-testid="import-commit-rollback-window"]')?.textContent).toContain('Aktarmadan sonra 15 gün içinde geri alabilirsiniz');
        });

        it('aktarma bitince kalan günü ve son anı söyler', () => {
            const el = create({ ...committed(), canRollback: true, rollbackDeadlineUtc: '2026-12-02T12:57:00Z', rollbackWindowDays: 15 }, { preview: committedPreview });

            expect(el.querySelector('[data-testid="import-committed-rollback-window"]')?.textContent).toContain(
                "Bir sorun görürseniz bu aktarmayı 15 gün daha geri alabilirsiniz (2 Aralık 2026, 15:57'ye kadar)."
            );
        });

        it('sonuç ekranında Geri al düğmesi ve oluşan kayıtların listeleri vardır (süreç denetimi 63)', () => {
            const withCreated = { ...committed(), canRollback: true, rollbackDeadlineUtc: '2026-12-02T12:57:00Z', summary: { ...committed().summary, customers: { ...customers, created: 5 } } };
            const el = create(withCreated, { preview: committedPreview });
            const actions = el.querySelector('[data-testid="import-committed-actions"]');

            expect(actions?.textContent).toContain('Müşteriler listesi');
            expect(actions?.textContent).not.toContain('Hastalar listesi');
            expect(el.querySelector('[data-testid="import-committed-rollback"]')?.getAttribute('href')).toBe('/panel/settings/imports/b1/rollback');
        });

        it('geri alma yetkisi ya da süresi yoksa Geri al düğmesi çıkmaz', () => {
            const el = create({ ...committed(), canRollback: true, rollbackDeadlineUtc: '2026-12-02T12:57:00Z' }, { preview: committedPreview, claim: false });

            expect(el.querySelector('[data-testid="import-committed-rollback"]')).toBeNull();
            fixture.destroy();
            expect(create({ ...committed(), canRollback: false, rollbackDeadlineUtc: '2026-10-29T09:00:00Z' }, { preview: committedPreview }).querySelector('[data-testid="import-committed-rollback"]')).toBeNull();
        });
    });

    describe('bakiye farkı (sözleşme 14.3)', () => {
        const withDifferences = {
            ...preview,
            balanceDifferences: {
                count: 2,
                totalIncrease: 249.5,
                totalDecrease: 300,
                truncated: false,
                items: [
                    { rowNumber: 9, clientId: 'c2', clientName: 'Mehmet Kaya', currentBalance: 400, fileBalance: 100, difference: -300 },
                    { rowNumber: 5, clientId: 'c1', clientName: 'Ayşe Yılmaz', currentBalance: 1250.5, fileBalance: 1500, difference: 249.5 }
                ]
            }
        } as unknown as ImportPreviewDto;

        it('farkları listeler; varsayılan seçim atlamaktır ve commit gövdesine yazılır', () => {
            imports.commit.mockReturnValue(of(batch('Committing')));
            const el = create(batch('Validated'), { preview: withDifferences });
            const section = el.querySelector('[data-testid="import-balance-differences"]');

            expect(section?.textContent).toContain('Bakiye farkı: 2 müşteri');
            expect(section?.textContent).toContain('Mehmet Kaya');
            expect(section?.textContent).toContain('Ayşe Yılmaz');

            const cmp = fixture.componentInstance as unknown as { confirmed: boolean; balanceMode: string; commit(): void };

            cmp.confirmed = true;
            cmp.commit();
            expect(imports.commit).toHaveBeenLastCalledWith('b1', { validationId: 'v1', onErrors: 'SkipErrorRows', balanceDifferences: 'Skip' });

            cmp.balanceMode = 'Apply';
            cmp.commit();
            expect(imports.commit).toHaveBeenLastCalledWith('b1', { validationId: 'v1', onErrors: 'SkipErrorRows', balanceDifferences: 'Apply' });
        });

        it('fark yoksa bölüm görünmez ve gövdeye alan eklenmez', () => {
            imports.commit.mockReturnValue(of(batch('Committing')));
            const el = create(batch('Validated'));

            expect(el.querySelector('[data-testid="import-balance-differences"]')).toBeNull();
            const cmp = fixture.componentInstance as unknown as { confirmed: boolean; commit(): void };

            cmp.confirmed = true;
            cmp.commit();
            expect(imports.commit).toHaveBeenLastCalledWith('b1', { validationId: 'v1', onErrors: 'SkipErrorRows' });
        });
    });
});
