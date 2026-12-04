import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { z } from 'zod';
import { cartItemSchema, cartPromoSchema, cartQuantitySchema, type Locale } from '@novavox/shared';
import { Lang, MarketCode, Public, type AppRequest } from '../../common/request-context';
import { ApiZodBody, ZBody } from '../../common/zod';
import { PricingService } from '../pricing/pricing.service';
import { CART_COOKIE } from '../auth/cookies';
import { CartService } from './cart.service';

@ApiTags('cart')
@Public()
@Controller('cart')
export class CartController {
  constructor(private readonly carts: CartService, private readonly pricing: PricingService) {}

  private owner(req: AppRequest) {
    return { userId: req.user?.id, token: (req.cookies as Record<string, string> | undefined)?.[CART_COOKIE] };
  }

  /** Relit le panier modifié par son identifiant (jamais de seconde création pour un invité). */
  private async respond(cartId: string, req: AppRequest, locale: Locale, market?: string) {
    const ctx = await this.pricing.context(market, locale);
    return this.carts.view(await this.carts.byId(cartId), ctx, req.user?.id);
  }

  @Get()
  async get(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response, @Lang() locale: Locale, @MarketCode() market?: string) {
    const ctx = await this.pricing.context(market, locale);
    const cart = await this.carts.find(this.owner(req));
    if (!cart) return null;
    return this.carts.view(cart, ctx, req.user?.id);
  }

  @Post('items')
  @ApiZodBody(cartItemSchema)
  async add(@ZBody(cartItemSchema) body: z.infer<typeof cartItemSchema>, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response, @Lang() locale: Locale, @MarketCode() market?: string) {
    const ctx = await this.pricing.context(market, locale);
    const cart = await this.carts.getOrCreate(this.owner(req), ctx, res);
    await this.carts.addItem(cart, body.variantId, body.quantity);
    return this.respond(cart.id, req, locale, market);
  }

  @Patch('items/:variantId')
  @ApiZodBody(cartQuantitySchema)
  async update(@Param('variantId', ParseUUIDPipe) variantId: string, @ZBody(cartQuantitySchema) body: z.infer<typeof cartQuantitySchema>, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response, @Lang() locale: Locale, @MarketCode() market?: string) {
    const ctx = await this.pricing.context(market, locale);
    const cart = await this.carts.getOrCreate(this.owner(req), ctx, res);
    await this.carts.setQuantity(cart, variantId, body.quantity);
    return this.respond(cart.id, req, locale, market);
  }

  @Delete('items/:variantId')
  async remove(@Param('variantId', ParseUUIDPipe) variantId: string, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response, @Lang() locale: Locale, @MarketCode() market?: string) {
    const ctx = await this.pricing.context(market, locale);
    const cart = await this.carts.getOrCreate(this.owner(req), ctx, res);
    await this.carts.setQuantity(cart, variantId, 0);
    return this.respond(cart.id, req, locale, market);
  }

  @Put('promotion')
  @ApiZodBody(cartPromoSchema)
  async promo(@ZBody(cartPromoSchema) body: z.infer<typeof cartPromoSchema>, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response, @Lang() locale: Locale, @MarketCode() market?: string) {
    const ctx = await this.pricing.context(market, locale);
    const cart = await this.carts.getOrCreate(this.owner(req), ctx, res);
    await this.carts.setPromotionCode(cart, body.code, ctx, req.user?.id);
    return this.respond(cart.id, req, locale, market);
  }

  @HttpCode(200)
  @Delete('promotion')
  async removePromo(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response, @Lang() locale: Locale, @MarketCode() market?: string) {
    const ctx = await this.pricing.context(market, locale);
    const cart = await this.carts.getOrCreate(this.owner(req), ctx, res);
    await this.carts.setPromotionCode(cart, null, ctx);
    return this.respond(cart.id, req, locale, market);
  }
}
