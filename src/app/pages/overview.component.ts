import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { LedgerApi } from '../core/ledger-api.service';
import { Account, Reconciliation, Transfer } from '../core/models';
import { MoneyPipe } from '../core/money.pipe';
import { VolumeChartComponent } from '../shared/volume-chart.component';
import { accountLabel } from '../shared/labels';

@Component({
  selector: 'app-overview',
  imports: [MoneyPipe, DatePipe, DecimalPipe, PercentPipe, RouterLink, VolumeChartComponent],
  template: `
    <h1>Overview</h1>
    <p class="subtitle">Customer balances, transfer activity and ledger integrity.</p>

    @if (error()) {
      <div class="card error">Could not reach ledger-service: {{ error() }}. Is it running on :8080? Add <code>?mock</code> to the URL to use demo data.</div>
    } @else if (!loaded()) {
      <div class="skeleton">Loading…</div>
    } @else {
      <section class="grid kpis">
        <div class="card kpi">
          <div class="label">Customer balances (USD)</div>
          <div class="value">{{ totalUsd() | money }}</div>
          <div class="hint">{{ accounts().length }} accounts</div>
        </div>
        <div class="card kpi">
          <div class="label">Transfers · 14 days</div>
          <div class="value">{{ payments().length | number }}</div>
          <div class="hint">{{ completedVolume() | money }} moved</div>
        </div>
        <div class="card kpi">
          <div class="label">Rejection rate</div>
          <div class="value">{{ rejectionRate() | percent: '1.0-1' }}</div>
          <div class="hint">Insufficient funds</div>
        </div>
        <div class="card kpi">
          <div class="label">Ledger integrity</div>
          <div class="value">
            @if (recon()?.balanced) { <span class="chip ok big">Balanced</span> } @else { <span class="chip bad big">Drift detected</span> }
          </div>
          <div class="hint">
            @for (t of recon()?.totals ?? []; track t.currency) { {{ t.currency }} Σ = {{ t.total | money: t.currency }}&nbsp; }
            · outbox backlog {{ recon()?.outboxBacklog }}
          </div>
        </div>
      </section>

      <section class="grid two">
        <div class="card">
          <h2>Daily volume</h2>
          <app-volume-chart [transfers]="transfers()" />
        </div>
        <div class="card">
          <h2>Top balances</h2>
          <table>
            <tbody>
              @for (a of topAccounts(); track a.id) {
                <tr class="clickable" (click)="open(a.id)">
                  <td>{{ a.ownerName }} <span class="muted">· {{ a.currency }}</span></td>
                  <td class="num">{{ a.balance | money: a.currency }}</td>
                </tr>
              }
            </tbody>
          </table>
          <p><a routerLink="/accounts">All accounts →</a></p>
        </div>
      </section>

      <section class="card" style="margin-top:16px">
        <h2>Recent transfers</h2>
        <table>
          <thead><tr><th>When</th><th>From</th><th>To</th><th>Memo</th><th>Status</th><th class="num">Amount</th></tr></thead>
          <tbody>
            @for (t of transfers().slice(0, 12); track t.id) {
              <tr>
                <td class="muted">{{ t.createdAt | date: 'MMM d, h:mm a' }}</td>
                <td>{{ name(t.sourceAccountId) }}</td>
                <td>{{ name(t.destinationAccountId) }}</td>
                <td class="muted">{{ t.description }}</td>
                <td>
                  @if (t.status === 'COMPLETED') { <span class="chip ok">Completed</span> }
                  @else { <span class="chip bad" [title]="t.failureReason">Rejected</span> }
                </td>
                <td class="num">{{ t.amount | money: t.currency }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }
  `,
  styles: `
    .two { grid-template-columns: 2fr 1fr; }
    @media (max-width: 960px) { .two { grid-template-columns: 1fr; } }
    .big { font-size: 14px; padding: 4px 12px; }
    .hint { white-space: normal; }
  `,
})
export class OverviewComponent {
  private readonly api = inject(LedgerApi);
  private readonly router = inject(Router);

  readonly accounts = signal<Account[]>([]);
  readonly transfers = signal<Transfer[]>([]);
  readonly recon = signal<Reconciliation | null>(null);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);

  readonly payments = computed(() => this.transfers().filter((t) => t.description !== 'Deposit'));
  readonly totalUsd = computed(() => this.accounts().filter((a) => a.currency === 'USD').reduce((s, a) => s + a.balance, 0));
  readonly completedVolume = computed(() => this.payments().filter((t) => t.status === 'COMPLETED').reduce((s, t) => s + t.amount, 0));
  readonly rejectionRate = computed(() => {
    const p = this.payments();
    return p.length ? p.filter((t) => t.status === 'REJECTED').length / p.length : 0;
  });
  readonly topAccounts = computed(() => [...this.accounts()].sort((a, b) => b.balance - a.balance).slice(0, 5));

  constructor() {
    forkJoin({ accounts: this.api.accounts(), transfers: this.api.transfers(undefined, 200), recon: this.api.reconciliation() })
      .subscribe({
        next: ({ accounts, transfers, recon }) => {
          this.accounts.set(accounts);
          this.transfers.set(transfers);
          this.recon.set(recon);
          this.loaded.set(true);
        },
        error: (e: Error) => this.error.set(e.message),
      });
  }

  name(id: string): string {
    return accountLabel(id, this.accounts());
  }

  open(id: string): void {
    this.router.navigate(['/accounts', id]);
  }
}
