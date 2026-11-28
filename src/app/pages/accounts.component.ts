import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { LedgerApi } from '../core/ledger-api.service';
import { Account } from '../core/models';
import { MoneyPipe } from '../core/money.pipe';

@Component({
  selector: 'app-accounts',
  imports: [MoneyPipe, DatePipe],
  template: `
    <h1>Accounts</h1>
    <p class="subtitle">Customer accounts. Balances are derived from double-entry postings.</p>
    <div class="card">
      @if (accounts() === null) {
        <div class="skeleton">Loading…</div>
      } @else {
        <table>
          <thead><tr><th>Owner</th><th>Currency</th><th>Opened</th><th>Account id</th><th class="num">Balance</th></tr></thead>
          <tbody>
            @for (a of accounts(); track a.id) {
              <tr class="clickable" (click)="open(a)">
                <td><strong>{{ a.ownerName }}</strong></td>
                <td><span class="chip neutral">{{ a.currency }}</span></td>
                <td class="muted">{{ a.createdAt | date: 'mediumDate' }}</td>
                <td class="mono muted">{{ a.id.slice(0, 8) }}…</td>
                <td class="num"><strong>{{ a.balance | money: a.currency }}</strong></td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="muted">No accounts yet.</td></tr>
            }
          </tbody>
        </table>
      }
    </div>
  `,
})
export class AccountsComponent {
  private readonly router = inject(Router);
  readonly accounts = signal<Account[] | null>(null);

  constructor() {
    inject(LedgerApi).accounts().subscribe((a) => this.accounts.set(a));
  }

  open(a: Account): void {
    this.router.navigate(['/accounts', a.id]);
  }
}
