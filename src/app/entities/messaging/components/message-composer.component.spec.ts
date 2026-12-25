import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { MessageDraft } from '@/app/entities/messaging/models/messaging.model';
import { emptyMessageDraft, MessageComposerComponent } from './message-composer.component';

@Component({
    standalone: true,
    imports: [MessageComposerComponent],
    template: `<app-message-composer [(draft)]="draft" placeholder="Yanıt yazın…" [error]="error()" (send)="sent.push($event)" />`
})
class HostComponent {
    readonly draft = signal<MessageDraft>(emptyMessageDraft());
    readonly error = signal<string | null>(null);
    readonly sent: MessageDraft[] = [];
}

describe('MessageComposerComponent', () => {
    const create = async () => {
        const fixture = TestBed.createComponent(HostComponent);

        fixture.detectChanges();
        await fixture.whenStable();

        return { fixture, host: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
    };

    const type = (root: HTMLElement, text: string) => {
        const field = root.querySelector<HTMLTextAreaElement>('[data-testid="message-input"]')!;

        field.value = text;
        field.dispatchEvent(new Event('input'));
    };

    const sendButton = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-testid="message-send"]')!;

    it('boş mesaj gönderilmez; yalnız boşluk da boştur', async () => {
        const { fixture, host, root } = await create();

        expect(sendButton(root).disabled).toBe(true);
        type(root, '   ');
        fixture.detectChanges();
        expect(sendButton(root).disabled).toBe(true);
        expect(host.sent).toEqual([]);
    });

    it('yeniden denemede istek anahtarı aynı kalır, metin değişince yenilenir', async () => {
        const { fixture, host, root } = await create();

        type(root, 'Merhaba');
        fixture.detectChanges();
        sendButton(root).click();
        host.error.set('Bağlantı koptu');
        fixture.detectChanges();
        expect(root.textContent).toContain('Bağlantı koptu');
        sendButton(root).click();
        type(root, 'Merhaba!');
        fixture.detectChanges();
        sendButton(root).click();

        expect(host.sent[1].requestId).toBe(host.sent[0].requestId);
        expect(host.sent[2].requestId).not.toBe(host.sent[0].requestId);
        expect(host.sent[2].text).toBe('Merhaba!');
    });

    it('izinsiz tür eklenmez ve nedeni yazılır; en çok beş dosya eklenir', async () => {
        const { fixture, host } = await create();
        const composer = fixture.debugElement.children[0].componentInstance as MessageComposerComponent;
        const picker = (files: File[]) => ({ files, value: 'x' }) as unknown as HTMLInputElement;
        const jpeg = (n: number) => new File(['x'], `${n}.jpg`, { type: 'image/jpeg' });

        composer.addFiles(picker([jpeg(1), new File(['x'], 'liste.exe', { type: 'application/x-msdownload' })]));
        expect(host.draft().files.map((f) => f.name)).toEqual(['1.jpg']);
        expect(composer.fileError()).toContain('liste.exe');

        composer.addFiles(picker([2, 3, 4, 5, 6].map(jpeg)));
        expect(host.draft().files.length).toBe(5);
        expect(composer.fileError()).toContain('en çok 5');
    });
});
