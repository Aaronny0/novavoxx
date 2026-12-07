import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database';
import { Forbidden, Unauthorized } from '../../common/errors';
import { IS_PUBLIC, PERMS, type AppRequest } from '../../common/request-context';
import { ACCESS_COOKIE } from './cookies';
import { env } from '../../config/env';
import { isAdminEmailAllowed, isAdminVerified } from './admin-access.service';

interface AccessPayload { sub: string; sid: string; email: string; staff: boolean }

/**
 * Garde globale : résout l'utilisateur depuis le cookie d'accès, refuse les routes protégées
 * sans session, et vérifie les permissions administratives en base (révocation immédiate).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    const perms = this.reflector.getAllAndOverride<string[]>(PERMS, [ctx.getHandler(), ctx.getClass()]) ?? [];

    const token = (req.cookies as Record<string, string> | undefined)?.[ACCESS_COOKIE];
    if (token) {
      try {
        const p = await this.jwt.verifyAsync<AccessPayload>(token, { secret: env().JWT_ACCESS_SECRET });
        req.user = { id: p.sub, email: p.email, isStaff: p.staff, sessionId: p.sid, permissions: new Set() };
      } catch {
        req.user = undefined;
      }
    }

    if (isPublic && perms.length === 0) return true;
    if (!req.user) throw Unauthorized();

    if (perms.length > 0) {
      const session = await this.prisma.session.findUnique({ where: { id: req.user.sessionId }, select: { revokedAt: true, expiresAt: true, adminVerifiedAt: true } });
      if (!session || session.revokedAt || session.expiresAt < new Date()) throw Unauthorized('auth.session_revoked');
      const user = await this.prisma.user.findUnique({
        where: { id: req.user.id },
        select: { email: true, status: true, isStaff: true, roles: { select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } } } },
      });
      if (!user || user.status !== 'ACTIVE' || !user.isStaff) throw Forbidden();
      // Back-office : e-mail sur la liste ALLOWED_ADMIN_EMAILS, puis code e-mail vérifié pour cette session.
      if (!isAdminEmailAllowed(user.email)) throw Forbidden('auth.admin_not_allowed');
      if (!isAdminVerified(session.adminVerifiedAt)) throw Forbidden('auth.admin_code_required');
      const granted = new Set(user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key)));
      req.user.permissions = granted;
      if (!perms.every((p) => granted.has(p))) throw Forbidden('auth.missing_permission');
    }
    return true;
  }
}
