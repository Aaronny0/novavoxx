import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createPublicKey, randomInt, type webcrypto } from 'node:crypto';
import type { LoginInput, RegisterInput, SessionUser, Locale } from '@novavox/shared';
import { PrismaService } from '../../database';
import { AppError, Unauthorized } from '../../common/errors';
import { randomToken, safeEqual, sha256 } from '../../common/crypto';
import { env } from '../../config/env';
import { MailService } from '../mail/mail.service';
import { AuditService } from '../audit/audit.service';

const ARGON = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
/** Hash factice pour égaliser le temps de réponse quand l'email n'existe pas (anti-énumération). */
let dummyHash: string | null = null;

const RESET_CODE_MINUTES = 10;
const RESET_CODE_ATTEMPTS = 5;

interface GoogleClaims { email?: string; email_verified?: boolean; given_name?: string; family_name?: string; name?: string }
type GoogleKey = webcrypto.JsonWebKey & { kid: string };

export interface IssuedTokens { access: string; refresh: string }
interface ClientInfo { ip?: string; userAgent?: string }

@Injectable()
export class AuthService {
  /** Essais ratés par code de réinitialisation. */
  private readonly resetFailures = new Map<string, number>();
  private googleKeys: GoogleKey[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  async register(input: RegisterInput, client: ClientInfo) {
    const exists = await this.prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (exists) throw new AppError('auth.email_taken', 'Un compte existe déjà avec cet email', HttpStatus.CONFLICT);
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash: await argon2.hash(input.password, ARGON),
        firstName: input.firstName,
        lastName: input.lastName,
        locale: input.locale,
        // Pas de vérification par e-mail : l'adresse est considérée comme acquise.
        emailVerifiedAt: new Date(),
        marketingOptIn: input.marketingOptIn,
        wishlists: { create: { name: input.locale === 'es' ? 'Mis favoritos' : 'Mes favoris', isDefault: true } },
      },
    });
    return { userId: user.id, tokens: await this.issue(user.id, user.email, user.isStaff, client) };
  }

  async login(input: LoginInput, client: ClientInfo) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    dummyHash ??= await argon2.hash('novavox-dummy-password', ARGON);
    const ok = await argon2.verify(user?.passwordHash ?? dummyHash, input.password).catch(() => false);
    if (!user || !ok || !user.passwordHash) throw new AppError('auth.invalid_credentials', 'Email ou mot de passe incorrect', HttpStatus.UNAUTHORIZED);
    if (user.status !== 'ACTIVE') throw new AppError('auth.account_disabled', 'Compte désactivé', HttpStatus.FORBIDDEN);
    if (user.isStaff) await this.audit.log({ actorId: user.id, action: 'admin.login', entity: 'user', entityId: user.id, ip: client.ip });
    return { userId: user.id, tokens: await this.issue(user.id, user.email, user.isStaff, client) };
  }

  /** Rotation du jeton de rafraîchissement : chaque utilisation l'invalide et en émet un nouveau. */
  async refresh(refreshToken: string | undefined, client: ClientInfo): Promise<IssuedTokens> {
    if (!refreshToken) throw Unauthorized('auth.no_refresh');
    const session = await this.prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) }, include: { user: true } });
    if (!session || session.revokedAt || session.expiresAt < new Date() || session.user.status !== 'ACTIVE') {
      if (session && session.revokedAt) {
        // Réutilisation d'un jeton déjà tourné : possible vol, on révoque toutes les sessions.
        await this.prisma.session.updateMany({ where: { userId: session.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      throw Unauthorized('auth.refresh_invalid');
    }
    const refresh = randomToken();
    await this.prisma.session.update({
      where: { id: session.id },
      data: { tokenHash: sha256(refresh), lastUsedAt: new Date(), ip: client.ip, userAgent: client.userAgent?.slice(0, 300) },
    });
    return { refresh, access: await this.sign(session.user.id, session.user.email, session.user.isStaff, session.id) };
  }

  async logout(refreshToken: string | undefined, sessionId?: string) {
    if (sessionId) await this.prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (refreshToken) await this.prisma.session.updateMany({ where: { tokenHash: sha256(refreshToken), revokedAt: null }, data: { revokedAt: new Date() } });
  }

  listSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ip: true, createdAt: true, lastUsedAt: true },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const r = await this.prisma.session.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (r.count === 0) throw new AppError('session.not_found', 'Session introuvable', HttpStatus.NOT_FOUND);
  }

  async revokeOtherSessions(userId: string, currentSessionId: string) {
    await this.prisma.session.updateMany({ where: { userId, revokedAt: null, id: { not: currentSessionId } }, data: { revokedAt: new Date() } });
  }

  async changePassword(userId: string, sessionId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.passwordHash || !(await argon2.verify(user.passwordHash, current))) {
      throw new AppError('auth.invalid_password', 'Mot de passe actuel incorrect', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await argon2.hash(next, ARGON) } });
    await this.revokeOtherSessions(userId, sessionId);
  }

  /**
   * Envoie un code à 6 chiffres. Réponse identique que l'email existe ou non (anti-énumération).
   * En développement sans envoi d'e-mails (transport « log »), le code est renvoyé pour pouvoir montrer le parcours.
   */
  async forgotPassword(email: string): Promise<{ devCode?: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') return {};
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.userToken.deleteMany({ where: { userId: user.id, type: 'PASSWORD_RESET' } });
    await this.prisma.userToken.create({
      data: { userId: user.id, type: 'PASSWORD_RESET', tokenHash: sha256(`${user.id}:${code}`), expiresAt: new Date(Date.now() + RESET_CODE_MINUTES * 60_000) },
    });
    const locale = (user.locale === 'fr' ? 'fr' : 'es') as Locale;
    await this.mail.send(user.email, 'reset_password', locale, { code, minutes: RESET_CODE_MINUTES });
    return env().MAIL_TRANSPORT === 'log' && env().NODE_ENV === 'development' ? { devCode: code } : {};
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    const invalid = () => new AppError('auth.reset_code_invalid', 'Code incorrect ou expiré', HttpStatus.BAD_REQUEST);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const rec = user
      ? await this.prisma.userToken.findFirst({ where: { userId: user.id, type: 'PASSWORD_RESET', usedAt: null, expiresAt: { gt: new Date() } } })
      : null;
    if (!user || !rec) throw invalid();
    if (!safeEqual(sha256(`${user.id}:${code}`), rec.tokenHash)) {
      const failures = (this.resetFailures.get(rec.id) ?? 0) + 1;
      this.resetFailures.set(rec.id, failures);
      // Trop d'essais : le code est grillé, il faut en redemander un.
      if (failures >= RESET_CODE_ATTEMPTS) await this.prisma.userToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } });
      throw invalid();
    }
    this.resetFailures.delete(rec.id);
    await this.prisma.$transaction([
      this.prisma.userToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: rec.userId }, data: { passwordHash: await argon2.hash(newPassword, ARGON) } }),
      this.prisma.session.updateMany({ where: { userId: rec.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
  }

  /** Connexion Google : le jeton signé par Google est vérifié, puis le compte est retrouvé par e-mail ou créé. */
  async google(credential: string, client: ClientInfo) {
    const claims = await this.verifyGoogle(credential);
    const email = claims.email!.toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email } });
    user ??= await this.prisma.user.create({
      data: {
        email,
        firstName: claims.given_name ?? claims.name ?? email.split('@')[0]!,
        lastName: claims.family_name ?? '',
        locale: 'es',
        emailVerifiedAt: new Date(),
        wishlists: { create: { name: 'Mis favoritos', isDefault: true } },
      },
    });
    if (user.status !== 'ACTIVE') throw new AppError('auth.account_disabled', 'Compte désactivé', HttpStatus.FORBIDDEN);
    if (user.isStaff) await this.audit.log({ actorId: user.id, action: 'admin.login', entity: 'user', entityId: user.id, ip: client.ip });
    return { userId: user.id, tokens: await this.issue(user.id, user.email, user.isStaff, client) };
  }

  private async verifyGoogle(credential: string): Promise<GoogleClaims> {
    const clientId = env().GOOGLE_CLIENT_ID;
    if (!clientId) throw new AppError('auth.google_unavailable', 'Connexion Google non configurée', HttpStatus.SERVICE_UNAVAILABLE);
    const invalid = () => new AppError('auth.google_invalid', 'Connexion Google refusée', HttpStatus.UNAUTHORIZED);
    let kid: unknown;
    try {
      kid = JSON.parse(Buffer.from(credential.split('.')[0]!, 'base64url').toString()).kid;
    } catch {
      throw invalid();
    }
    // Les clés publiques de Google changent régulièrement : on ne les recharge que si la clé du jeton est inconnue.
    if (!this.googleKeys.some((k) => k.kid === kid)) {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/certs');
      if (!res.ok) throw invalid();
      this.googleKeys = ((await res.json()) as { keys: GoogleKey[] }).keys;
    }
    const jwk = this.googleKeys.find((k) => k.kid === kid);
    if (!jwk) throw invalid();
    const pem = createPublicKey({ key: jwk, format: 'jwk' }).export({ type: 'spki', format: 'pem' }).toString();
    const claims = await this.jwt
      .verifyAsync<GoogleClaims>(credential, { secret: pem, algorithms: ['RS256'], audience: clientId, issuer: ['https://accounts.google.com', 'accounts.google.com'] })
      .catch(() => { throw invalid(); });
    if (!claims.email || claims.email_verified !== true) throw invalid();
    return claims;
  }

  async sendVerification(userId: string, email: string, locale: Locale) {
    const token = randomToken();
    await this.prisma.userToken.create({
      data: { userId, type: 'EMAIL_VERIFICATION', tokenHash: sha256(token), expiresAt: new Date(Date.now() + 48 * 3_600_000) },
    });
    await this.mail.send(email, 'verify_email', locale, { url: this.mail.localizedLink(locale, 'verifyEmail', '', { token }) });
  }

  async verifyEmail(token: string) {
    const rec = await this.prisma.userToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!rec || rec.type !== 'EMAIL_VERIFICATION' || rec.usedAt || rec.expiresAt < new Date()) {
      throw new AppError('auth.token_invalid', 'Lien invalide ou expiré', HttpStatus.BAD_REQUEST);
    }
    await this.prisma.$transaction([
      this.prisma.userToken.update({ where: { id: rec.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: rec.userId }, data: { emailVerifiedAt: new Date() } }),
    ]);
  }

  async me(userId: string): Promise<SessionUser> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
    });
    if (!u || u.status !== 'ACTIVE') throw Unauthorized();
    return {
      id: u.id,
      email: u.email,
      firstName: u.firstName,
      lastName: u.lastName,
      locale: u.locale,
      emailVerified: !!u.emailVerifiedAt,
      isStaff: u.isStaff,
      permissions: u.isStaff ? [...new Set(u.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key)))] : [],
    };
  }

  private async issue(userId: string, email: string, isStaff: boolean, client: ClientInfo): Promise<IssuedTokens> {
    const refresh = randomToken();
    const session = await this.prisma.session.create({
      data: {
        userId,
        tokenHash: sha256(refresh),
        ip: client.ip,
        userAgent: client.userAgent?.slice(0, 300),
        expiresAt: new Date(Date.now() + env().REFRESH_TTL_DAYS * 86_400_000),
      },
    });
    return { refresh, access: await this.sign(userId, email, isStaff, session.id) };
  }

  private sign(sub: string, email: string, staff: boolean, sid: string) {
    return this.jwt.signAsync({ sub, email, staff, sid }, { secret: env().JWT_ACCESS_SECRET, expiresIn: env().JWT_ACCESS_TTL_SECONDS });
  }
}
