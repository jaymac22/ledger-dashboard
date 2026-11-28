import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'Overview · Ledger', loadComponent: () => import('./pages/overview.component').then((m) => m.OverviewComponent) },
  { path: 'accounts', title: 'Accounts · Ledger', loadComponent: () => import('./pages/accounts.component').then((m) => m.AccountsComponent) },
  { path: 'accounts/:id', title: 'Account · Ledger', loadComponent: () => import('./pages/account-detail.component').then((m) => m.AccountDetailComponent) },
  { path: 'transfer', title: 'New transfer · Ledger', loadComponent: () => import('./pages/new-transfer.component').then((m) => m.NewTransferComponent) },
  { path: '**', redirectTo: '' },
];
