import { MockLedger, MockLedgerError } from './mock-ledger';

describe('MockLedger', () => {
  let ledger: MockLedger;
  let alice: string;
  let bob: string;

  beforeEach(() => {
    ledger = new MockLedger({ seed: false });
    alice = ledger.openAccount('Alice', 'USD').id;
    bob = ledger.openAccount('Bob', 'USD').id;
    ledger.deposit(alice, 10_000, 'dep-1');
  });

  const send = (key: string, amount: number) =>
    ledger.transfer(key, { sourceAccountId: alice, destinationAccountId: bob, amount, currency: 'USD' });

  it('posts a balanced debit and credit for each transfer', () => {
    const result = send('t-1', 2_500);
    expect(result.status).toBe(201);
    expect(result.body.entries.map((e) => e.direction).sort()).toEqual(['CREDIT', 'DEBIT']);
    expect(ledger.getAccount(alice).balance).toBe(7_500);
    expect(ledger.getAccount(bob).balance).toBe(2_500);
  });

  it('replays a retried request instead of moving money twice', () => {
    const first = send('same-key', 1_000);
    const retry = send('same-key', 1_000);
    expect(retry.status).toBe(200);
    expect(retry.replayed).toBeTrue();
    expect(retry.body.id).toBe(first.body.id);
    expect(ledger.getAccount(alice).balance).toBe(9_000);
  });

  it('rejects reuse of a key with a different body', () => {
    send('k', 1_000);
    expect(() => send('k', 2_000)).toThrowMatching((e) => e instanceof MockLedgerError && e.status === 409);
  });

  it('records insufficient-funds transfers as rejected without postings', () => {
    const result = send('too-much', 10_001);
    expect(result.status).toBe(422);
    expect(result.body.status).toBe('REJECTED');
    expect(result.body.failureReason).toBe('INSUFFICIENT_FUNDS');
    expect(result.body.entries.length).toBe(0);
    expect(ledger.getAccount(alice).balance).toBe(10_000);
  });

  it('keeps the ledger balanced through many random transfers', () => {
    for (let i = 0; i < 200; i++) {
      const [from, to] = i % 2 ? [alice, bob] : [bob, alice];
      ledger.transfer(`r-${i}`, { sourceAccountId: from, destinationAccountId: to, amount: 1 + ((i * 37) % 900), currency: 'USD' });
    }
    const recon = ledger.reconciliation();
    expect(recon.balanced).toBeTrue();
    expect(recon.accountsWithDrift).toBe(0);
    expect(ledger.getAccount(alice).balance + ledger.getAccount(bob).balance).toBe(10_000);
  });

  it('seeds a deterministic demo dataset', () => {
    const now = new Date('2026-11-27T12:00:00Z');
    const a = new MockLedger({ now });
    const b = new MockLedger({ now });
    expect(a.listAccounts().map((x) => x.balance)).toEqual(b.listAccounts().map((x) => x.balance));
    expect(a.recentTransfers(null, 500).length).toBeGreaterThan(40);
    expect(a.reconciliation().balanced).toBeTrue();
  });
});
