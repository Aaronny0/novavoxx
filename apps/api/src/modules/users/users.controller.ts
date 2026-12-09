import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { addressSchema, profileSchema, paginationSchema, type Locale } from '@novavox/shared';
import { PrismaService } from '../../database';
import { CurrentUser, Lang, MarketCode, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody, ZQuery } from '../../common/zod';
import { NotFound } from '../../common/errors';
import { paginate } from '../../common/pagination';
import { ProductsService } from '../catalog/products.service';
import { PricingService } from '../pricing/pricing.service';
import { ReturnsService } from '../returns/returns.service';
import { OrdersService } from '../orders/orders.service';
import { WishlistService } from '../wishlist/wishlist.service';

const returnSchema = z.object({
  orderNumber: z.string().min(5).max(40),
  reason: z.string().trim().min(5).max(1000),
  lines: z.array(z.object({ orderLineId: z.string().uuid(), quantity: z.number().int().min(1).max(999) })).min(1).max(50),
});

@ApiTags('account')
@Controller('account')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly pricing: PricingService,
    private readonly returns: ReturnsService,
    private readonly orders: OrdersService,
    private readonly wishlist: WishlistService,
  ) {}

  @Get('dashboard')
  async dashboard(@CurrentUser() u: AuthUser, @Lang() locale: Locale, @MarketCode() market?: string) {
    const ctx = await this.pricing.context(market, locale);
    const [user, recent, unread, wishlistCount] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { firstName: true, lastName: true, email: true, emailVerifiedAt: true } }),
      this.orders.listForUser(u.id, 1, 3),
      this.prisma.notification.count({ where: { userId: u.id, readAt: null } }),
      this.prisma.wishlistItem.count({ where: { list: { userId: u.id } } }),
    ]);
    // Recommandations : produits des catégories récemment consultées ou achetées.
    const viewed = await this.prisma.productView.findMany({ where: { userId: u.id }, orderBy: { viewedAt: 'desc' }, take: 10, select: { product: { select: { categoryId: true, id: true } } } });
    const cats = [...new Set(viewed.map((v) => v.product.categoryId))];
    const recIds = cats.length
      ? (await this.prisma.product.findMany({ where: { status: 'PUBLISHED', categoryId: { in: cats }, id: { notIn: viewed.map((v) => v.product.id) } }, orderBy: { salesCount: 'desc' }, take: 8, select: { id: true } })).map((r) => r.id)
      : [];
    return { user, recentOrders: recent.items, unreadNotifications: unread, wishlistCount, recommendations: await this.products.cardsByIds(recIds, ctx) };
  }

  @Get('profile')
  profile(@CurrentUser() u: AuthUser) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: u.id }, select: { email: true, firstName: true, lastName: true, phone: true, countryCode: true, locale: true, marketingOptIn: true, emailVerifiedAt: true, createdAt: true } });
  }

  @Put('profile')
  @ApiZodBody(profileSchema)
  updateProfile(@CurrentUser() u: AuthUser, @ZBody(profileSchema) b: z.infer<typeof profileSchema>) {
    return this.prisma.user.update({ where: { id: u.id }, data: b, select: { firstName: true, lastName: true, phone: true, countryCode: true, locale: true, marketingOptIn: true } });
  }

  @Get('addresses')
  addresses(@CurrentUser() u: AuthUser) {
    return this.prisma.address.findMany({ where: { userId: u.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
  }

  @Post('addresses')
  @ApiZodBody(addressSchema)
  async addAddress(@CurrentUser() u: AuthUser, @ZBody(addressSchema) b: z.infer<typeof addressSchema>) {
    const count = await this.prisma.address.count({ where: { userId: u.id } });
    const isDefault = b.isDefault || count === 0;
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (isDefault) await tx.address.updateMany({ where: { userId: u.id }, data: { isDefault: false } });
        return tx.address.create({ data: { ...b, isDefault, userId: u.id } });
      });
    } catch (e) {
      // Double envoi : une requête concurrente vient de poser l'adresse par défaut (index unique partiel).
      if ((e as { code?: string }).code === 'P2002' && !b.isDefault) return this.prisma.address.create({ data: { ...b, isDefault: false, userId: u.id } });
      throw e;
    }
  }

  @Put('addresses/:id')
  @ApiZodBody(addressSchema)
  async updateAddress(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ZBody(addressSchema) b: z.infer<typeof addressSchema>) {
    const a = await this.prisma.address.findFirst({ where: { id, userId: u.id } });
    if (!a) throw NotFound('address');
    return this.prisma.$transaction(async (tx) => {
      if (b.isDefault) await tx.address.updateMany({ where: { userId: u.id }, data: { isDefault: false } });
      return tx.address.update({ where: { id }, data: b });
    });
  }

  @HttpCode(204)
  @Delete('addresses/:id')
  async deleteAddress(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.prisma.address.deleteMany({ where: { id, userId: u.id } });
    if (r.count === 0) throw NotFound('address');
  }

  @HttpCode(204)
  @Post('history/:productId')
  async recordView(@CurrentUser() u: AuthUser, @Param('productId', ParseUUIDPipe) productId: string) {
    const exists = await this.prisma.product.count({ where: { id: productId, status: 'PUBLISHED' } });
    if (!exists) return;
    await this.prisma.productView.upsert({ where: { userId_productId: { userId: u.id, productId } }, create: { userId: u.id, productId }, update: { viewedAt: new Date() } });
    await this.prisma.product.update({ where: { id: productId }, data: { viewCount: { increment: 1 } } });
  }

  @Get('history')
  async history(@CurrentUser() u: AuthUser, @Lang() locale: Locale, @MarketCode() market?: string) {
    const rows = await this.prisma.productView.findMany({ where: { userId: u.id }, orderBy: { viewedAt: 'desc' }, take: 48 });
    return this.products.cardsByIds(rows.map((r) => r.productId), await this.pricing.context(market, locale));
  }

  @HttpCode(204)
  @Delete('history')
  async clearHistory(@CurrentUser() u: AuthUser) {
    await this.prisma.productView.deleteMany({ where: { userId: u.id } });
  }

  @Get('notifications')
  async notifications(@CurrentUser() u: AuthUser, @ZQuery(paginationSchema) q: z.infer<typeof paginationSchema>) {
    const where = { userId: u.id };
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.notification.count({ where }),
    ]);
    return paginate(items, total, q.page, q.pageSize);
  }

  @HttpCode(204)
  @Patch('notifications/read')
  async readAll(@CurrentUser() u: AuthUser) {
    await this.prisma.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
  }

  @Get('returns')
  myReturns(@CurrentUser() u: AuthUser) {
    return this.returns.mine(u.id);
  }

  @Get('returns/policy')
  policy() {
    return this.returns.policy();
  }

  @Post('returns')
  @ApiZodBody(returnSchema)
  requestReturn(@CurrentUser() u: AuthUser, @ZBody(returnSchema) b: z.infer<typeof returnSchema>) {
    return this.returns.request(u.id, b.orderNumber, b.reason, b.lines);
  }
}
