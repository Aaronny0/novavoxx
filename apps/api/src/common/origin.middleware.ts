import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protection CSRF (architecture cookies SameSite=Lax + API JSON) :
 * toute requête modifiante portant une origine doit provenir d'une origine autorisée,
 * et doit être en JSON (déclenche le preflight CORS côté navigateur).
 * Les webhooks prestataires sont exemptés (authentifiés par signature, sans cookie).
 */
@Injectable()
export class OriginGuardMiddleware implements NestMiddleware {
  private readonly allowed = new Set(env().CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean));

  use(req: Request, res: Response, next: NextFunction) {
    if (SAFE.has(req.method) || req.originalUrl.startsWith('/api/v1/payments/webhooks/')) return next();
    const origin = req.headers.origin;
    if (origin && !this.allowed.has(origin)) {
      res.status(403).json({ statusCode: 403, code: 'csrf.origin_rejected', message: 'Origine non autorisée' });
      return;
    }
    const ct = String(req.headers['content-type'] ?? '');
    const hasBody = Number(req.headers['content-length'] ?? 0) > 0 || !!req.headers['transfer-encoding'];
    if (hasBody && !ct.startsWith('application/json')) {
      res.status(415).json({ statusCode: 415, code: 'content_type.json_required', message: 'Content-Type application/json requis' });
      return;
    }
    next();
  }
}
