import type { AdministrationBillingDto } from '@/app/entities/administration/models/administration-api.model';
import type { AdministrationBillingVm, AdministrationCreateResultVm, AdministrationStockOutcome, AdministrationVm } from '@/app/entities/administration/models/administration-vm.model';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';

/** Satır, muayene özeti ve timeline'da aynı rozet metni (ADR-013). */
export const ADMINISTRATION_LATE_ENTRY_LABEL = 'Kesinleştirmeden sonra eklendi';

const STOCK_OUTCOME_LABELS: Record<AdministrationStockOutcome, string> = {
    StockReturned: 'Stoğa iade edildi',
    WrittenOff: 'Zarar / imha olarak yazıldı'
};

/** Satırda izlenebilirlik: "Üretici: X · Seri: Y · SKT: gg.aa.yyyy" (RECORD-005); hiçbiri yoksa `null`. */
export function administrationBatchText(row: Pick<AdministrationVm, 'lotNumber' | 'expiryDate'> & { productManufacturer?: string | null }): string | null {
    const parts: string[] = [];

    if (row.productManufacturer) {
        parts.push(`Üretici: ${row.productManufacturer}`);
    }

    if (row.lotNumber) {
        parts.push(`Seri: ${row.lotNumber}`);
    }

    if (row.expiryDate) {
        parts.push(`SKT: ${formatDateDisplay(row.expiryDate)}`);
    }

    return parts.length > 0 ? parts.join(' · ') : null;
}

/** Uygulama/aşı kaydından sonra kalan stok bildirimi; `subject` kaydın adı ("Uygulama" | "Aşı"). */
export function administrationSavedNotice(result: AdministrationCreateResultVm, subject: string): { text: string; warn: boolean } {
    const { administration, stock } = result;

    if (!result.created) {
        return { text: `Bu ${subject.toLocaleLowerCase('tr-TR')} zaten kaydedilmişti; stok tekrar düşülmedi.`, warn: false };
    }

    // Eksik stokla kayıt (ADR-056 K6): stok eksi ya da sıfır olabilir; sayımla düzelir.
    if (stock.countRequired) {
        return {
            text: `${subject} kaydedildi. ${administration.productName} stoğu "sayım gerekli" olarak işaretlendi; Stok → Stok sayımı ekranından sayın.`,
            warn: true
        };
    }

    if (stock.isBelowMinimum) {
        return {
            text: `${subject} kaydedildi. Dikkat: ${administration.productName} stoğu minimum düzeyin altına indi (kalan kullanılabilir ${stock.availableQuantity} ${administration.unit}, minimum ${stock.minimumStockLevel}).`,
            warn: true
        };
    }

    return { text: `${subject} kaydedildi; kalan kullanılabilir stok ${stock.availableQuantity} ${administration.unit}.`, warn: false };
}

export function administrationStockOutcomeLabel(outcome: AdministrationStockOutcome): string {
    return STOCK_OUTCOME_LABELS[outcome];
}

/**
 * Satırın ücret metni (RECORD-001, `ADMINISTRATIONS_API_CONTRACT.md` §12). Kalem doğmadıysa (`None`), uygulama iptaliyle düştüyse
 * (`Cancelled`; iptal zaten satırda görünür), pakete dahilse (`IncludedInPackage`; satırdaki paket işareti gösterir) veya finans izni
 * yoksa (`billing: null`) `null`.
 */
export function administrationBillingVm(dto: AdministrationBillingDto | null | undefined): AdministrationBillingVm | null {
    switch (dto?.status) {
        case 'Pending':
            return { text: dto.suggestedAmount != null ? `Ücret bekliyor: ${formatMoney(dto.suggestedAmount)}` : 'Ücret bekliyor', pending: true };
        case 'Charged':
            return { text: `Ücret kesildi: ${formatMoney(dto.chargeAmount)}`, pending: false };
        case 'ChargeVoided':
            return { text: `Ücret kaydı iptal edildi (${formatMoney(dto.chargeAmount)})`, pending: false };
        case 'Waived':
            return { text: dto.waiveReason ? `Ücretsiz sayıldı: ${dto.waiveReason}` : 'Ücretsiz sayıldı', pending: false };
        default:
            return null;
    }
}
