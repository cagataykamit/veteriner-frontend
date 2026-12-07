import { CommonModule } from '@angular/common';
import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { ProgressSpinnerModule } from 'primeng/progressspinner';

@Component({
    selector: 'app-loading-state',
    standalone: true,
    imports: [CommonModule, ProgressSpinnerModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="flex flex-col items-center justify-center py-8 gap-4">
            <p-progressspinner strokeWidth="4" [style]="{ width: '2.8572rem', height: '2.8572rem' }" />
            @if (message()) {
                <span class="text-muted-color text-sm">{{ message() }}</span>
            }
        </div>
    `
})
export class AppLoadingStateComponent {
    readonly message = input<string>('Yükleniyor…');
}
