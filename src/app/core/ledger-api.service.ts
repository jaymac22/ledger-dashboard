import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Account, LedgerEntry, Page, Reconciliation, Transfer, TransferOutcome, TransferRequest } from './models';

@Injectable({ providedIn: 'root' })
export class LedgerApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/api`;

  accounts(): Observable<Account[]> {
    return this.http.get<Account[]>(`${this.base}/accounts`);
  }

  account(id: string): Observable<Account> {
    return this.http.get<Account>(`${this.base}/accounts/${id}`);
  }

  entries(id: string, page = 0, size = 20): Observable<Page<LedgerEntry>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<LedgerEntry>>(`${this.base}/accounts/${id}/entries`, { params });
  }

  transfers(accountId?: string, limit = 50): Observable<Transfer[]> {
    let params = new HttpParams().set('limit', limit);
    if (accountId) params = params.set('accountId', accountId);
    return this.http.get<Transfer[]>(`${this.base}/transfers`, { params });
  }

  reconciliation(): Observable<Reconciliation> {
    return this.http.get<Reconciliation>(`${this.base}/reconciliation`);
  }

  transfer(request: TransferRequest, idempotencyKey: string): Observable<TransferOutcome> {
    return this.write(`${this.base}/transfers`, request, idempotencyKey);
  }

  deposit(accountId: string, amount: number, idempotencyKey: string): Observable<TransferOutcome> {
    return this.write(`${this.base}/accounts/${accountId}/deposits`, { amount }, idempotencyKey);
  }

  /** 201/200 are successes; 422 carries a REJECTED transfer, which is a business outcome rather than an error. */
  private write(url: string, body: unknown, key: string): Observable<TransferOutcome> {
    const headers = new HttpHeaders({ 'Idempotency-Key': key });
    return this.http.post<Transfer>(url, body, { headers, observe: 'response' }).pipe(
      map((res) => ({ transfer: res.body!, replayed: res.headers.get('Idempotent-Replayed') === 'true' })),
      catchError((err: HttpErrorResponse) => {
        if (err.status === 422 && err.error?.status === 'REJECTED') {
          return of({ transfer: err.error as Transfer, replayed: err.headers?.get('Idempotent-Replayed') === 'true' });
        }
        return throwError(() => new Error(err.error?.detail ?? err.message));
      }),
    );
  }
}
