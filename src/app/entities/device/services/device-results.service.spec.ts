import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from '@/app/core/api/api-base-url.token';
import { AuthService } from '@/app/core/auth/auth.service';
import { DeviceBridgesService } from '@/app/entities/device/services/device-bridges.service';
import { DeviceCodesService } from '@/app/entities/device/services/device-codes.service';
import { DeviceResultsService } from '@/app/entities/device/services/device-results.service';

describe('Cihaz servisleri', () => {
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: API_BASE_URL, useValue: 'http://api.test' }, { provide: AuthService, useValue: { getClinicId: () => 'clinic-1' } }]
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('kutu listesi seçili klinik, durum ve sayfayla istenir', () => {
        TestBed.inject(DeviceResultsService).list({ status: 1, page: 2, pageSize: 20 }).subscribe();
        const req = http.expectOne((r) => r.url === 'http://api.test/api/v1/device-results');

        expect(req.request.params.get('clinicId')).toBe('clinic-1');
        expect(req.request.params.get('status')).toBe('1');
        expect(req.request.params.get('page')).toBe('2');
        expect(req.request.params.has('petId')).toBe(false);
        req.flush({ items: [], page: 2, pageSize: 20, totalItems: 0, totalPages: 0 });
    });

    it('bağlama ve yok sayma gördüğü sürümü gönderir; boş not null olur', () => {
        const service = TestBed.inject(DeviceResultsService);

        service.link('r1', 'pet-1', 'AAAAAAAAB9E=').subscribe();
        const link = http.expectOne('http://api.test/api/v1/device-results/r1/link');

        expect(link.request.body).toEqual({ petId: 'pet-1', rowVersion: 'AAAAAAAAB9E=' });
        link.flush({});

        service.dismiss('r1', '   ', 'AAAAAAAAB9E=').subscribe();
        const dismiss = http.expectOne('http://api.test/api/v1/device-results/r1/dismiss');

        expect(dismiss.request.body).toEqual({ note: null, rowVersion: 'AAAAAAAAB9E=' });
        dismiss.flush({});
    });

    it('önizleme kimlikli istekle blob olarak alınır', () => {
        TestBed.inject(DeviceResultsService).preview('r1').subscribe((b) => expect(b).toBeInstanceOf(Blob));
        const req = http.expectOne('http://api.test/api/v1/device-results/r1/preview');

        expect(req.request.responseType).toBe('blob');
        req.flush(new Blob(['png'], { type: 'image/png' }));
    });

    it('köprü listesi klinikle istenir, dinleyiciler ve bağlantı durumu eşlenir; ekleme kliniği gönderir', () => {
        const service = TestBed.inject(DeviceBridgesService);
        let connection: string | undefined;

        service.list().subscribe((d) => (connection = d.items[0].connection));
        const list = http.expectOne((r) => r.url === 'http://api.test/api/v1/device-bridges');

        expect(list.request.params.get('clinicId')).toBe('clinic-1');
        list.flush({ items: [{ id: 'b1', isOnline: false, lastSeenAtUtc: null, listeners: null }], maxActivePerClinic: 5, unmatchedResultCount: 0, featureEnabled: true });
        expect(connection).toBe('never');

        service.create('Laboratuvar').subscribe();
        const create = http.expectOne('http://api.test/api/v1/device-bridges');

        expect(create.request.method).toBe('POST');
        expect(create.request.body).toEqual({ clinicId: 'clinic-1', name: 'Laboratuvar' });
        create.flush({ bridge: { id: 'b2', isOnline: false, lastSeenAtUtc: null, listeners: [] }, plainTextKey: 'test-anahtari' });
    });

    it('cihaz numarası: hasta için oku ve al, lab istemi için al', () => {
        const service = TestBed.inject(DeviceCodesService);

        service.petCode('pet-1').subscribe();
        http.expectOne((r) => r.method === 'GET' && r.url === 'http://api.test/api/v1/pets/pet-1/device-code').flush(null);
        service.assignPetCode('pet-1').subscribe();
        http.expectOne((r) => r.method === 'POST' && r.url === 'http://api.test/api/v1/pets/pet-1/device-code').flush({ code: '100008' });
        service.assignLabRequestCode('lab-1').subscribe();
        http.expectOne((r) => r.method === 'POST' && r.url === 'http://api.test/api/v1/lab-results/lab-1/device-code').flush({ code: '100016' });
    });
});
