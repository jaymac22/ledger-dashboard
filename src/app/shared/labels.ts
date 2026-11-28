import { Account } from '../core/models';

/** Human label for an account id; system funding accounts are not in the customer list. */
export function accountLabel(id: string, accounts: Account[]): string {
  return accounts.find((a) => a.id === id)?.ownerName ?? 'External funding';
}

/** A new idempotency key. Kept stable across retries of the same request. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
