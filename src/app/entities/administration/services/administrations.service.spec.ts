import { StockShortageConfirmationError } from '@/app/entities/administration/utils/administration-error.utils';
import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { AuthService } from '@/app/core/auth/auth.service';
import type { AdministrationDto } from '@/app/entities/administration/models/administration-api.model';
import { AdministrationsService } from '@/app/entities/administration/services/administrations.service';
import { messageFromHttpError } from '@/app/shared/utils/api-error.utils';

const dto: AdministrationDto = {
    id: 'a1',
    clinicId: 'c1',
    petId: 'p1',
    examinationId: 'e1',
    productId: 'pr1',
    productName: 'Serum',
    unit: 'şişe',
    quantity: 0.5,
    administeredAtUtc: '2026-10-13T08:00:00Z',
    status: 'Active',
    createdByUserId: 'u1',
    createdAtUtc: '2026-10-13T08:00:00Z'
};

const request = { petId: 'p1', examinationId: 'e1', productId: 'pr1', quantity: 0.5, requestId: 'rid-1' };

describe('AdministrationsService', () => {
    let service: AdministrationsService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }, { provide: AuthService, useValue: { getClinicId: () => 'c1' } }]
        });
        service = TestBed.inject(AdministrationsService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('liste: aktif klinik gider, iptaller varsayılan istenmez', () =>
        new Promise<void>((done) => {
            service.getAdministrations({ examinationId: 'e1' }).subscribe((r) => {
                expect(r.items[0].isVoided).toBe(false);
                expect(r.items[0].examinationId).toBe('e1');
                done();
            });
            const req = http.expectOne((r) => r.url === 'http://api.test/api/v1/administrations');

            expect(req.request.params.get('clinicId')).toBe('c1');
            expect(req.request.params.get('examinationId')).toBe('e1');
            expect(req.request.params.has('includeVoided')).toBe(false);
            req.flush({ items: [dto], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 });
        }));

    it('liste: includeVoided true gönderilir ve iptal durumu eşlenir', () =>
        new Promise<void>((done) => {
            service.getAdministrations({ includeVoided: true }).subscribe((r) => {
                expect(r.items[0].isVoided).toBe(true);
                done();
            });
            const req = http.expectOne((r) => r.url === 'http://api.test/api/v1/administrations');

            expect(req.request.params.get('includeVoided')).toBe('true');
            req.flush({ items: [{ ...dto, status: 'Voided', voidReason: 'Yanlış ürün' }], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 });
        }));

    it('ekleme 201: gövdede clinicId ve requestId var; stok bilgisi döner', () =>
        new Promise<void>((done) => {
            service.createAdministration(request).subscribe((r) => {
                expect(r.created).toBe(true);
                expect(r.stock.isBelowMinimum).toBe(true);
                expect(r.administration.unit).toBe('şişe');
                done();
            });
            const req = http.expectOne('http://api.test/api/v1/administrations');

            expect(req.request.method).toBe('POST');
            expect(req.request.body).toEqual({
                clinicId: 'c1',
                petId: 'p1',
                examinationId: 'e1',
                treatmentId: null,
                productId: 'pr1',
                quantity: 0.5,
                administeredAtUtc: null,
                notes: null,
                lateEntryReason: null,
                requestId: 'rid-1'
            });
            req.flush({ created: true, administration: dto, stock: { quantityOnHand: 1, minimumStockLevel: 5, isBelowMinimum: true } }, { status: 201, statusText: 'Created' });
        }));

    it('eksik stok: 409 onay isteği StockShortageConfirmationError olur; onaylı istek acceptStockShortage gönderir (ADR-056 K6)', () =>
        new Promise<void>((done) => {
            service.createAdministration(request).subscribe({
                error: (e: unknown) => {
                    expect(e).toBeInstanceOf(StockShortageConfirmationError);
                    expect((e as Error).message).toBe('Yetersiz bakiye: kullanılabilir 4. Ürünü uyguladıysanız yine de kaydedebilirsiniz.');

                    service.createAdministration({ ...request, acceptStockShortage: true }).subscribe((r) => {
                        expect(r.stock.countRequired).toBe(true);
                        done();
                    });
                    const accepted = http.expectOne('http://api.test/api/v1/administrations');

                    expect(accepted.request.body.acceptStockShortage).toBe(true);
                    accepted.flush({ created: true, administration: dto, stock: { quantityOnHand: -2, minimumStockLevel: 0, isBelowMinimum: true, countRequired: true } });
                }
            });
            http.expectOne('http://api.test/api/v1/administrations').flush(
                { code: 'Administrations.StockShortageConfirmationRequired', detail: 'Yetersiz bakiye: kullanılabilir 4. Ürünü uyguladıysanız yine de kaydedebilirsiniz.' },
                { status: 409, statusText: 'Conflict' }
            );
        }));

    it('ekleme 200 (aynı requestId): created false, hata değildir', () =>
        new Promise<void>((done) => {
            service.createAdministration(request).subscribe((r) => {
                expect(r.created).toBe(false);
                done();
            });
            http.expectOne('http://api.test/api/v1/administrations').flush({
                created: false,
                administration: dto,
                stock: { quantityOnHand: 9, minimumStockLevel: 5, isBelowMinimum: false }
            });
        }));

    it('klinik yoksa istek atılmaz', () =>
        new Promise<void>((done) => {
            TestBed.inject(AuthService).getClinicId = () => null;
            service.createAdministration(request).subscribe({
                error: (e: Error) => {
                    expect(e.message).toContain('Aktif klinik');
                    done();
                }
            });
            http.expectNone('http://api.test/api/v1/administrations');
        }));

    it('iptal: gerekçe kırpılarak /void a gider; varsayılan sonuç StockReturned, iptal edilmiş kayıt döner', () =>
        new Promise<void>((done) => {
            service.voidAdministration('a1', '  Yanlış ürün seçildi ').subscribe((r) => {
                expect(r.isVoided).toBe(true);
                expect(r.voidStockOutcome).toBe('StockReturned');
                done();
            });
            const req = http.expectOne('http://api.test/api/v1/administrations/a1/void');

            expect(req.request.method).toBe('POST');
            expect(req.request.body).toEqual({ reason: 'Yanlış ürün seçildi', stockOutcome: 'StockReturned' });
            req.flush({ ...dto, status: 'Voided', voidReason: 'Yanlış ürün seçildi', voidStockOutcome: 'StockReturned' });
        }));

    it('iptal: zarar/imha seçimi stockOutcome=WrittenOff olarak gider ve yanıttan okunur', () =>
        new Promise<void>((done) => {
            service.voidAdministration('a1', 'Şişe kırıldı', 'WrittenOff').subscribe((r) => {
                expect(r.voidStockOutcome).toBe('WrittenOff');
                done();
            });
            const req = http.expectOne('http://api.test/api/v1/administrations/a1/void');

            expect(req.request.body).toEqual({ reason: 'Şişe kırıldı', stockOutcome: 'WrittenOff' });
            req.flush({ ...dto, status: 'Voided', voidReason: 'Şişe kırıldı', voidStockOutcome: 'WrittenOff' });
        }));

    it('ekleme: lateEntryReason gövdeye girer; sonradan ekleme alanları okunur', () =>
        new Promise<void>((done) => {
            service.createAdministration({ ...request, lateEntryReason: ' Unutulmuş ' }).subscribe((r) => {
                expect(r.administration.addedAfterFinalization).toBe(true);
                expect(r.administration.lateEntryReason).toBe('Unutulmuş');
                done();
            });
            const req = http.expectOne('http://api.test/api/v1/administrations');

            expect(req.request.body.lateEntryReason).toBe('Unutulmuş');
            req.flush({
                created: true,
                administration: { ...dto, addedAfterFinalization: true, lateEntryReason: 'Unutulmuş' },
                stock: { quantityOnHand: 1, minimumStockLevel: 0, isBelowMinimum: false }
            });
        }));

    it('hata kodları Türkçe mesaja çevrilir', () => {
        const problem = (code: string, status: number) => new HttpErrorResponse({ status, error: { title: 'x', extensions: { code } } });
        const insufficient = new HttpErrorResponse({
            status: 400,
            error: { title: 'x', detail: 'Yetersiz bakiye: kullanılabilir 3, süresi geçmiş 5 (hariç)', extensions: { code: 'Administrations.InsufficientStock' } }
        });

        expect(messageFromHttpError(insufficient, 'f')).toBe('Yetersiz bakiye: kullanılabilir 3, süresi geçmiş 5 (hariç)');
        expect(messageFromHttpError(problem('Administrations.AlreadyVoided', 409), 'f')).toContain('zaten iptal');
        expect(messageFromHttpError(problem('Administrations.LateEntryReasonRequired', 400), 'f')).toContain('gerekçe');
        expect(messageFromHttpError(problem('Examinations.Finalized', 409), 'f')).toContain('kesinleştirilmiş');
        expect(messageFromHttpError(problem('StockMovements.ConcurrencyConflict', 409), 'f')).toContain('Tekrar deneyin');
    });
});
