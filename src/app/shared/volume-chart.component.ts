import { Component, computed, input } from '@angular/core';
import { Transfer } from '../core/models';
import { MoneyPipe } from '../core/money.pipe';

interface Day {
  label: string;
  completed: number;
  rejected: number;
}

/** Daily completed volume (bars) and bounced transfers (markers) for the last N days. Plain SVG, no chart library. */
@Component({
  selector: 'app-volume-chart',
  imports: [MoneyPipe],
  template: `
    <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" role="img" aria-label="Daily transfer volume">
      @for (d of days(); track d.label; let i = $index) {
        <g>
          <rect [attr.x]="x(i)" [attr.y]="y(d.completed)" [attr.width]="barWidth" [attr.height]="plotH - y(d.completed) + top"
                rx="3" class="bar"><title>{{ d.label }}: {{ d.completed | money: currency() }} completed, {{ d.rejected }} rejected</title></rect>
          @if (d.rejected > 0) {
            <circle [attr.cx]="x(i) + barWidth / 2" [attr.cy]="top + plotH + 10" r="3.5" class="bounce" />
          }
          @if (i % 2 === 0) {
            <text [attr.x]="x(i) + barWidth / 2" [attr.y]="height - 2" text-anchor="middle" class="tick">{{ d.label }}</text>
          }
        </g>
      }
      <text x="0" [attr.y]="top + 4" class="tick">{{ max() | money: currency() }}</text>
    </svg>
    <div class="legend"><span class="sw bar"></span>Completed volume <span class="sw bounce"></span>Day with a rejected transfer</div>
  `,
  styles: `
    svg { width: 100%; height: auto; display: block; }
    .bar { fill: var(--accent); opacity: .85; }
    .bar:hover { opacity: 1; }
    .bounce { fill: var(--bad); }
    .tick { fill: var(--muted); font-size: 10px; }
    .legend { display: flex; gap: 8px; align-items: center; color: var(--muted); font-size: 12px; margin-top: 8px; }
    .sw { width: 10px; height: 10px; border-radius: 2px; display: inline-block; margin-left: 8px; }
    .sw.bar { background: var(--accent); }
    .sw.bounce { background: var(--bad); border-radius: 50%; }
  `,
})
export class VolumeChartComponent {
  readonly transfers = input.required<Transfer[]>();
  readonly currency = input('USD');
  readonly daysBack = input(14);

  readonly width = 640;
  readonly height = 200;
  readonly top = 12;
  readonly plotH = 150;
  readonly barWidth = 28;

  readonly days = computed<Day[]>(() => {
    const n = this.daysBack();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days: Day[] = [];
    const index = new Map<string, Day>();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86_400_000);
      const day = { label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), completed: 0, rejected: 0 };
      days.push(day);
      index.set(d.toDateString(), day);
    }
    for (const t of this.transfers()) {
      if (t.currency !== this.currency() || t.description === 'Deposit') continue;
      const day = index.get(new Date(t.createdAt).toDateString());
      if (!day) continue;
      if (t.status === 'COMPLETED') day.completed += t.amount;
      else day.rejected++;
    }
    return days;
  });

  readonly max = computed(() => Math.max(1, ...this.days().map((d) => d.completed)));

  x(i: number): number {
    const gap = (this.width - 60 - this.days().length * this.barWidth) / Math.max(1, this.days().length - 1);
    return 60 + i * (this.barWidth + gap);
  }

  y(value: number): number {
    return this.top + this.plotH - (value / this.max()) * this.plotH;
  }
}
