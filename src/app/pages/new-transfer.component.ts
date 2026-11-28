import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LedgerApi } from '../core/ledger-api.service';
import { Account, TransferOutcome } from '../core/models';
import { MoneyPipe } from '../core/money.pipe';
import { newIdempotencyKey } from '../shared/labels';

@Component({
  selector: 'app-new-transfer',
  imports: [ReactiveFormsModule, MoneyPipe, RouterLink],
  template: `
    <h1>New transfer</h1>
    <p class="subtitle">Every submission carries an <span class="mono">Idempotency-Key</span>. Press "Send" twice with the same details and the ledger replays the first result instead of moving the money again.</p>

    <section class="grid split">
      <form class="card" [formGroup]="form" (ngSubmit)="submit()">
        <div class="row">
          <div>
            <label for="from">From</label>
            <select id="from" formControlName="sourceAccountId">
              <option value="" disabled>Select account</option>
              @for (a of accounts(); track a.id) {
                <option [value]="a.id">{{ a.ownerName }} · {{ a.balance | money: a.currency }}</option>
              }
            </select>
          </div>
          <div>
            <label for="to">To</label>
            <select id="to" formControlName="destinationAccountId">
              <option value="" disabled>Select account</option>
              @for (a of destinations(); track a.id) {
                <option [value]="a.id">{{ a.ownerName }}</option>
              }
            </select>
          </div>
        </div>
        <div class="row">
          <div>
            <label for="amount">Amount ({{ currency() }})</label>
            <input id="amount" type="number" step="0.01" min="0.01" formControlName="amount">
            @if (form.controls.amount.touched && form.controls.amount.invalid) { <div class="error">Enter an amount above zero.</div> }
          </div>
          <div>
            <label for="memo">Memo</label>
            <input id="memo" maxlength="140" formControlName="description" placeholder="Optional">
          </div>
        </div>
        <div class="key">
          <span class="muted">Idempotency-Key</span>
          <span class="mono">{{ key() }}</span>
        </div>
        <div class="actions">
          <button [disabled]="form.invalid || busy()">{{ busy() ? 'Sending…' : 'Send' }}</button>
          <button type="button" class="secondary" (click)="reset()">New key</button>
        </div>
      </form>

      <div class="card">
        <h2>Result</h2>
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
        @if (!error() && outcome()) {
          @let o = outcome()!;
          <p>
            @if (o.transfer.status === 'COMPLETED') { <span class="chip ok">Completed</span> }
            @else { <span class="chip bad">Rejected · {{ o.transfer.failureReason }}</span> }
            @if (o.replayed) { <span class="chip neutral">Idempotent replay: no money moved</span> }
          </p>
          <p class="amount">{{ o.transfer.amount | money: o.transfer.currency }}</p>
          <table>
            <tbody>
              @for (e of o.transfer.entries; track e.id) {
                <tr><td>{{ e.direction }}</td><td class="mono muted">{{ e.accountId.slice(0, 8) }}…</td><td class="num">{{ e.amount | money: o.transfer.currency }}</td></tr>
              } @empty {
                <tr><td class="muted">No ledger entries were posted.</td></tr>
              }
            </tbody>
          </table>
          <p><a [routerLink]="['/accounts', o.transfer.sourceAccountId]">View sender statement →</a></p>
        }
        @if (!error() && !outcome()) {
          <p class="muted">Submit a transfer to see the ledger postings.</p>
        }
      </div>
    </section>
  `,
  styles: `
    .split { grid-template-columns: 1.4fr 1fr; align-items: start; }
    @media (max-width: 960px) { .split { grid-template-columns: 1fr; } }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
    .key { display: flex; gap: 8px; align-items: center; background: #f7f8fa; padding: 8px 10px; border-radius: 8px; margin-bottom: 14px; overflow: hidden; }
    .actions { display: flex; gap: 8px; }
    .amount { font-size: 26px; font-weight: 700; margin: 8px 0; }
  `,
})
export class NewTransferComponent {
  private readonly api = inject(LedgerApi);

  readonly form = inject(FormBuilder).nonNullable.group({
    sourceAccountId: ['', Validators.required],
    destinationAccountId: ['', Validators.required],
    amount: [25, [Validators.required, Validators.min(0.01)]],
    description: [''],
  });

  readonly accounts = signal<Account[]>([]);
  readonly outcome = signal<TransferOutcome | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly key = signal(newIdempotencyKey());

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  private readonly source = computed(() => this.accounts().find((a) => a.id === this.value().sourceAccountId));
  readonly currency = computed(() => this.source()?.currency ?? 'USD');
  readonly destinations = computed(() =>
    this.accounts().filter((a) => a.id !== this.value().sourceAccountId && a.currency === this.currency()));

  constructor() {
    this.api.accounts().subscribe((a) => this.accounts.set(a));
    // Editing the request means it is a different request, so it gets a new key. Resubmitting unchanged reuses it.
    this.form.valueChanges.subscribe(() => this.key.set(newIdempotencyKey()));
  }

  submit(): void {
    const v = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.api.transfer({
      sourceAccountId: v.sourceAccountId,
      destinationAccountId: v.destinationAccountId,
      amount: Math.round(v.amount * 100),
      currency: this.currency(),
      description: v.description || undefined,
    }, this.key()).subscribe({
      next: (o) => {
        this.outcome.set(o);
        this.busy.set(false);
        this.api.accounts().subscribe((a) => this.accounts.set(a));
      },
      error: (e: Error) => {
        this.error.set(e.message);
        this.busy.set(false);
      },
    });
  }

  reset(): void {
    this.key.set(newIdempotencyKey());
    this.outcome.set(null);
    this.error.set(null);
  }
}
