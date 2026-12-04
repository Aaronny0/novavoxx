import { Controller, Get, Headers, Post, Query, Req } from '@nestjs/common';
import { ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { checkoutSchema, type CheckoutInput, type Locale } from '@novavox/shared';
import { Lang, MarketCode, Public, type AppRequest } from '../../common/request-context';
import { ApiZodBody, ZBody } from '../../common/zod';
import { AppError } from '../../common/errors';
import { CART_COOKIE } from '../auth/cookies';
import { CheckoutService } from './checkout.service';

@ApiTags('checkout')
@Public()
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  private owner(req: AppRequest) {
    return { userId: req.user?.id, token: (req.cookies as Record<string, string> | undefined)?.[CART_COOKIE] };
  }

  @Get('shipping-options')
  options(@Query('country') country: string, @Req() req: AppRequest, @Lang() locale: Locale, @MarketCode() market?: string) {
    const c = z.string().length(2).parse(country ?? '');
    return this.checkout.shippingOptions(this.owner(req), c, locale, market);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'UUID unique par tentative de commande' })
  @ApiZodBody(checkoutSchema)
  place(@ZBody(checkoutSchema) body: CheckoutInput, @Headers('idempotency-key') key: string | undefined, @Req() req: AppRequest, @MarketCode() market?: string) {
    if (!key || !z.string().uuid().safeParse(key).success) throw new AppError('checkout.idempotency_required', 'En-tête Idempotency-Key (UUID) requis', 400);
    if (req.user && req.user.email !== body.email) {
      // Un client connecté commande avec l'email de son compte.
      body = { ...body, email: req.user.email };
    }
    return this.checkout.placeOrder(body, this.owner(req), key, market);
  }
}
