import type { ClientInvoicingIdentityDto } from '@/app/entities/client/models/client-api.model';
import type { ClientContactChannel } from '@/app/entities/client/utils/client-contact-preference.utils';

/**
 * Yeni müşteri / düzenleme — UI / servis isteği.
 */

export interface CreateClientRequest {
    fullName: string;
    phone?: string;
    email?: string;
    address?: string;
    /** Verilmezse gövdeye girmez (PUT'ta değer korunur). */
    preferredContactChannel?: ClientContactChannel;
    remindersOptedOut?: boolean;
    /** Fatura kimliği (ADR-036); verilmezse gövdeye girmez (PUT'ta değer korunur). */
    invoicingIdentity?: ClientInvoicingIdentityDto;
    /** İç not; verilmezse gövdeye girmez (PUT'ta değer korunur), `""` temizler. */
    notes?: string;
    /** WhatsApp'tan hatırlatma izni (ADR-057 K7); verilmezse gövdeye girmez. */
    whatsAppRemindersAllowed?: boolean;
}

/**
 * Hızlı kayıt (randevusuz gelişte yeni müşteri + hasta): tek istekte, tek işlemde. Adres bu yolda yoktur.
 * E-posta isteğe bağlıdır; yoksa hatırlatma ve portal daveti gönderilemez (süreç denetimi bulgu 47).
 * "Daha fazla bilgi" alanları isteğe bağlıdır (bulgu 2); doğum tarihi ile yaklaşık yaş birlikte gönderilmez.
 */
export interface QuickRegisterRequest {
    fullName: string;
    /** Zorunlu (Türkiye cep telefonu); sunucu normalleştirir. */
    phone: string;
    email?: string;
    petName: string;
    speciesId: string;
    microchipNumber?: string;
    breedId?: string;
    /** API `PetGender` (1 = erkek, 2 = dişi). */
    gender?: 1 | 2;
    /** `yyyy-MM-dd`. */
    birthDate?: string;
    /** Doğum tarihi bilinmiyorsa yaklaşık yaş (ay); sunucu doğum tarihini hesaplar ve "yaklaşık" işaretler. */
    approximateAgeMonths?: number;
    /** `null` ya da gönderilmez = bilinmiyor. */
    isNeutered?: boolean | null;
    /** WhatsApp'tan hatırlatma izni (ADR-057 K7); yalnız işaretliyse gönderilir. */
    whatsAppRemindersAllowed?: boolean;
}

export interface QuickRegisterResult {
    clientId: string;
    petId: string;
}
