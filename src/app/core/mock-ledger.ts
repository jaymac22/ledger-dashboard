import { Account, LedgerEntry, Page, Reconciliation, Transfer, TransferRequest } from './models';

export interface MockResult<T> {
  status: number;
  body: T;
  replayed?: boolean;
}

export class MockLedgerError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

const FUNDING: Record<string, string> = {
  USD: '00000000-0000-0000-0000-000000000840',
  EUR: '00000000-0000-0000-0000-000000000978',
  GBP: '00000000-0000-0000-0000-000000000826',
};

/** Deterministic PRNG so the demo looks the same on every visit. */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * An in-browser implementation of ledger-service with the same semantics
 * (double-entry, idempotency keys, no overdrafts). It powers the static GitHub Pages demo.
 */
export class MockLedger {
  private readonly accounts = new Map<string, Account>();
  private readonly transfers = new Map<string, Transfer>();
  private readonly byKey = new Map<string, { transferId: string; fingerprint: string }>();
  private readonly entries: LedgerEntry[] = [];
  private clock: number;
  private idSeq = 0;
  private live = false;
  private readonly rand: () => number;

  constructor(options: { seed?: boolean; now?: Date } = {}) {
    const now = options.now ?? new Date();
    this.rand = mulberry32(42);
    this.clock = now.getTime() - 14 * 86_400_000;
    for (const [currency, id] of Object.entries(FUNDING)) {
      this.accounts.set(id, {
        id, ownerName: `External Funding (${currency})`, currency, type: 'SYSTEM', balance: 0,
        createdAt: new Date(this.clock).toISOString(),
      });
    }
    if (options.seed !== false) this.seed(now);
    this.live = true;
  }

  // ---- API ---------------------------------------------------------------

  listAccounts(): Account[] {
    return [...this.accounts.values()].filter((a) => a.type === 'CUSTOMER').map((a) => ({ ...a }));
  }

  getAccount(id: string): Account {
    const a = this.accounts.get(id);
    if (!a) throw new MockLedgerError(404, `Account ${id} not found`);
    return { ...a };
  }

  openAccount(ownerName: string, currency: string): Account {
    if (!FUNDING[currency]) throw new MockLedgerError(400, `Unsupported currency ${currency}`);
    const account: Account = {
      id: this.uuid(), ownerName, currency, type: 'CUSTOMER', balance: 0, createdAt: this.now(),
    };
    this.accounts.set(account.id, account);
    return { ...account };
  }

  statement(accountId: string, page: number, size: number): Page<LedgerEntry> {
    this.getAccount(accountId);
    const all = this.entries.filter((e) => e.accountId === accountId).reverse();
    return { content: all.slice(page * size, page * size + size), page, size, totalElements: all.length };
  }

  recentTransfers(accountId: string | null, limit: number): Transfer[] {
    return [...this.transfers.values()]
      .filter((t) => !accountId || t.sourceAccountId === accountId || t.destinationAccountId === accountId)
      .reverse()
      .slice(0, limit)
      .map((t) => ({ ...t, entries: [] }));
  }

  getTransfer(id: string): Transfer {
    const t = this.transfers.get(id);
    if (!t) throw new MockLedgerError(404, `Transfer ${id} not found`);
    return { ...t, entries: this.entries.filter((e) => e.transferId === id) };
  }

  deposit(accountId: string, amount: number, key: string): MockResult<Transfer> {
    const account = this.getAccount(accountId);
    return this.transfer(key, {
      sourceAccountId: FUNDING[account.currency], destinationAccountId: accountId,
      amount, currency: account.currency, description: 'Deposit',
    });
  }

