import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { environment } from '../environments/environment';
import { mockBackendInterceptor } from './core/mock-backend.interceptor';

/** `?mock` in the URL forces demo mode against the in-browser ledger. */
const useMock = environment.mock || new URLSearchParams(location.search).has('mock');

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Hash routing works on static hosts such as GitHub Pages without rewrite rules.
    provideRouter(routes, withComponentInputBinding(), withHashLocation()),
    provideHttpClient(withInterceptors(useMock ? [mockBackendInterceptor] : [])),
  ],
};
