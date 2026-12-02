import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { type Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import type { ClinicAddressPage, ClinicAddressState } from '@/app/features/clinic-addresses/models/clinic-address.model';
import type { ClinicSiteStateDto } from '@/app/features/clinic-site/models/clinic-site.model';
import { toUserError } from '@/app/shared/utils/api-error.utils';

const GRANT_PROBLEM_MESSAGES = {
    'ClinicSites.NotFound': 'Bu klinik sitesi bulunamadı; listeyi yenileyin.',
    'Auth.PermissionDenied': 'Bu işlem için yetkiniz yok. Yalnız Vetinity platform yöneticisi hak verebilir.'
};

const LIST_PROBLEM_MESSAGES = {
    'Auth.PermissionDenied': 'Bu listeyi yalnız Vetinity platform yöneticisi görebilir.'
};

export interface ClinicAddressListQuery {
    search: string;
    state: ClinicAddressState;
    page: number;
    pageSize: number;
}

/** Destek işi (sözleşme §4, §4.1): klinik sitelerinin adresleri ve ek adres değiştirme hakkı. */
@Injectable({ providedIn: 'root' })
export class ClinicAddressesService {
    private readonly api = inject(ApiClient);

    list(query: ClinicAddressListQuery): Observable<ClinicAddressPage> {
        let params = new HttpParams().set('state', query.state).set('page', query.page).set('pageSize', query.pageSize);
        const search = query.search.trim();

        if (search) {
            params = params.set('search', search);
        }

        return this.api.get<ClinicAddressPage>(ApiEndpoints.clinicAddressGrants.list(), params).pipe(toUserError<ClinicAddressPage>('Klinik adresleri yüklenemedi.', LIST_PROBLEM_MESSAGES));
    }

    /** `slug` sitenin güncel ya da eski adresi olabilir; liste satırı güncel adresi gönderir. */
    grantAddressChanges(slug: string, additionalChanges: number, reason: string): Observable<ClinicSiteStateDto> {
        return this.api.post<ClinicSiteStateDto>(ApiEndpoints.clinicAddressGrants.grant(slug), { additionalChanges, reason }).pipe(toUserError<ClinicSiteStateDto>('Hak verilemedi.', GRANT_PROBLEM_MESSAGES));
    }
}
