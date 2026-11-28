import { HttpErrorResponse, HttpHeaders, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, delay, of, switchMap, throwError, timer } from 'rxjs';
import { MockLedger, MockLedgerError, MockResult } from './mock-ledger';
import { TransferRequest } from './models';

const ledger = new MockLedger();

/** Routes /api/* calls to the in-browser MockLedger instead of the network. */
export const mockBackendInterceptor: HttpInterceptorFn = (req, next) => {
  const path = new URL(req.urlWithParams, 'http://mock').pathname;
  if (!path.startsWith('/api/')) return next(req);
  try {
    return respond(route(req, path));
  } catch (e) {
    const err = e instanceof MockLedgerError ? e : new MockLedgerError(500, String(e));
    return fail(new HttpErrorResponse({
      status: err.status, url: req.url, error: { title: 'Error', status: err.status, detail: err.message },
    }));
  }
};

function route(req: HttpRequest<unknown>, path: string): MockResult<unknown> {
  const q = new URL(req.urlWithParams, 'http://mock').searchParams;
  const key = req.headers.get('Idempotency-Key') ?? '';
  const seg = path.split('/').filter(Boolean); // ['api', 'accounts', ':id', 'entries']

  if (req.method === 'GET') {
    if (path === '/api/accounts') return ok(ledger.listAccounts());
    if (path === '/api/reconciliation') return ok(ledger.reconciliation());
    if (path === '/api/transfers') return ok(ledger.recentTransfers(q.get('accountId'), Number(q.get('limit') ?? 50)));
    if (seg[1] === 'transfers' && seg.length === 3) return ok(ledger.getTransfer(seg[2]));
    if (seg[1] === 'accounts' && seg.length === 3) return ok(ledger.getAccount(seg[2]));
    if (seg[1] === 'accounts' && seg[3] === 'entries') {
      return ok(ledger.statement(seg[2], Number(q.get('page') ?? 0), Number(q.get('size') ?? 20)));
    }
  }
  if (req.method === 'POST') {
    const body = req.body as Record<string, unknown>;
    if (path === '/api/accounts') {
      return { status: 201, body: ledger.openAccount(String(body['ownerName']), String(body['currency'])) };
    }
    if (path === '/api/transfers') return ledger.transfer(key, body as unknown as TransferRequest);
    if (seg[1] === 'accounts' && seg[3] === 'deposits') return ledger.deposit(seg[2], Number(body['amount']), key);
  }
  throw new MockLedgerError(404, `No mock route for ${req.method} ${path}`);
}

function ok<T>(body: T): MockResult<T> {
  return { status: 200, body };
}

function respond(result: MockResult<unknown>): Observable<HttpResponse<unknown>> {
  const headers = new HttpHeaders({ 'Idempotent-Replayed': String(result.replayed ?? false) });
  if (result.status >= 400) {
    return fail(new HttpErrorResponse({ status: result.status, error: result.body, headers }));
  }
  // A small latency keeps loading states honest.
  return of(new HttpResponse({ status: result.status, body: structuredClone(result.body), headers })).pipe(delay(150));
}

/** rxjs `delay` does not delay errors, so wait first and then fail. */
function fail(error: HttpErrorResponse): Observable<never> {
  return timer(150).pipe(switchMap(() => throwError(() => error)));
}
