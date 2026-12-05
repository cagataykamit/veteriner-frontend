import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { dayTile } from '@/app/entities/printout/utils/printout.utils';

/** Cep belgesindeki büyük "Kontrol günü" kutusu; tarih yoksa hiç basılmaz. */
@Component({
    selector: 'app-pocket-follow-up',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (tile(); as t) {
            <div class="day" data-testid="pocket-follow-up">
                <div class="day-tile">
                    <div class="d">{{ t.day }}</div>
                    <div class="m">{{ t.month }}</div>
                </div>
                <div class="day-text">
                    <b>Kontrol günü · {{ t.weekday }}</b
                    >{{ phone() ? 'Randevu için: ' + phone() : 'Randevu için kliniğimizi arayabilirsiniz.' }}
                </div>
            </div>
        }
    `
})
export class PocketFollowUpComponent {
    readonly dateUtc = input<string | null>(null);
    readonly phone = input<string | null>(null);

    protected readonly tile = computed(() => dayTile(this.dateUtc()));
}