  transfer(key: string, req: TransferRequest): MockResult<Transfer> {
    if (!key) throw new MockLedgerError(400, 'Idempotency-Key header is required');
    if (!Number.isInteger(req.amount) || req.amount <= 0) throw new MockLedgerError(400, 'Amount must be a positive integer');
    if (req.sourceAccountId === req.destinationAccountId) throw new MockLedgerError(400, 'Source and destination accounts must differ');

    const fingerprint = JSON.stringify([req.sourceAccountId, req.destinationAccountId, req.amount, req.currency, req.description ?? '']);
    const previous = this.byKey.get(key);
    if (previous) {
      if (previous.fingerprint !== fingerprint) {
        throw new MockLedgerError(409, `Idempotency-Key '${key}' was already used with a different request`);
      }
      const t = this.getTransfer(previous.transferId);
      return { status: t.status === 'COMPLETED' ? 200 : 422, body: t, replayed: true };
    }

    const source = this.accounts.get(req.sourceAccountId);
    const destination = this.accounts.get(req.destinationAccountId);
    if (!source) throw new MockLedgerError(404, `Account ${req.sourceAccountId} not found`);
    if (!destination) throw new MockLedgerError(404, `Account ${req.destinationAccountId} not found`);
    if (source.currency !== req.currency || destination.currency !== req.currency) {
      throw new MockLedgerError(400, `Both accounts must be denominated in ${req.currency}`);
    }

    const createdAt = this.now();
    const canCover = source.type === 'SYSTEM' || source.balance >= req.amount;
    const transfer: Transfer = {
      id: this.uuid(), sourceAccountId: source.id, destinationAccountId: destination.id, amount: req.amount,
      currency: req.currency, description: req.description ?? null, status: canCover ? 'COMPLETED' : 'REJECTED',
      failureReason: canCover ? null : 'INSUFFICIENT_FUNDS', createdAt, entries: [],
    };
    this.transfers.set(transfer.id, transfer);
    this.byKey.set(key, { transferId: transfer.id, fingerprint });

    if (canCover) {
      source.balance -= req.amount;
      destination.balance += req.amount;
      this.entries.push(
        { id: this.uuid(), transferId: transfer.id, accountId: source.id, direction: 'DEBIT', amount: req.amount, balanceAfter: source.balance, createdAt },
        { id: this.uuid(), transferId: transfer.id, accountId: destination.id, direction: 'CREDIT', amount: req.amount, balanceAfter: destination.balance, createdAt },
      );
    }
    return { status: canCover ? 201 : 422, body: this.getTransfer(transfer.id), replayed: false };
  }

  reconciliation(): Reconciliation {
    const totals = new Map<string, number>();
    for (const a of this.accounts.values()) totals.set(a.currency, (totals.get(a.currency) ?? 0) + a.balance);
    let drift = 0;
    for (const a of this.accounts.values()) {
      const net = this.entries.filter((e) => e.accountId === a.id)
        .reduce((sum, e) => sum + (e.direction === 'CREDIT' ? e.amount : -e.amount), 0);
      if (net !== a.balance) drift++;
    }
    const list = [...totals.entries()].sort().map(([currency, total]) => ({ currency, total }));
    return { balanced: drift === 0 && list.every((t) => t.total === 0), totals: list, accountsWithDrift: drift, outboxBacklog: 0 };
  }

  // ---- internals ---------------------------------------------------------

  private seed(now: Date): void {
    const people = [
      this.openAccount('Ava Martinez', 'USD'),
      this.openAccount('Noah Chen', 'USD'),
      this.openAccount('Maya Okafor', 'USD'),
      this.openAccount('Liam Patel', 'USD'),
      this.openAccount('Sofia Rossi', 'EUR'),
    ];
    for (const p of people) this.deposit(p.id, 50_000 + Math.floor(this.rand() * 250_000), `seed-deposit-${p.id}`);

    const usd = people.filter((p) => p.currency === 'USD');
    const memos = ['Rent split', 'Dinner', 'Concert tickets', 'Groceries', 'Car repair', 'Birthday gift', 'Utilities', 'Road trip gas'];
    const end = now.getTime() - 60_000;
    const step = (end - this.clock) / 70;
    for (let i = 0; i < 60; i++) {
      this.clock += step * (0.5 + this.rand());
      const from = usd[Math.floor(this.rand() * usd.length)];
      const to = usd[Math.floor(this.rand() * usd.length)];
      if (from.id === to.id) continue;
      const amount = 500 + Math.floor(this.rand() * (i % 9 === 0 ? 400_000 : 40_000));
      this.transfer(`seed-transfer-${i}`, {
        sourceAccountId: from.id, destinationAccountId: to.id, amount, currency: 'USD',
        description: memos[i % memos.length],
      });
    }
    this.clock = Math.max(this.clock, end);
  }

  /** While seeding, time is simulated across the last two weeks; afterwards it follows the real clock. */
  private now(): string {
    this.clock = this.live ? Math.max(this.clock + 1, Date.now()) : this.clock + 1000;
    return new Date(this.clock).toISOString();
  }

  private uuid(): string {
    const hex = (++this.idSeq).toString(16).padStart(12, '0');
    return `${Math.floor(this.rand() * 0xffffffff).toString(16).padStart(8, '0')}-4${hex.slice(0, 3)}-8${hex.slice(3, 6)}-${hex.slice(6, 10)}-${hex.padStart(12, 'a')}`;
  }
}
