import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { DEFAULT_LOCALE, isLocale, type Locale, type PermissionKey } from '@novavox/shared';
import type { Request } from 'express';

export interface AuthUser {
  id: string;
  email: string;
  isStaff: boolean;
  permissions: Set<string>;
  sessionId: string;
}

export type AppRequest = Request & { user?: AuthUser; locale: Locale; marketCode?: string };

export const IS_PUBLIC = 'isPublic';
export const PERMS = 'permissions';
/** Route accessible sans authentification (l'utilisateur est tout de même résolu s'il est connecté). */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Exige toutes les permissions listées (implique un compte administrateur). */
export const RequirePermissions = (...perms: PermissionKey[]) => SetMetadata(PERMS, perms);

export const CurrentUser = createParamDecorator((_d: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().user);

/** Langue de la requête : ?locale=, en-tête X-Locale, puis Accept-Language. */
export const Lang = createParamDecorator((_d: unknown, ctx: ExecutionContext): Locale => {
  const req = ctx.switchToHttp().getRequest<AppRequest>();
  const q = req.query?.['locale'];
  if (isLocale(q)) return q;
  const h = req.headers['x-locale'];
  if (isLocale(h)) return h;
  const accept = String(req.headers['accept-language'] ?? '').slice(0, 2);
  return isLocale(accept) ? accept : DEFAULT_LOCALE;
});

/** Code marché : ?market=, en-tête X-Market, puis cookie nv_market (choix mémorisé par la boutique). Résolu ensuite par MarketsService. */
export const MarketCode = createParamDecorator((_d: unknown, ctx: ExecutionContext): string | undefined => {
  const req = ctx.switchToHttp().getRequest<AppRequest>();
  const q = req.query?.['market'];
  const h = req.headers['x-market'];
  const c = (req.cookies as Record<string, string> | undefined)?.['nv_market'];
  const v = typeof q === 'string' ? q : typeof h === 'string' ? h : c;
  return v && /^[A-Z0-9_-]{2,20}$/i.test(v) ? v.toUpperCase() : undefined;
});

export const ClientIp = createParamDecorator((_d: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Request>().ip);
