import type { MessageService } from 'primeng/api';

export interface ToastTraceMessage {
    severity?: string;
    summary?: string;
    detail?: string;
    life?: number;
    [key: string]: unknown;
}

/**
 * Toast gösterir. `source` / `route` çağrı noktasında tutarlılık için korunur; otomatik konsol çıktısı üretilmez.
 */
export function addTracedToast(
    messages: MessageService,
    _source: string,
    _route: string,
    message: ToastTraceMessage
): void {
    messages.add(message);
}

/**
 * Sayfa açılışında ya da ilk rota olayında (ör. `?saved=1` onayı) atılan toast için. `<p-toast>` MessageService'e kendi
 * `ngOnInit`'inde abone olur; sayfanın `ngOnInit`'i ve ilk rota olayı bundan önce çalışır ve MessageService düz `Subject`
 * olduğundan o anda atılan mesaj kaybolur. Mesaj bir mikro göreve ertelenir; şablondaki p-toast o zamana dek abone olmuştur.
 */
export function addTracedToastOnOpen(
    messages: MessageService,
    source: string,
    route: string,
    message: ToastTraceMessage
): void {
    queueMicrotask(() => addTracedToast(messages, source, route, message));
}
