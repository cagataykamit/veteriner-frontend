import type { CardDocumentCategory, CardDocumentDto, CardDocumentVm } from '@/app/entities/card-document/models/card-document.model';
import { mapStoredFileDtoToVm } from '@/app/shared/files/stored-file.utils';
import type { ProblemMessages } from '@/app/shared/utils/api-error.utils';

/** Sunucudaki `CardDocument.MaxDescriptionLength`. */
export const CARD_DOCUMENT_DESCRIPTION_MAX = 500;

/** Listede ve seçimde gösterim sırası; "Diğer" en sonda. */
export const CARD_DOCUMENT_CATEGORIES: readonly CardDocumentCategory[] = ['LabResult', 'Photo', 'Consent', 'PreviousRecord', 'Report', 'Other'];

const CATEGORY_LABELS: Record<CardDocumentCategory, string> = {
    LabResult: 'Tahlil sonucu',
    Photo: 'Fotoğraf',
    Consent: 'Onam formu',
    PreviousRecord: 'Eski kayıt',
    Report: 'Rapor / sevk',
    Other: 'Diğer'
};

export function cardDocumentCategoryLabel(category: CardDocumentCategory): string {
    return CATEGORY_LABELS[category];
}

export function toCardDocumentCategory(value: string | null | undefined): CardDocumentCategory {
    return CARD_DOCUMENT_CATEGORIES.includes(value as CardDocumentCategory) ? (value as CardDocumentCategory) : 'Other';
}

/** Tür adı dosya adından tahmin edilir; kullanıcı yüklemeden önce değiştirebilir. Türkçe ekler (`kan_tahlili`) için kelime sınırı aranmaz. */
const CATEGORY_HINTS: readonly (readonly [RegExp, CardDocumentCategory])[] = [
    [/onam|izin|kvkk|r[ıi]za/, 'Consent'],
    [/hemogram|biyokimya|tahlil|lab|kan|idrar/, 'LabResult'],
    [/sevk|rapor|epikriz/, 'Report'],
    [/eski|aktar|karne/, 'PreviousRecord']
];

export function guessCardDocumentCategory(file: Pick<File, 'name' | 'type'>): CardDocumentCategory {
    const name = file.name.toLocaleLowerCase('tr-TR');
    const hit = CATEGORY_HINTS.find(([pattern]) => pattern.test(name));

    if (hit) {
        return hit[1];
    }

    return file.type.toLowerCase().startsWith('image/') ? 'Photo' : 'Other';
}

export function mapCardDocumentDtoToVm(dto: CardDocumentDto): CardDocumentVm {
    return {
        id: dto.id,
        category: toCardDocumentCategory(dto.category),
        description: dto.description?.trim() || null,
        createdByName: dto.createdByName?.trim() || null,
        createdAtUtc: dto.createdAtUtc,
        file: mapStoredFileDtoToVm(dto.file)
    };
}

export interface CardDocumentMonthGroup {
    /** `yyyy-MM` (İstanbul saati). */
    key: string;
    /** "Aralık 2026". */
    label: string;
    documents: CardDocumentVm[];
}

const MONTH_FORMAT = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', month: 'long', year: 'numeric' });
const MONTH_KEY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit' });

/** Sunucu sırası (yeniden eskiye) korunarak aylara bölünür; ay İstanbul saatine göredir. */
export function groupCardDocumentsByMonth(documents: readonly CardDocumentVm[]): CardDocumentMonthGroup[] {
    const groups: CardDocumentMonthGroup[] = [];

    for (const doc of documents) {
        const date = new Date(doc.createdAtUtc);
        const key = MONTH_KEY_FORMAT.format(date).slice(0, 7);
        const last = groups[groups.length - 1];

        if (last?.key === key) {
            last.documents.push(doc);
        } else {
            groups.push({ key, label: MONTH_FORMAT.format(date), documents: [doc] });
        }
    }

    return groups;
}

/** Belgeye özgü hata kodları (sözleşme §3); dosya kodları `storedFileProblemMessage` ile çözülür. */
export const CARD_DOCUMENT_PROBLEM_MESSAGES: ProblemMessages = {
    'CardDocuments.NotFound': 'Belge bulunamadı ya da silinmiş.',
    'CardDocuments.LimitReached': 'Bu karta eklenebilecek en çok belge sayısına (500) ulaşıldı.',
    'CardDocuments.ClinicScopeRequired': 'Belge eklemek için aktif klinik seçili olmalı.',
    'CardDocuments.Validation': `Açıklama en çok ${CARD_DOCUMENT_DESCRIPTION_MAX} karakter olabilir.`,
    'Files.Validation': 'Dosya boş.',
    'Pets.Deleted': 'Hasta silinmiş; belge eklenemez ya da silinemez.',
    'Clients.Deleted': 'Müşteri silinmiş; belge eklenemez ya da silinemez.'
};
