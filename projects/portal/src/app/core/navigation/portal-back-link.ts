import type { ActivatedRouteSnapshot } from '@angular/router';

/**
 * Alt sayfadan üst sayfaya dönüş (PO-04): rota verisinde `PORTAL_BACK_LINK` taşıyan sayfada kabuk başlığının solunda "Geri"
 * çıkar ve bu yola döner. Ana sekmelerde (alt gezinme) yoktur. Yol rota parametresi taşıyabilir (`/pets/:petId`); değeri etkin
 * rotadan doldurulur.
 */
export const PORTAL_BACK_LINK = 'back';

/** Etkin rotanın en derin parçasının üst sayfa yolu; yoksa `null`. */
export function portalBackLink(root: ActivatedRouteSnapshot): string | null {
    let route = root;

    while (route.firstChild) {
        route = route.firstChild;
    }

    const back = route.data[PORTAL_BACK_LINK] as string | undefined;

    return back ? back.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(route.paramMap.get(name) ?? '')) : null;
}
