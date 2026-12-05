import { ChangeDetectionStrategy, Component, ElementRef, input, model, output, viewChild } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DialogFocusReturnDirective } from '@/app/shared/ui/dialog/dialog-focus-return.directive';
import { AppErrorStateComponent } from '@/app/shared/ui/error-state/app-error-state.component';
import { AppLoadingStateComponent } from '@/app/shared/ui/loading-state/app-loading-state.component';
import { printPocketDocument } from '@/app/shared/utils/print.utils';

/** Cep belgesinin önizleme penceresi: A5 kâğıt ekranda görünür, "Yazdır" yalnız belgeyi A5 basar (`printPocketDocument`). */
@Component({
    selector: 'app-pocket-print-dialog',
    standalone: true,
    imports: [ButtonModule, DialogModule, DialogFocusReturnDirective, AppLoadingStateComponent, AppErrorStateComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <p-dialog [header]="header()" [modal]="true" [(visible)]="visible" [style]="{ width: 'min(42rem, 96vw)' }" [draggable]="false" [dismissableMask]="true">
            @if (loading()) {
                <app-loading-state message="Belge hazırlanıyor…" />
            } @else if (error()) {
                <app-error-state [detail]="error()!" (retry)="retry.emit()" />
            } @else {
                <div #preview class="rounded-border p-4 overflow-x-auto" style="background: #ecebe6" data-testid="pocket-preview">
                    <ng-content />
                </div>
            }
            <div class="flex flex-wrap justify-end gap-2 mt-4">
                <button pButton type="button" severity="secondary" (click)="visible.set(false)">Kapat</button>
                <button pButton type="button" [disabled]="loading() || !!error()" (click)="print()" data-testid="pocket-print"><i class="p-button-icon pi pi-print"></i>Yazdır</button>
            </div>
        </p-dialog>
    `
})
export class PocketPrintDialogComponent {
    readonly visible = model(false);
    readonly header = input.required<string>();
    readonly loading = input(false);
    readonly error = input<string | null>(null);
    readonly retry = output<void>();

    private readonly preview = viewChild<ElementRef<HTMLElement>>('preview');

    print(): void {
        const doc = this.preview()?.nativeElement.querySelector<HTMLElement>('.pocket-doc');

        if (doc) {
            printPocketDocument(doc);
        }
    }
}
