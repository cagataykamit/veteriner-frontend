import { ChangeDetectionStrategy, Component, input, linkedSignal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';

/**
 * WhatsApp kurulum rehberi (ADR-057; kurulum operasyon belgesiyle aynı adımlar). Klinik Meta'da hesabı, numarayı, belirteci ve
 * şablonları bir kez kurar. Bağlı değilken açık, bağlıyken kapalı başlar.
 */
@Component({
    selector: 'app-whatsapp-setup-guide',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ButtonModule, MessageModule],
    template: `
        <div class="card mb-4" data-testid="whatsapp-setup-guide">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <h5 class="m-0">Kurulum rehberi</h5>
                <button pButton type="button" severity="secondary" [text]="true" size="small" (click)="open.set(!open())" [attr.aria-expanded]="open()">
                    <i class="p-button-icon pi" [class]="open() ? 'pi-chevron-up' : 'pi-chevron-down'"></i>{{ open() ? 'Gizle' : 'Göster' }}
                </button>
            </div>

            @if (open()) {
                <p-message severity="warn" class="w-full mt-3" data-testid="whatsapp-separate-number">
                    <span class="text-sm">
                        <span class="font-medium">Ayrı numara kullanın.</span> Cloud API'ye bağlanan numara telefondaki WhatsApp ya da WhatsApp Business uygulamasında artık kullanılamaz. Hasta sahiplerinin bugün yazdığı numarayı korumak için hatırlatmalara ikinci bir numara (ör. ikinci hat ya da sabit hat) ayırın.
                    </span>
                </p-message>

                <ol class="list-decimal text-sm mt-4 mb-0 pl-5 flex flex-col gap-3">
                    <li>
                        <span class="font-medium">Meta işletme hesabı.</span> business.facebook.com'da kliniğin adıyla işletme hesabı açın; vergi ve fatura bilgileri kliniğinizindir.
                    </li>
                    <li>
                        <span class="font-medium">Meta uygulaması ve numara.</span> developers.facebook.com › Uygulama oluştur › İşletme türü › WhatsApp ürününü ekleyin. WhatsApp hesabınızı seçin, numarayı ekleyip SMS ya da sesli aramayla doğrulayın, görünen adı (klinik adı) onaya gönderin.
                    </li>
                    <li>
                        <span class="font-medium">Ödeme yöntemi.</span> WhatsApp Manager › Hesap ayarları › Ödeme yöntemi: kart ekleyin. İleti ücretini Meta doğrudan sizden alır (dolar cinsinden).
                    </li>
                    <li>
                        <span class="font-medium">Kalıcı erişim belirteci.</span> İşletme ayarları › Sistem kullanıcıları › Ekle (Yönetici). Kullanıcıya uygulamayı ve WhatsApp hesabını tam yetkiyle atayın. "Belirteç oluştur"da süreyi "Hiçbir zaman" seçin, <code>whatsapp_business_messaging</code> ve <code>whatsapp_business_management</code> izinlerini işaretleyin.
                    </li>
                    <li>
                        <span class="font-medium">Kimlikler.</span> Uygulama › WhatsApp › API kurulumu ekranından Phone Number ID ve WhatsApp Business Account ID'yi; Uygulama ayarları › Temel ekranından uygulama gizli anahtarını kopyalayıp "WhatsApp hesabı" formuna girin, "Bağla ve sına"ya basın.
                    </li>
                    <li>
                        <span class="font-medium">Teslim bildirimleri.</span> Uygulama › WhatsApp › Yapılandırma › Webhook: geri arama adresini ve doğrulama belirtecini yapıştırıp kaydedin, "messages" alanına abone olun. Böylece iletinin teslim edildiği ve okunduğu geçmişte görünür.
                    </li>
                    <li>
                        <span class="font-medium">Şablonlar.</span> "Eksik şablonları Meta'ya gönder" ile iki şablonu onaya gönderin. Elle oluşturacaksanız WhatsApp Manager › İleti şablonları: kategori "Yardımcı program" (Utility), dil Türkçe, ad ve metin aşağıdaki gibi.
                    </li>
                    <li>
                        <span class="font-medium">Deneme ve açma.</span> Kendi telefonunuza deneme iletisi gönderin. Şablonlar onaylanınca otomatik hatırlatmayı açın.
                    </li>
                    <li>
                        <span class="font-medium">Hasta sahibi onayı.</span> Hatırlatma yalnız WhatsApp izni işaretli müşteriye gider. Yeni kayıtta formdaki kutuyu işaretleyin; mevcut müşterileri Müşteriler › WhatsApp izni ekranında, izin aldığınızı beyan ederek toplu işaretleyin. Hasta sahibi iletiye "İPTAL" yazarsa izni kapanır.
                    </li>
                </ol>
            }
        </div>
    `
})
export class WhatsAppSetupGuideComponent {
    /** Bağlı değilken rehber açık başlar. */
    readonly initiallyOpen = input(true);
    readonly open = linkedSignal(() => this.initiallyOpen());
}
