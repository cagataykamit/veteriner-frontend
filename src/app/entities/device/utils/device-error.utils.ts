import type { ProblemMessages } from '@/app/shared/utils/api-error.utils';

/** Cihaz entegrasyonu hata kodları — `DEVICE_INTEGRATION_API_CONTRACT.md` §8; `*.Validation` backend `detail` ile gösterilir. */
export const DEVICE_PANEL_PROBLEM_MESSAGES: ProblemMessages = {
    'DeviceBridges.LimitReached': 'Bu klinikte etkin köprü sınırı doldu. Kullanılmayan bir köprüyü iptal edip tekrar deneyin.',
    'DeviceBridges.Revoked': 'Bu köprü iptal edilmiş; anahtarı yenilenemez. Gerekirse yeni köprü ekleyin.',
    'DeviceBridges.NotFound': 'Köprü bulunamadı. Listeyi yenileyin.',
    'DeviceBridges.ClinicScopeRequired': 'Köprü eklemek için önce bir klinik seçin.',
    'DeviceResults.NotFound': 'Cihaz sonucu bulunamadı. Listeyi yenileyin.',
    'DeviceResults.NotUnmatched': 'Bu sonuç başka biri tarafından bağlanmış ya da yok sayılmış. Listeyi yenileyin.',
    'DeviceResults.NotParsed': 'Bu cihazın biçimi henüz çözülemiyor; sonuç hastaya bağlanamaz, yalnız yok sayılabilir.',
    'DeviceResults.Empty': 'Sonuçta aktarılacak değer yok; hastaya bağlanamaz.',
    'DeviceResults.ConcurrencyConflict': 'Sonuç bu arada başka biri tarafından değiştirildi. Listeyi yenileyip tekrar deneyin.',
    'DeviceResults.NoPreview': 'Bu görüntünün önizlemesi yok.',
    'DeviceResults.ContentMissing': 'Sonucun dosyası bulunamadı.',
    'DeviceMatchCodes.NotRequested': 'Cihaz numarası yalnız sonuç bekleyen (İstendi) lab istemine verilir.',
    'DeviceMatchCodes.Exhausted': 'Cihaz numarası verilemedi; destek ekibine başvurun.'
};
