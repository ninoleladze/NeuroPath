import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

const ANONYMOUS_AUTH_PATHS = ['/api/auth/login', '/api/auth/register', '/api/auth/refresh'];

/**
 * Adds the bearer token to API calls. On a 401 it refreshes the token once
 * (rotating refresh token) and replays the request; if that fails, it sends the user to /login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const api = inject(ApiService);
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!req.url.startsWith(api.baseUrl) || ANONYMOUS_AUTH_PATHS.some((p) => req.url.includes(p))) {
    return next(req);
  }

  const withToken = (request: HttpRequest<unknown>) =>
    auth.token ? request.clone({ setHeaders: { Authorization: `Bearer ${auth.token}` } }) : request;

  return next(withToken(req)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !auth.isLoggedIn()) {
        return throwError(() => error);
      }
      return from(auth.refresh()).pipe(
        switchMap((ok) => {
          if (ok) return next(withToken(req));
          void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
          return throwError(() => error);
        }),
      );
    }),
  );
};
