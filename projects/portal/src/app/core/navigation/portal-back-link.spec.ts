import type { ActivatedRouteSnapshot } from '@angular/router';
import { convertToParamMap } from '@angular/router';
import { PORTAL_BACK_LINK, portalBackLink } from './portal-back-link';

const route = (data: Record<string, unknown>, params: Record<string, string> = {}, child: ActivatedRouteSnapshot | null = null) =>
    ({ data, paramMap: convertToParamMap(params), firstChild: child }) as unknown as ActivatedRouteSnapshot;

describe('portalBackLink', () => {
    it('en derin rotanın geri yolunu döner; yoksa null', () => {
        expect(portalBackLink(route({}, {}, route({ [PORTAL_BACK_LINK]: '/pets' })))).toBe('/pets');
        expect(portalBackLink(route({}))).toBeNull();
    });

    it('yoldaki rota parametresini etkin rotadan doldurur (sonuç → hayvan detayı)', () => {
        const leaf = route({ [PORTAL_BACK_LINK]: '/pets/:petId' }, { petId: 'pet 1', kind: 'lab', resultId: 'r1' });

        expect(portalBackLink(route({}, {}, leaf))).toBe('/pets/pet%201');
    });
});
