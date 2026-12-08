import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, throwError } from 'rxjs';
import { messageFromHttpError } from '@/app/shared/utils/api-error.utils';
import { restoreErrorLink } from './record-deletion-block.utils';
import { RecordDeletionError, toRecordDeletionError } from './record-deletion-error.utils';

const problem = (status: number, body: Record<string, unknown>) => new HttpErrorResponse({ status, error: body });

const fail = async (err: HttpErrorResponse, fallback = 'Silinemedi.'): Promise<RecordDeletionError> => {
    try {
        await firstValueFrom(throwError(() => err).pipe(toRecordDeletionError(fallback)));
    } catch (e) {
        return e as RecordDeletionError;
    }

    throw new Error('hata bekleniyordu');
};

describe('record-deletion-error.utils (ADR-054)', () => {
    it('409 DeleteBlocked: nedenler ve sayılar gövde kökünden okunur, bilinmeyen neden atılır; metin sunucunun Türkçe detail\'i', async () => {
        const detail = 'Müşteri silinemez: açık hesabı var; 2 gelecek randevusu var; önce randevuları iptal edin.';
        const e = await fail(
            problem(409, { code: 'Clients.DeleteBlocked', detail, reasons: ['OpenAccount', 'FutureAppointments', 'Bilinmeyen'], activeHospitalizationCount: 0, openVisitCount: 0, futureAppointmentCount: 2 })
        );

        expect(e).toBeInstanceOf(RecordDeletionError);
        expect(e.code).toBe('Clients.DeleteBlocked');
        expect(e.message).toBe(detail);
        expect(e.blocked).toEqual({ reasons: ['OpenAccount', 'FutureAppointments'], activeHospitalizationCount: 0, openVisitCount: 0, futureAppointmentCount: 2 });
        expect(e.conflictingClientId).toBeNull();
    });

    it('ekler `extensions` altında da okunur (eski biçim)', async () => {
        const e = await fail(problem(409, { extensions: { code: 'Pets.DeleteBlocked', reasons: ['ActiveHospitalization'], activeHospitalizationCount: 1 } }));

        expect(e.blocked?.reasons).toEqual(['ActiveHospitalization']);
        expect(e.blocked?.activeHospitalizationCount).toBe(1);
    });

    it('RestoreConflict: çakışan müşteri kimliği ve tek yerdeki Türkçe metin', async () => {
        const e = await fail(problem(409, { code: 'Clients.RestoreConflict', conflictingClientId: 'c9' }), 'Geri yüklenemedi.');

        expect(e.message).toBe('Aynı bilgilerle aktif bir müşteri var; o kaydı kullanın ya da bilgileri düzenleyin.');
        expect(e.conflictingClientId).toBe('c9');
        expect(e.blocked).toBeNull();
        expect(restoreErrorLink(e, null)).toEqual({ label: 'Aktif müşteriyi aç', route: ['/panel/clients', 'c9'] });
    });

    it('Pets.ClientDeleted: müşteri kartına bağlantı; başka hatada bağlantı yok', async () => {
        const e = await fail(problem(409, { code: 'Pets.ClientDeleted' }));

        expect(e.message).toBe('Hastanın müşterisi silinmiş; önce müşteriyi geri yükleyin.');
        expect(restoreErrorLink(e, 'c1')).toEqual({ label: 'Müşteri kartı', route: ['/panel/clients', 'c1'] });
        expect(restoreErrorLink(new Error('x'), 'c1')).toBeNull();
    });

    it('peşin müşteri silme metni satıştaki "düzenlenemez" metnini ezer', async () => {
        const e = await fail(problem(400, { code: 'Clients.WalkInReadOnly' }));

        expect(e.message).toBe('Peşin müşteri (doğrudan satış kaydı) silinemez.');
    });

    it('silinen kayda yazma kodları panel genelinde Türkçe eşlenir (problem-messages kaydı)', () => {
        expect(messageFromHttpError(problem(409, { code: 'Clients.Deleted' }))).toContain('Bu müşteri silinmiş');
        expect(messageFromHttpError(problem(409, { code: 'Pets.Deleted' }))).toContain('Bu hasta silinmiş');
        expect(messageFromHttpError(problem(409, { code: 'Pets.DuplicatePet' }))).toContain('aynı ad ve türde');
    });
});
