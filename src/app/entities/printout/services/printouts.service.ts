import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, switchMap, throwError } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { mapPetVaccinationCardDtoToVm, mapPrintHeaderDtoToVm } from '@/app/entities/printout/data/printout.mapper';
import type { ClinicPrintHeaderDto, PetVaccinationCardDto, PetVaccinationCardVm, PrintHeaderVm } from '@/app/entities/printout/models/printout.model';
import { messageFromHttpError } from '@/app/shared/utils/api-error.utils';

/** Çıktıların backend'den gelen eksik verisi: klinik başlığı (marka rengi, logo) ve aşı kartı (`PRINTOUTS_API_CONTRACT.md`). */
@Injectable({ providedIn: 'root' })
export class PrintoutsService {
    private readonly api = inject(ApiClient);

    /** Logo veri adresine (`data:`) çevrilir: yazdırma kopyasında da görünür, serbest bırakılacak nesne adresi kalmaz. Logo okunamazsa başlık adla basılır. */
    getPrintHeader(clinicId: string): Observable<PrintHeaderVm> {
        return this.api.get<ClinicPrintHeaderDto>(ApiEndpoints.clinics.printHeader(clinicId)).pipe(
            switchMap((dto) => (dto.hasLogo ? this.readLogo(clinicId) : of(null)).pipe(map((logoUrl) => mapPrintHeaderDtoToVm(dto, logoUrl)))),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(messageFromHttpError(err, 'Klinik bilgisi yüklenemedi.'))))
        );
    }

    getVaccinationCard(petId: string): Observable<PetVaccinationCardVm> {
        return this.api.get<PetVaccinationCardDto>(ApiEndpoints.pets.vaccinationCard(petId)).pipe(
            map((dto) => mapPetVaccinationCardDtoToVm(dto)),
            catchError((err: HttpErrorResponse) => throwError(() => new Error(messageFromHttpError(err, 'Aşı kartı yüklenemedi.'))))
        );
    }

    private readLogo(clinicId: string): Observable<string | null> {
        return this.api.getBlob(ApiEndpoints.clinics.printHeaderLogo(clinicId)).pipe(
            switchMap((res) => (res.body ? blobToDataUrl(res.body) : of(null))),
            catchError(() => of(null))
        );
    }
}

function blobToDataUrl(blob: Blob): Observable<string | null> {
    return new Observable<string | null>((subscriber) => {
        const reader = new FileReader();

        reader.onload = () => {
            subscriber.next(typeof reader.result === 'string' ? reader.result : null);
            subscriber.complete();
        };
        reader.onerror = () => {
            subscriber.next(null);
            subscriber.complete();
        };
        reader.readAsDataURL(blob);

        return () => reader.abort();
    });
}
