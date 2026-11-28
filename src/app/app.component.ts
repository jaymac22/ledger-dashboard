import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <aside class="sidebar">
      <div class="brand"><span class="logo">◆</span> Ledger</div>
      <nav>
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Overview</a>
        <a routerLink="/accounts" routerLinkActive="active">Accounts</a>
        <a routerLink="/transfer" routerLinkActive="active">New transfer</a>
      </nav>
      <footer>
        @if (demo) {
          <span class="pill">Demo data · in-browser ledger</span>
        } @else {
          <span class="pill live">Connected to ledger-service</span>
        }
      </footer>
    </aside>
    <main class="content"><router-outlet /></main>
  `,
  styles: `
    :host { display: grid; grid-template-columns: 220px 1fr; min-height: 100vh; }
    .sidebar { background: var(--ink); color: #cfd6e4; padding: 24px 16px; display: flex; flex-direction: column; gap: 28px; position: sticky; top: 0; height: 100vh; }
    .brand { color: #fff; font-weight: 700; font-size: 18px; letter-spacing: .2px; }
    .logo { color: var(--accent); }
    nav { display: flex; flex-direction: column; gap: 4px; }
    nav a { color: inherit; text-decoration: none; padding: 8px 12px; border-radius: 8px; }
    nav a:hover { background: rgba(255,255,255,.06); }
    nav a.active { background: rgba(255,255,255,.1); color: #fff; }
    footer { margin-top: auto; }
    .pill { font-size: 11px; padding: 4px 8px; border-radius: 999px; background: rgba(255,255,255,.08); }
    .pill.live { background: rgba(31,157,107,.2); color: #7fe0b8; }
    .content { padding: 32px 40px; max-width: 1200px; width: 100%; }
    @media (max-width: 760px) {
      :host { grid-template-columns: 1fr; }
      .sidebar { position: static; height: auto; flex-direction: row; align-items: center; flex-wrap: wrap; gap: 12px; }
      nav { flex-direction: row; }
      footer { display: none; }
      .content { padding: 20px 16px; }
    }
  `,
})
export class AppComponent {
  readonly demo = environment.mock || new URLSearchParams(location.search).has('mock');
}
