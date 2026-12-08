import type { SupplierDto, SupplierStatementLineKind } from '@/app/entities/supplier/models/supplier.model';
import { formatDateDisplay } from '@/app/shared/utils/date.utils';
import { formatMoney } from '@/app/shared/utils/money.utils';
import { formatClientPhoneForDisplay } from '@/app/shared/utils/phone-display.utils';

export const SUPPLIER_STATEMENT_KIND_LABELS: Record<SupplierStatementLineKind, string> = {
    Purchase: 'Alış',
    Payment: 'Ödeme'
};

/** Listede vade sütunu: vadesi geçen en eski vade önce, yoksa sıradaki vade; ikisi de yoksa tire. */
export function supplierDueText(s: Pick<SupplierDto, 'oldestOverdueDueDate' | 'nextDueDate'>): string {
    if (s.oldestOverdueDueDate) {
        return `${formatDateDisplay(s.oldestOverdueDueDate)} geçti`;
    }

    return s.nextDueDate ? formatDateDisplay(s.nextDueDate) : '—';
}

/** Tedarikçi bakiyesi: artı borcumuz, eksi alacağımız (PDF'teki dille aynı). */
export function supplierBalanceText(balance: number, currency = 'TRY'): string {
    const rounded = Math.round(balance * 100) / 100;
    const amount = formatMoney(Math.abs(rounded), currency);

    return rounded > 0 ? `${amount} borcumuz` : rounded < 0 ? `${amount} alacağımız` : amount;
}

export function supplierStatementPeriodText(from: string | null, to: string): string {
    return from ? `${formatDateDisplay(from)} – ${formatDateDisplay(to)}` : `İlk hareketten ${formatDateDisplay(to)} tarihine kadar`;
}

/** Telefon müşteri telefonuyla aynı gösterilir (cep numarası biçimlenir, sabit hat yazıldığı gibi); boşsa `null`. */
export function supplierPhoneText(phone: string | null | undefined): string | null {
    return phone?.trim() ? formatClientPhoneForDisplay(phone) : null;
}
