import type { CookieOptions, Response } from 'express';
import { env } from '../../config/env';

export const ACCESS_COOKIE = 'nv_at';
export const REFRESH_COOKIE = 'nv_rt';
export const CART_COOKIE = 'nv_cart';

export function baseCookie(): CookieOptions {
  return { httpOnly: true, secure: env().COOKIE_SECURE, sameSite: 'lax', domain: env().COOKIE_DOMAIN, path: '/' };
}

export function setAuthCookies(res: Response, access: string, refresh: string) {
  res.cookie(ACCESS_COOKIE, access, { ...baseCookie(), maxAge: env().JWT_ACCESS_TTL_SECONDS * 1000 });
  res.cookie(REFRESH_COOKIE, refresh, { ...baseCookie(), path: '/api/v1/auth', maxAge: env().REFRESH_TTL_DAYS * 86_400_000 });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, baseCookie());
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: '/api/v1/auth' });
}
