import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { ThrottlerException } from '@nestjs/throttler';

/** Erreur métier exploitable : un code stable (traduisible côté boutique) + un message lisible. */
export class AppError extends HttpException {
  constructor(
    public readonly code: string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: unknown,
  ) {
    super({ code, message, details }, status);
  }
}

export const NotFound = (entity: string) => new AppError(`${entity}.not_found`, `${entity} introuvable`, HttpStatus.NOT_FOUND);
export const Forbidden = (code = 'auth.forbidden') => new AppError(code, 'Accès refusé', HttpStatus.FORBIDDEN);
export const Unauthorized = (code = 'auth.unauthenticated') => new AppError(code, 'Authentification requise', HttpStatus.UNAUTHORIZED);
export const Conflict = (code: string, message: string, details?: unknown) => new AppError(code, message, HttpStatus.CONFLICT, details);

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const req = host.switchToHttp().getRequest<{ method: string; url: string }>();

    if (exception instanceof ZodError) {
      return res.status(422).json({
        statusCode: 422,
        code: 'validation.failed',
        message: 'Données invalides',
        details: exception.issues.map((i) => ({ path: i.path.join('.'), message: i.message, code: i.code })),
      });
    }
    if (exception instanceof ThrottlerException) {
      return res.status(429).json({ statusCode: 429, code: 'rate_limited', message: 'Trop de requêtes, réessayez plus tard' });
    }
    if (exception instanceof AppError) {
      const body = exception.getResponse() as { code: string; message: string; details?: unknown };
      return res.status(exception.getStatus()).json({ statusCode: exception.getStatus(), ...body });
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const r = exception.getResponse();
      const message = typeof r === 'string' ? r : ((r as { message?: string }).message ?? exception.message);
      return res.status(status).json({ statusCode: status, code: `http.${status}`, message });
    }
    const prismaCode = (exception as { code?: string })?.code;
    if (prismaCode === 'P2002') {
      return res.status(409).json({ statusCode: 409, code: 'conflict.unique', message: 'Cette valeur existe déjà' });
    }
    if (prismaCode === 'P2025') {
      return res.status(404).json({ statusCode: 404, code: 'not_found', message: 'Ressource introuvable' });
    }
    // Contrainte CHECK PostgreSQL (SQLSTATE 23514) : donnée invalide, pas une panne du serveur.
    if ((exception as { meta?: { driverAdapterError?: { cause?: { originalCode?: string } } } })?.meta?.driverAdapterError?.cause?.originalCode === '23514') {
      return res.status(422).json({ statusCode: 422, code: 'constraint.check', message: 'Valeur refusée par une contrainte de cohérence' });
    }
    this.logger.error({ msg: 'Unhandled error', method: req.method, url: req.url, err: exception instanceof Error ? exception.stack : exception });
    return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: 500, code: 'internal', message: 'Erreur interne' });
  }
}
