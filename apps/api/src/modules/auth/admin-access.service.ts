import { HttpStatus, Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import type { Locale } from '@novavox/shared';
import { PrismaService } from '../../database';
import { AppError, Forbidden } from '../../common/errors';
import { safeEqual, sha256 } from '../../common/crypto';
import { env } from '../../config/env';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../../common/request-context';

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
/** Durée d'ouverture du back-office après vérification du code, pour la session courante. */
export const ADMIN_VERIFIED_HOURS = 12;

export const isAdminEmailAllowed = (email: string) => env().ALLOWED_ADMIN_EMAILS.includes(email.toLowerCase());
export const isAdminVerified = (verifiedAt: Date | null | undefined) =>
  !!verifiedAt && verifiedAt.getTime() > Date.now() - ADMIN_VERIFIED_HOURS * 3_600_000;

/** Second facteur du back-office : e-mail autorisé + code à usage unique envoyé par e-mail. */
@Injectable()
export class AdminAccessService {
  constructor(private readonly prisma: PrismaService, private readonly mail: MailService, private readonly audit: AuditService) {}

  async status(user: AuthUser) {
    const allowed = user.isStaff && isAdminEmailAllowed(user.email);
    const session = allowed ? await this.prisma.session.findUnique({ where: { id: user.sessionId }, select: { adminVerifiedAt: true } }) : null;
    return { allowed, verified: allowed && isAdminVerified(session?.adminVerifiedAt) };
  }

  async requestCode(user: AuthUser, ip?: string) {
    const u = await this.prisma.user.findUnique({ where: { id: user.id }, select: { email: true, status: true, isStaff: true, locale: true } });
    if (!u || u.status !== 'ACTIVE' || !u.isStaff || !isAdminEmailAllowed(u.email)) throw Forbidden('auth.admin_not_allowed');
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.session.update({
      where: { id: user.sessionId },
      data: { adminCodeHash: sha256(code), adminCodeExpiresAt: new Date(Date.now() + CODE_MINUTES * 60_000), adminCodeAttempts: 0 },
    });
    await this.mail.send(u.email, 'admin_code', (u.locale === 'es' ? 'es' : 'fr') as Locale, { code, minutes: CODE_MINUTES });
    await this.audit.log({ actorId: user.id, action: 'admin.code_sent', entity: 'user', entityId: user.id, ip });
  }

  async verifyCode(user: AuthUser, code: string, ip?: string) {
    if (!user.isStaff || !isAdminEmailAllowed(user.email)) throw Forbidden('auth.admin_not_allowed');
    const s = await this.prisma.session.findUnique({ where: { id: user.sessionId }, select: { adminCodeHash: true, adminCodeExpiresAt: true, adminCodeAttempts: true } });
    if (!s?.adminCodeHash || !s.adminCodeExpiresAt || s.adminCodeExpiresAt < new Date() || s.adminCodeAttempts >= MAX_ATTEMPTS) {
      throw new AppError('auth.admin_code_expired', 'Code expiré : demandez-en un nouveau', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (!safeEqual(sha256(code), s.adminCodeHash)) {
      await this.prisma.session.update({ where: { id: user.sessionId }, data: { adminCodeAttempts: { increment: 1 } } });
      await this.audit.log({ actorId: user.id, action: 'admin.code_failed', entity: 'user', entityId: user.id, ip });
      throw new AppError('auth.admin_code_invalid', 'Code incorrect', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await this.prisma.session.update({
      where: { id: user.sessionId },
      data: { adminVerifiedAt: new Date(), adminCodeHash: null, adminCodeExpiresAt: null, adminCodeAttempts: 0 },
    });
    await this.audit.log({ actorId: user.id, action: 'admin.code_verified', entity: 'user', entityId: user.id, ip });
  }
}
