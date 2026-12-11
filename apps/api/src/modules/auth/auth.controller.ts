import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import {
  changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema,
} from '@novavox/shared';
import { ApiZodBody, ZBody } from '../../common/zod';
import { CurrentUser, Public, type AppRequest, type AuthUser } from '../../common/request-context';
import { AuthService } from './auth.service';
import { AdminAccessService } from './admin-access.service';
import { env } from '../../config/env';
import { CART_COOKIE, REFRESH_COOKIE, clearAuthCookies, setAuthCookies } from './cookies';
import { CartService } from '../cart/cart.service';
import { WishlistService } from '../wishlist/wishlist.service';
import { AnalyticsService } from '../analytics/analytics.service';

const client = (req: AppRequest) => ({ ip: req.ip, userAgent: req.headers['user-agent'] });
const googleSchema = z.object({ credential: z.string().min(100).max(5000) });
const tokenSchema = z.object({ token: z.string().min(20).max(200) });
const adminCodeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/) });
const mergeSchema = z.object({ guestWishlist: z.array(z.string().uuid()).max(200).optional() });

/** Limites strictes en production ; relâchées pour la suite d'intégration (nombreux comptes créés). */
const authLimit = (n: number) => (process.env.NODE_ENV === 'test' ? n * 100 : n);

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly carts: CartService, private readonly wishlist: WishlistService, private readonly adminAccess: AdminAccessService, private readonly analytics: AnalyticsService) {}

  private async logAccess(userId: string, req: AppRequest) {
    const me = await this.auth.me(userId);
    await this.analytics.recordLogin({ ip: req.ip, userAgent: req.headers['user-agent'], cfCountry: req.headers['cf-ipcountry'] as string | undefined, userId, email: (me as { email?: string }).email });
    return me;
  }

  @Public()
  @Throttle({ default: { limit: authLimit(5), ttl: 60_000 } })
  @Post('register')
  @ApiZodBody(registerSchema)
  async register(@ZBody(registerSchema) body: z.infer<typeof registerSchema>, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    const { userId, tokens } = await this.auth.register(body, client(req));
    setAuthCookies(res, tokens.access, tokens.refresh);
    await this.carts.mergeGuestCart(userId, req.cookies?.[CART_COOKIE], res);
    return this.logAccess(userId, req);
  }

  @Public()
  @Throttle({ default: { limit: authLimit(10), ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  @ApiZodBody(loginSchema)
  async login(@ZBody(loginSchema) body: z.infer<typeof loginSchema>, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    const { userId, tokens } = await this.auth.login(body, client(req));
    setAuthCookies(res, tokens.access, tokens.refresh);
    await this.carts.mergeGuestCart(userId, req.cookies?.[CART_COOKIE], res);
    return this.logAccess(userId, req);
  }

  /** Identifiant public à donner au bouton Google ; null tant que la connexion Google n'est pas configurée. */
  @Public()
  @Get('google/config')
  googleConfig() {
    return { clientId: env().GOOGLE_CLIENT_ID ?? null };
  }

  @Public()
  @Throttle({ default: { limit: authLimit(10), ttl: 60_000 } })
  @HttpCode(200)
  @Post('google')
  @ApiZodBody(googleSchema)
  async google(@ZBody(googleSchema) body: z.infer<typeof googleSchema>, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    const { userId, tokens } = await this.auth.google(body.credential, client(req));
    setAuthCookies(res, tokens.access, tokens.refresh);
    await this.carts.mergeGuestCart(userId, req.cookies?.[CART_COOKIE], res);
    return this.logAccess(userId, req);
  }

  @Public()
  @Throttle({ default: { limit: authLimit(30), ttl: 60_000 } })
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    try {
      const tokens = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], client(req));
      setAuthCookies(res, tokens.access, tokens.refresh);
      return { ok: true };
    } catch (e) {
      clearAuthCookies(res);
      throw e;
    }
  }

  @Public()
  @HttpCode(204)
  @Post('logout')
  async logout(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE], req.user?.sessionId);
    clearAuthCookies(res);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  /** Back-office : e-mail autorisé (ALLOWED_ADMIN_EMAILS) et code e-mail déjà vérifié pour cette session ? */
  @Get('admin-access')
  adminAccessStatus(@CurrentUser() user: AuthUser) {
    return this.adminAccess.status(user);
  }

  @Throttle({ default: { limit: authLimit(3), ttl: 60_000 } })
  @HttpCode(204)
  @Post('admin-code')
  requestAdminCode(@CurrentUser() user: AuthUser, @Req() req: AppRequest) {
    return this.adminAccess.requestCode(user, req.ip);
  }

  @Throttle({ default: { limit: authLimit(10), ttl: 60_000 } })
  @HttpCode(204)
  @Post('admin-code/verify')
  @ApiZodBody(adminCodeSchema)
  verifyAdminCode(@CurrentUser() user: AuthUser, @ZBody(adminCodeSchema) b: z.infer<typeof adminCodeSchema>, @Req() req: AppRequest) {
    return this.adminAccess.verifyCode(user, b.code, req.ip);
  }

  /** Fusionne les favoris conservés localement par un visiteur après connexion (sans doublons). */
  @HttpCode(200)
  @Post('merge')
  @ApiZodBody(mergeSchema)
  async merge(@CurrentUser() user: AuthUser, @ZBody(mergeSchema) body: z.infer<typeof mergeSchema>) {
    const added = await this.wishlist.mergeGuest(user.id, body.guestWishlist ?? []);
    return { wishlistAdded: added };
  }

  @Get('sessions')
  async sessions(@CurrentUser() user: AuthUser) {
    const list = await this.auth.listSessions(user.id);
    return list.map((s) => ({ ...s, current: s.id === user.sessionId }));
  }

  @HttpCode(204)
  @Delete('sessions/:id')
  revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.auth.revokeSession(user.id, id);
  }

  @HttpCode(204)
  @Delete('sessions')
  revokeOthers(@CurrentUser() user: AuthUser) {
    return this.auth.revokeOtherSessions(user.id, user.sessionId);
  }

  @Throttle({ default: { limit: authLimit(5), ttl: 60_000 } })
  @HttpCode(204)
  @Post('password')
  @ApiZodBody(changePasswordSchema)
  changePassword(@CurrentUser() user: AuthUser, @ZBody(changePasswordSchema) body: z.infer<typeof changePasswordSchema>) {
    return this.auth.changePassword(user.id, user.sessionId, body.currentPassword, body.newPassword);
  }

  @Public()
  @Throttle({ default: { limit: authLimit(3), ttl: 60_000 } })
  @HttpCode(202)
  @Post('password/forgot')
  @ApiZodBody(forgotPasswordSchema)
  async forgot(@ZBody(forgotPasswordSchema) body: z.infer<typeof forgotPasswordSchema>) {
    return { ok: true, ...(await this.auth.forgotPassword(body.email)) };
  }

  @Public()
  @Throttle({ default: { limit: authLimit(5), ttl: 60_000 } })
  @HttpCode(204)
  @Post('password/reset')
  @ApiZodBody(resetPasswordSchema)
  reset(@ZBody(resetPasswordSchema) body: z.infer<typeof resetPasswordSchema>) {
    return this.auth.resetPassword(body.email, body.code, body.newPassword);
  }

  @Public()
  @HttpCode(204)
  @Post('email/verify')
  @ApiZodBody(tokenSchema)
  verify(@ZBody(tokenSchema) body: z.infer<typeof tokenSchema>) {
    return this.auth.verifyEmail(body.token);
  }

  @Throttle({ default: { limit: authLimit(3), ttl: 60_000 } })
  @HttpCode(202)
  @Post('email/resend')
  async resend(@CurrentUser() user: AuthUser) {
    const me = await this.auth.me(user.id);
    if (!me.emailVerified) await this.auth.sendVerification(me.id, me.email, me.locale === 'es' ? 'es' : 'fr');
    return { ok: true };
  }

}
