import type { Params } from '@angular/router';
import { TODAY_ROUTE } from '@/app/core/routing/panel-navigation';
import type { DeletableRecordKind, DeleteBlockedDetailsVm, DeleteBlockReason } from '@/app/entities/record-deletion/models/record-deletion.model';
import { RecordDeletionError } from '@/app/entities/record-deletion/utils/record-deletion-error.utils';
import { formatUtcIsoAsLocalDateTimeDisplay } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

/** Engel maddesinin bağlantısı: sorunun giderileceği ekran. */
export interface DeleteBlockLink {
    readonly label: string;
    readonly route: readonly string[];
    readonly queryParams?: Params;
}

/** Geri yükleme reddinin çözüm bağlantısı: çakışan aktif müşteri ya da önce geri yüklenecek müşteri; başka hatada `null`. */
export function restoreErrorLink(err: unknown, petClientId: string | null): DeleteBlockLink | null {
    if (!(err instanceof RecordDeletionError)) {
        return null;
    }

    if (err.conflictingClientId) {
        return { label: 'Aktif müşteriyi aç', route: ['/panel/clients', err.conflictingClientId] };
    }

    return err.code === 'Pets.ClientDeleted' && petClientId ? { label: 'Müşteri kartı', route: ['/panel/clients', petClientId] } : null;
}

export interface DeleteBlockItem {
    readonly reason: DeleteBlockReason;
    readonly text: string;
    readonly link: DeleteBlockLink;
}

/**
 * Onay penceresindeki engel maddeleri, sunucu sırasıyla. Metinler sözleşme §4 anahtarlarıdır; bağlantı sorunun çözüldüğü yere gider:
 * açık hesap → müşterinin ücretleri, yatış → yatışlar, randevular → müşterinin/hastanın randevuları, açık geliş → Bugün.
 */
export function deleteBlockReasonItems(
    blocked: DeleteBlockedDetailsVm,
    ctx: { readonly kind: DeletableRecordKind; readonly clientId: string | null; readonly petId: string | null }
): DeleteBlockItem[] {
    const scope: Params = ctx.kind === 'pet' && ctx.petId ? { petId: ctx.petId } : ctx.clientId ? { clientId: ctx.clientId } : {};
    // Ön kontrol (süreç denetimi bulgu 53) tutarı ve en yakın randevuyu da verir; 409 yanıtında yoktur.
    const debt = blocked.outstandingAmount ? ` ${formatMoney(blocked.outstandingAmount, 'TRY')} borcu var.` : '';
    const next = blocked.nextAppointmentAtUtc ? ` En yakını: ${formatUtcIsoAsLocalDateTimeDisplay(blocked.nextAppointmentAtUtc)}.` : '';

    return blocked.reasons.map((reason): DeleteBlockItem => {
        switch (reason) {
            case 'OpenAccount':
                return {
                    reason,
                    text: `Açık hesabı var (borç, tahsis edilmemiş ödeme ya da kredi); önce hesabı kapatın.${debt}`,
                    link: { label: 'Müşteri hesabı', route: ['/panel/charges'], queryParams: ctx.clientId ? { clientId: ctx.clientId } : undefined }
                };
            case 'ActiveHospitalization':
                return {
                    reason,
                    text:
                        blocked.activeHospitalizationCount > 1
                            ? `${blocked.activeHospitalizationCount} aktif yatışı var; önce taburcu edin ya da yatışı iptal edin.`
                            : 'Aktif yatışı var; önce taburcu edin ya da yatışı iptal edin.',
                    // Yatış listesi yalnız hasta bağlamı süzgecini tanır.
                    link: { label: 'Yatışlar', route: ['/panel/hospitalizations'], queryParams: ctx.kind === 'pet' && ctx.petId ? { petId: ctx.petId } : undefined }
                };
            case 'OpenVisit':
                return { reason, text: 'Bugün açık gelişi var; önce gelişi tamamlayın ya da iptal edin.', link: { label: 'Bugün', route: [TODAY_ROUTE] } };
            case 'FutureAppointments':
                return {
                    reason,
                    text:
                        (blocked.futureAppointmentCount > 0
                            ? `${blocked.futureAppointmentCount} gelecek randevusu var; önce randevuları iptal edin.`
                            : 'Gelecek randevusu var; önce randevuları iptal edin.') + next,
                    link: { label: 'Randevular', route: ['/panel/appointments'], queryParams: scope }
                };
        }
    });
}
