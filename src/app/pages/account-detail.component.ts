import { Component, effect, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { LedgerApi } from '../core/ledger-api.service';
import { Account, LedgerEntry, Page, Transfer } from '../core/models';
import { MoneyPipe } from '../core/money.pipe';
import { accountLabel, newIdempotencyKey } from '../shared/labels';

@Component({
  selector: 'app-account-detail',
  imports: [MoneyPipe, DatePipe, FormsModule, RouterLink],
  template: `
    <p><a routerLink="/accounts">← Accounts</a></p>
    @if (account(); as a) {
      <div class="head">
        <div>
          <h1>{{ a.ownerName }}</h1>
          <p class="subtitle mono">{{ a.id }}</p>
        </div>
        <div class="balance">
          <div class="muted">Balance</div>
          <div class="amount">{{ a.balance | money: a.currency }}</div>
        </div>
      </div>

      <section class="grid split">
        <div class="card">
          <h2>Statement</h2>
          <table>
            <thead><tr><th>Date</th><th>Counterparty</th><th>Memo</th><th class="num">Amount</th><th class="num">Balance</th></tr></thead>
            <tbody>
              @for (e of statement()?.content ?? []; track e.id) {
                <tr>
                  <td class="muted">{{ e.createdAt | date: 'MMM d, h:mm a' }}</td>
                  <td>{{ counterparty(e) }}</td>
                  <td class="muted">{{ memo(e) }}</td>
                  <td class="num" [class.credit]="e.direction === 'CREDIT'">
                    {{ (e.direction === 'CREDIT' ? e.amount : -e.amount) | money: a.currency : true }}
                  </td>
                  <td class="num">{{ e.balanceAfter | money: a.currency }}</td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="muted">No entries yet.</td></tr>
              }
            </tbody>
          </table>
          @if (statement(); as s) {
            <div class="pager">
              <button class="secondary" [disabled]="s.page === 0" (click)="load(s.page - 1)">Newer</button>
              <span class="muted">Page {{ s.page + 1 }} of {{ pages(s) }}</span>
              <button class="secondary" [disabled]="s.page + 1 >= pages(s)" (click)="load(s.page + 1)">Older</button>
            </div>
          }
        </div>

        <div class="card">
          <h2>Deposit</h2>
          <form (ngSubmit)="deposit(a)">
            <label for="amt">Amount ({{ a.currency }})</label>
            <input id="amt" name="amt" type="number" min="0.01" step="0.01" [(ngModel)]="depositAmount" required>
            <button style="margin-top:12px; width:100%" [disabled]="!(depositAmount > 0) || busy()">Deposit funds</button>
          </form>
          @if (message()) { <p class="muted">{{ message() }}</p> }
        </div>
      </section>
    } @else {
      <div class="skeleton">Loading…</div>
    }
  `,
  styles: `
    .head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
    .balance { text-align: right; margin-bottom: 24px; }
    .amount { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .split { grid-template-columns: 2.2fr 1fr; align-items: start; }
    @media (max-width: 960px) { .split { grid-template-columns: 1fr; } }
    .pager { display: flex; gap: 12px; align-items: center; justify-content: flex-end; margin-top: 12px; }
  `,
})
export class AccountDetailComponent {
  private readonly api = inject(LedgerApi);

  /** Bound from the :id route parameter. */
  readonly id = input.required<string>();

  readonly account = signal<Account | null>(null);
  readonly statement = signal<Page<LedgerEntry> | null>(null);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  private customers: Account[] = [];
  private transfers = new Map<string, Transfer>();
  depositAmount = 100;

  constructor() {
    effect(() => {
      const id = this.id();
      forkJoin({ accounts: this.api.accounts(), transfers: this.api.transfers(id, 200) }).subscribe(({ accounts, transfers }) => {
        this.customers = accounts;
        this.transfers = new Map(transfers.map((t) => [t.id, t]));
        this.refresh(0);
      });
    });
  }

  load(page: number): void {
    this.refresh(page);
  }

  private refresh(page: number): void {
    const id = this.id();
    this.api.account(id).subscribe((a) => this.account.set(a));
    this.api.entries(id, page, 15).subscribe((s) => this.statement.set(s));
  }

  pages(s: Page<LedgerEntry>): number {
    return Math.max(1, Math.ceil(s.totalElements / s.size));
  }

  counterparty(e: LedgerEntry): string {
    const t = this.transfers.get(e.transferId);
    if (!t) return '—';
    return accountLabel(e.direction === 'CREDIT' ? t.sourceAccountId : t.destinationAccountId, this.customers);
  }

  memo(e: LedgerEntry): string {
    return this.transfers.get(e.transferId)?.description ?? '';
  }

  deposit(a: Account): void {
    this.busy.set(true);
    this.api.deposit(a.id, Math.round(this.depositAmount * 100), newIdempotencyKey()).subscribe({
      next: ({ transfer }) => {
        this.transfers.set(transfer.id, transfer);
        this.message.set('Deposit posted.');
        this.busy.set(false);
        this.refresh(0);
      },
      error: (e: Error) => {
        this.message.set(e.message);
        this.busy.set(false);
      },
    });
  }
}
