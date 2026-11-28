/** Mirrors the ledger-service API. All amounts are integers in minor units (cents). */

export type AccountType = 'CUSTOMER' | 'SYSTEM';
export type TransferStatus = 'COMPLETED' | 'REJECTED';
export type Direction = 'DEBIT' | 'CREDIT';

export interface Account {
  id: string;
  ownerName: string;
  currency: string;
  type: AccountType;
  balance: number;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  transferId: string;
  accountId: string;
  direction: Direction;
  amount: number;
  balanceAfter: number;
  createdAt: string;
}

export interface Transfer {
  id: string;
  sourceAccountId: string;
  destinationAccountId: string;
  amount: number;
  currency: string;
  description: string | null;
  status: TransferStatus;
  failureReason: string | null;
  createdAt: string;
  entries: LedgerEntry[];
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
}

export interface Reconciliation {
  balanced: boolean;
  totals: { currency: string; total: number }[];
  accountsWithDrift: number;
  outboxBacklog: number;
}

export interface TransferRequest {
  sourceAccountId: string;
  destinationAccountId: string;
  amount: number;
  currency: string;
  description?: string;
}

/** Result of a write, including whether the server replayed an earlier request with the same key. */
export interface TransferOutcome {
  transfer: Transfer;
  replayed: boolean;
}
