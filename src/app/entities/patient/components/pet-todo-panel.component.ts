import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { WhatsAppRemindActionComponent } from '@/app/entities/whatsapp-reminder/components/whatsapp-remind-action.component';
import type { PetTodoItem, PetTodoView } from '@/app/entities/patient/utils/pet-card.utils';

const TONE_CLASS: Record<PetTodoItem['tone'], string> = {
    danger: 'text-red-600 dark:text-red-400',
    warn: 'text-amber-700 dark:text-amber-400',
    info: 'text-primary'
};

/** "Yapılacaklar" paneli (ADR-020 karar 2c): her satırda tek tıkla eylem; satırlar `buildPetTodo` ile rol vurgusuna göre sıralı gelir. */
@Component({
    selector: 'app-pet-todo-panel',
    standalone: true,
    imports: [RouterLink, ButtonModule, WhatsAppRemindActionComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <section class="card mb-0 h-full" aria-labelledby="pet-todo-title" data-testid="pet-todo">
            <div class="flex items-center gap-2 mb-3">
                <h5 id="pet-todo-title" class="m-0">Yapılacaklar</h5>
                @if (view().items.length > 0) {
                    <span class="text-sm font-medium text-muted-color" data-testid="todo-count">({{ view().items.length }})</span>
                }
            </div>

            @if (view().items.length > 0) {
                <ul class="list-none m-0 p-0">
                    @for (item of view().items; track item.key) {
                        <!-- Eylem, eylem çubuğuyla aynı boyutta; dar ekranda metnin altına iner. -->
                        <li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 border-b border-surface-200 dark:border-surface-700 last:border-b-0" [attr.data-testid]="'todo-' + item.kind">
                            <div class="flex items-center gap-3 grow basis-56 min-w-0">
                                <i class="{{ item.icon }} text-lg shrink-0 {{ toneClass(item) }}" aria-hidden="true"></i>
                                <div class="min-w-0 flex-1">
                                    <div class="font-medium break-words" [class]="item.tone === 'danger' ? toneClass(item) : ''">{{ item.title }}</div>
                                    <div class="text-muted-color text-sm break-words">{{ item.detail }}</div>
                                </div>
                            </div>
                            <div class="flex items-center gap-1 shrink-0 ml-auto">
                                @if (item.remind; as r) {
                                    <app-whatsapp-remind-action [clientId]="r.clientId" [targetType]="r.targetType" [targetId]="r.targetId" [petName]="petName()" testId="todo-whatsapp" />
                                }
                                <a pButton severity="secondary" [outlined]="true" [routerLink]="item.action.route" [queryParams]="item.action.queryParams" data-testid="todo-action">{{ item.action.label }}</a>
                            </div>
                        </li>
                    }
                </ul>
            } @else if (view().loading) {
                <p class="m-0 text-muted-color text-sm">Yükleniyor…</p>
            } @else if (view().forbidden) {
                <p class="m-0 text-muted-color" data-testid="todo-forbidden"><i class="pi pi-lock mr-1" aria-hidden="true"></i>Yapılacakları görüntülemek için yetkiniz yok.</p>
            } @else if (view().failed.length === 0) {
                <p class="m-0 text-muted-color" data-testid="todo-empty"><i class="pi pi-check-circle mr-1" aria-hidden="true"></i>Bekleyen iş yok.</p>
            }

            @if (view().failed.length > 0) {
                <div class="flex flex-wrap items-center gap-x-3 gap-y-2 mt-2">
                    <p class="m-0 grow basis-56 text-warn text-sm" data-testid="todo-failed">
                        <i class="pi pi-exclamation-triangle mr-1" aria-hidden="true"></i>Alınamadı: {{ view().failed.join(', ') }}. Liste eksik olabilir.
                    </p>
                    @if (retryable()) {
                        <button pButton type="button" severity="secondary" [text]="true" size="small" class="shrink-0 ml-auto" data-testid="todo-retry" (click)="retry.emit()"><i class="pi pi-refresh"></i>Tekrar dene</button>
                    }
                </div>
            }
        </section>
    `
})
export class PetTodoPanelComponent {
    readonly view = input.required<PetTodoView>();
    /** Alınamayan kaynak için "Tekrar dene" sunulur; kaynağı yeniden okumak sayfanındır (`retry`). */
    readonly retryable = input(false);
    /** WhatsApp hatırlatmasının bildirim metni için. */
    readonly petName = input('');
    readonly retry = output<void>();

    toneClass(item: PetTodoItem): string {
        return TONE_CLASS[item.tone];
    }
}
