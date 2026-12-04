import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { Locale } from '@novavox/shared';
import { CurrentUser, Lang, MarketCode, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody } from '../../common/zod';
import { PricingService } from '../pricing/pricing.service';
import { WishlistService } from './wishlist.service';

const nameSchema = z.object({ name: z.string().trim().min(1).max(60) });
const addSchema = z.object({ productId: z.string().uuid(), listId: z.string().uuid().optional() });
const moveSchema = z.object({ productId: z.string().uuid(), fromListId: z.string().uuid(), toListId: z.string().uuid() });

@ApiTags('wishlist')
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService, private readonly pricing: PricingService) {}

  @Get()
  async lists(@CurrentUser() u: AuthUser, @Lang() locale: Locale, @MarketCode() market?: string) {
    return this.wishlist.lists(u.id, await this.pricing.context(market, locale));
  }

  @Get('ids')
  ids(@CurrentUser() u: AuthUser) {
    return this.wishlist.productIds(u.id);
  }

  @Post('lists')
  @ApiZodBody(nameSchema)
  create(@CurrentUser() u: AuthUser, @ZBody(nameSchema) b: z.infer<typeof nameSchema>) {
    return this.wishlist.createList(u.id, b.name);
  }

  @Patch('lists/:id')
  @ApiZodBody(nameSchema)
  rename(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ZBody(nameSchema) b: z.infer<typeof nameSchema>) {
    return this.wishlist.renameList(u.id, id, b.name);
  }

  @HttpCode(204)
  @Delete('lists/:id')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.wishlist.deleteList(u.id, id);
  }

  @HttpCode(204)
  @Post('items')
  @ApiZodBody(addSchema)
  add(@CurrentUser() u: AuthUser, @ZBody(addSchema) b: z.infer<typeof addSchema>) {
    return this.wishlist.add(u.id, b.productId, b.listId);
  }

  @HttpCode(204)
  @Delete('items/:productId')
  removeItem(@CurrentUser() u: AuthUser, @Param('productId', ParseUUIDPipe) productId: string, @Query('listId') listId?: string) {
    return this.wishlist.remove(u.id, productId, listId && z.string().uuid().safeParse(listId).success ? listId : undefined);
  }

  @HttpCode(204)
  @Post('items/move')
  @ApiZodBody(moveSchema)
  move(@CurrentUser() u: AuthUser, @ZBody(moveSchema) b: z.infer<typeof moveSchema>) {
    return this.wishlist.move(u.id, b.productId, b.fromListId, b.toListId);
  }
}
