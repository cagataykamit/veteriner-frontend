import type { LogoDisplay } from '../model/site.model';

export type { LogoDisplay };

/**
 * Logo yanında klinik adı yazılsın mı — tek yer. Klinik sitesinin üst menüsü ve alt bilgisi, sihirbazın Marka adımı ve portalın online
 * randevu sayfası başlığı (sözleşme ONLINE_APPOINTMENT §16) bu kuralı kullanır. Dosya bağımlılıksızdır: portal yalnız bu dosyayı
 * (`@site-engine/logo-display`) alır, motorun geri kalanı portal paketine girmez.
 */

/** En/boy oranı bunu geçen logo büyük ihtimalle kliniğin adını da yazar; ad yanına tekrar yazılmaz. */
export const WIDE_LOGO_RATIO = 2.2;

/** Klinik seçmediyse logonun biçimi karar verir: geniş (yazılı) logo yalnız, kare amblem adla birlikte. */
export function autoLogoDisplay(ratio: number): LogoDisplay {
    return ratio >= WIDE_LOGO_RATIO ? 'yalnizLogo' : 'logoVeAd';
}

/**
 * Logo klinik adı olmadan mı durur. Klinik seçtiyse o; seçmediyse logonun oranı. Oran ölçülene dek (`ratio` `null`) logo yalnız durur:
 * yazılı logo bir an bile adla çift görünmez, kare amblemin adı logo yüklenince gelir. Logo yoksa ya da yüklenemediyse çağıran ad yazar.
 */
export function logoStandsAlone(choice: LogoDisplay | null | undefined, ratio: number | null): boolean {
    return (choice ?? (ratio === null ? 'yalnizLogo' : autoLogoDisplay(ratio))) === 'yalnizLogo';
}
