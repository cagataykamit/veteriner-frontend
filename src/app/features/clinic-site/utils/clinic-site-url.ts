import { siteRootUrl } from '@site-engine';
import { environment } from '@/environments/environment';

/** "Siteyi aç" bağlantısının adı: sihirbaz üst bandı ve Ayarlar'daki Web sayfam kartı. */
export const SITE_OPEN_LABEL = 'Siteyi aç';

/** Kliniğin yayındaki sitesinin adresi (`{siteBaseUrl}/k/{adres}`, ADR-045 K6); kural `siteRootUrl`'dedir. */
export function clinicSiteUrl(slug: string): string {
    return siteRootUrl(environment.siteBaseUrl, slug);
}
