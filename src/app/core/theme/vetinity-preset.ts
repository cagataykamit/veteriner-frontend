import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * Vetinity panel teması — marka paleti A (turkuaz birincil). Aura'nın yapısı korunur; yalnız renk eşlemesi değişir.
 * Kontrast (WCAG 2.x): açıkta birincil #0c8079 + beyaz 4.8:1, hover #0a655f 6.9:1; koyuda birincil #42d7cd + #042f2e 8.2:1,
 * koyu kartta (#18181b, zinc) bağlantı olarak ≈10:1. Durum renkleri açıkta 700 tonu + beyaz (başarı 5.0, bilgi 5.9, uyarı 5.0,
 * hata 6.5), koyuda 400 tonu + 950 yazı (8.6 / 6.5 / 9.0 / 5.8).
 */

/** Logo turkuazı ton ailesi; 500 logonun kendisi (#0fa39a, beyazla 3.1:1: yalnız simge, grafik, 24 px+ başlık; metin değil). */
const LOGO_TEAL_FAMILY = {
    50: '#eefcfb',
    100: '#d8f8f6',
    200: '#b1f1ed',
    300: '#7de8e1',
    400: '#42d7cd',
    500: '#0fa39a',
    600: '#0c8079',
    700: '#0a655f',
    800: '#084f4a',
    900: '#073f3b',
    950: '#042a27'
};

/**
 * PrimeNG durum adı → Tailwind renk ailesi. Aura uyarıda turuncu/sarı, bilgi mesajında mavi kullanır; Vetinity'de her
 * bileşende uyarı amber, bilgi sky.
 */
const STATUS_TONES = { success: 'green', info: 'sky', warn: 'amber', danger: 'red' } as const;

type StatusSeverity = keyof typeof STATUS_TONES;

/** Her durum için aynı biçimli belirteç kümesi üretir (`{ success: …, info: …, warn: …, danger: … }`). */
function perStatus<T>(build: (tone: string) => T): Record<StatusSeverity, T> {
    return {
        success: build(STATUS_TONES.success),
        info: build(STATUS_TONES.info),
        warn: build(STATUS_TONES.warn),
        danger: build(STATUS_TONES.danger)
    };
}

const lightSolidButton = (t: string) => ({
    background: `{${t}.700}`,
    hoverBackground: `{${t}.800}`,
    activeBackground: `{${t}.900}`,
    borderColor: `{${t}.700}`,
    hoverBorderColor: `{${t}.800}`,
    activeBorderColor: `{${t}.900}`,
    color: '#ffffff',
    hoverColor: '#ffffff',
    activeColor: '#ffffff',
    focusRing: { color: `{${t}.700}`, shadow: 'none' }
});

const darkSolidButton = (t: string) => ({
    background: `{${t}.400}`,
    hoverBackground: `{${t}.300}`,
    activeBackground: `{${t}.200}`,
    borderColor: `{${t}.400}`,
    hoverBorderColor: `{${t}.300}`,
    activeBorderColor: `{${t}.200}`,
    color: `{${t}.950}`,
    hoverColor: `{${t}.950}`,
    activeColor: `{${t}.950}`,
    focusRing: { color: `{${t}.400}`, shadow: 'none' }
});

const darkTint = (t: string, transparency: number) => `color-mix(in srgb, {${t}.400}, transparent ${transparency}%)`;

const lightMessage = (t: string) => ({
    background: `color-mix(in srgb, {${t}.50}, transparent 5%)`,
    borderColor: `{${t}.200}`,
    color: `{${t}.700}`,
    shadow: `0px 4px 8px 0px color-mix(in srgb, {${t}.500}, transparent 96%)`,
    closeButton: { hoverBackground: `{${t}.100}`, focusRing: { color: `{${t}.700}`, shadow: 'none' } },
    outlined: { color: `{${t}.700}`, borderColor: `{${t}.700}` },
    simple: { color: `{${t}.700}` }
});

const darkMessage = (t: string) => ({
    background: `color-mix(in srgb, {${t}.500}, transparent 84%)`,
    borderColor: `color-mix(in srgb, {${t}.700}, transparent 64%)`,
    color: `{${t}.400}`,
    shadow: `0px 4px 8px 0px color-mix(in srgb, {${t}.500}, transparent 96%)`,
    closeButton: { hoverBackground: 'rgba(255, 255, 255, 0.05)', focusRing: { color: `{${t}.400}`, shadow: 'none' } },
    outlined: { color: `{${t}.400}`, borderColor: `{${t}.400}` },
    simple: { color: `{${t}.400}` }
});

/** p-message'da hata `error` adını taşır. */
function messageTones(build: (tone: string) => object) {
    const { success, info, warn, danger } = perStatus(build);

    return { success, info, warn, error: danger };
}

