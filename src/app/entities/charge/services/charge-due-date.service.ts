import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClient } from '@/app/core/api/api.client';
import { ApiEndpoints } from '@/app/core/api/api-endpoints';
import { mapChargeDtoToVm } from '@/app/entities/charge/data/charge.mapper';
import type { ChargesDueDateRequestDto, ChargesDueDateResultDto } from '@/app/entities/charge/models/charge-api.model';
import type { ChargeVm } from '@/app/entities/charge/models/charge-vm.model';
import { toUserError } from '@/app/shared/utils/api-error.utils';

/** Var olan ücretlere vade verme (M7, `CHARGE_DUE_DATE_API_CONTRACT.md` §2); ücret listesi ve müşteri kartı ortak kullanır. */
@Injectable({ providedIn: 'root' })
export class ChargeDueDateService {
    private readonly api = inject(ApiClient);

    /**
     * `Charges.Create`: aynı müşterinin ücretlerine vade verir ya da `null` ile kaldırır. Biri reddedilirse hiçbiri kaydedilmez (ödenmiş
     * ücret, geçmiş ya da bir yıldan uzun vade). Güncel ücretleri istek sırasıyla döner.
     */
    setDueDate(chargeIds: readonly string[], dueDate: string | null): Observable<ChargeVm[]> {
        const body: ChargesDueDateRequestDto = { chargeIds: [...chargeIds], dueDate };

        return this.api
            .put<ChargesDueDateResultDto>(ApiEndpoints.charges.dueDate(), body)
            .pipe(map((r) => (r.charges ?? []).map(mapChargeDtoToVm)), toUserError('Vade kaydedilemedi.'));
    }
}
