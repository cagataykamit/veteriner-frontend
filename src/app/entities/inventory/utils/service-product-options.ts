import { map, type Observable } from 'rxjs';
import type { ProductService } from '@/app/entities/inventory/services/product.service';

/** Hizmet seçici seçeneği: tedavi hizmeti, muayene ücreti ve lab ücreti (ADR-056) aynı listeyi kullanır. */
export interface ServiceProductOption {
    value: string;
    /** "Genel muayene · ₺500,00"; fiyatsız hizmette yalnız ad. */
    label: string;
    name: string;
}

/** Aktif hizmetler (sunucuda `kind=Service`), ada göre. Fiyatsız hizmet "ücret bekliyor" kalemi doğurmaz. */
export function loadServiceProductOptions(products: ProductService): Observable<ServiceProductOption[]> {
    return products.getProducts({ page: 1, pageSize: 200, isActive: true, kind: 'Service' }).pipe(
        map((paged) =>
            paged.items
                .map((p) => {
                    const price = p.unitPriceText?.trim();

                    return { value: p.id, name: p.name, label: price && price !== '—' ? `${p.name} · ${price}` : p.name };
                })
                .sort((a, b) => a.name.localeCompare(b.name, 'tr-TR'))
        )
    );
}
