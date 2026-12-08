import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { FirstWeekGuideService } from '@/app/entities/first-week-guide/services/first-week-guide.service';

/**
 * İlk hafta rehberi: adımın işi (ilk randevu, ilk muayene…) başarıyla kaydedilince adımı "yapıldı" işaretler.
 * Örnek klinik verisi işareti etkilemez; yalnız bu kullanıcının bu tarayıcıdaki kayıtları sayılır.
 * Adım tablosu menü ağacına bağlıdır; ilk pakete girmesin diye yalnız başarılı yazma yanıtında yüklenir (eşleme kuralı
 * `firstWeekGuideKeysForRequest` içindedir; buradaki yöntem denetimi yalnız okuma isteklerini erken geçirir).
 */
export const firstWeekGuideInterceptor: HttpInterceptorFn = (req, next) => {
    if (req.method !== 'POST' && req.method !== 'PUT') {
        return next(req);
    }

    const guide = inject(FirstWeekGuideService);

    return next(req).pipe(
        tap((event) => {
            if (event instanceof HttpResponse && event.ok) {
                void import('@/app/entities/first-week-guide/utils/first-week-guide.steps').then(({ firstWeekGuideKeysForRequest }) => {
                    const keys = firstWeekGuideKeysForRequest(req.method, req.url, req.body);

                    if (keys.length > 0) {
                        guide.markDone(keys);
                    }
                });
            }
        })
    );
};