export const VetinityPreset = definePreset(Aura, {
    /* Aura'nın px ölçüleri rem (px/14, 14 px kökte aynı): geniş ekranda kök büyüyünce köşeler, liste aralığı ve açılır panelin
       alana uzaklığı da aynı oranda büyür (`_responsive.scss`). Köşeler `calc(Nrem / 14)`: yuvarlanmış rem (6,0004 px) kenar
       yumuşatmasını değiştiriyordu, bu biçim 14 px kökte tam N px verir. */
    primitive: {
        borderRadius: { xs: 'calc(2rem / 14)', sm: 'calc(4rem / 14)', md: 'calc(6rem / 14)', lg: 'calc(8rem / 14)', xl: 'calc(12rem / 14)' }
    },
    semantic: {
        anchorGutter: '0.1429rem',
        list: { gap: '0.1429rem' },
        navigation: { list: { gap: '0.1429rem' } },
        primary: LOGO_TEAL_FAMILY,
        colorScheme: {
            light: {
                primary: { color: '{primary.600}', contrastColor: '#ffffff', hoverColor: '{primary.700}', activeColor: '{primary.800}' },
                text: { color: '{surface.900}', hoverColor: '{surface.950}', mutedColor: '{surface.600}', hoverMutedColor: '{surface.700}' },
                /* Devre dışı alan yazısı ("Kayıtlı filtre seçin") surface.500 / surface.200 ile 3,9:1 kalıyordu (G-14); surface.600 ≈ 6:1. */
                formField: { disabledColor: '{surface.600}' },
                /* Yapay zekâ tonu (`--p-ai-*`, Tailwind `ai`): yalnız AI taslağı işareti, başka yerde kullanılmaz (ux/ai-arayuz-tasarim.md). */
                ai: { color: '#6d4fc2', background: '#f5f2ff', borderColor: '#c9bbf5' }
            },
            dark: {
                /* Koyu yüzey Aura varsayılanı (zinc, nötr gri) kalır; slate (lacivert tonlu) kullanıcı tarafından istenmedi (2026-11-09). */
                primary: { color: '{primary.400}', contrastColor: '#042f2e', hoverColor: '{primary.300}', activeColor: '{primary.200}' },
                /* Aura yer tutucusu (surface.500) koyu alanda 4.07:1 kalıyordu; surface.400 ≈ 7:1 (H19). Devre dışı yazı surface.300 (G-14: 4,1:1 idi). */
                formField: { placeholderColor: '{surface.400}', disabledColor: '{surface.300}' },
                ai: { color: '#c4b5fd', background: '#1e1830', borderColor: '#4c3f78' }
            }
        }
    },
    components: {
        popover: { root: { gutter: '0.7143rem' } },
        confirmpopup: { root: { gutter: '0.7143rem' } },
        button: {
            colorScheme: {
                light: {
                    root: perStatus(lightSolidButton),
                    outlined: perStatus((t) => ({ hoverBackground: `{${t}.50}`, activeBackground: `{${t}.100}`, borderColor: `{${t}.200}`, color: `{${t}.700}` })),
                    text: perStatus((t) => ({ hoverBackground: `{${t}.50}`, activeBackground: `{${t}.100}`, color: `{${t}.700}` }))
                },
                dark: {
                    root: perStatus(darkSolidButton),
                    outlined: perStatus((t) => ({ hoverBackground: darkTint(t, 96), activeBackground: darkTint(t, 84), borderColor: `{${t}.700}`, color: `{${t}.400}` })),
                    text: perStatus((t) => ({ hoverBackground: darkTint(t, 96), activeBackground: darkTint(t, 84), color: `{${t}.400}` }))
                }
            }
        },
        /* Seçili sekme (SelectButton) ana renkle dolu: beyaz-gri farkı seçimi belli etmiyordu (kullanıcı kararı 2026-11-18). */
        togglebutton: {
            colorScheme: {
                light: {
                    root: { checkedColor: '{primary.contrast.color}' },
                    content: { checkedBackground: '{primary.color}' },
                    icon: { checkedColor: '{primary.contrast.color}' }
                },
                dark: {
                    root: { checkedColor: '{primary.contrast.color}' },
                    content: { checkedBackground: '{primary.color}' },
                    icon: { checkedColor: '{primary.contrast.color}' }
                }
            }
        },
        tag: {
            colorScheme: {
                light: { warn: { background: '{amber.100}', color: '{amber.700}' } },
                dark: { warn: { background: 'color-mix(in srgb, {amber.500}, transparent 84%)', color: '{amber.300}' } }
            }
        },
        message: {
            colorScheme: {
                light: messageTones(lightMessage),
                dark: messageTones(darkMessage)
            }
        }
    }
});
