/**
 * Panelin taban kök yazısı (`_core.scss`). Geniş ekranda `_responsive.scss` kökü büyütür; ölçüler rem ile yazıldığından
 * hepsi aynı oranda büyür. Kodda hesaplanan ölçüler de bu tabana göre (14 px kökte px) tutulur ve aşağıdakilerle çevrilir.
 */
export const BASE_ROOT_FONT_PX = 14;

/** 14 px kökte ölçülmüş değeri rem'e çevirir (`[style.top.rem]="rem(y)"`); kök büyüyünce değer de büyür. */
export function pxToRem(px: number): number {
    return px / BASE_ROOT_FONT_PX;
}

/** 14 px kökte ölçülmüş değeri geçerli kök yazıyla gerçek piksele çevirir (konumu JS'te hesaplanan paneller). */
export function scaledPx(px: number, doc: Document = document): number {
    const root = Number.parseFloat(getComputedStyle(doc.documentElement).fontSize);
    return root > 0 ? (px * root) / BASE_ROOT_FONT_PX : px;
}
