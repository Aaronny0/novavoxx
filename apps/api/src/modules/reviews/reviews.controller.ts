import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { reviewSchema } from '@novavox/shared';
import { CurrentUser, Public, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody, ZQuery } from '../../common/zod';
import { ReviewsService } from './reviews.service';

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  sort: z.enum(['recent', 'rating_desc', 'rating_asc']).default('recent'),
  rating: z.coerce.number().int().min(1).max(5).optional(),
});
const reportSchema = z.object({ reason: z.string().trim().min(3).max(500) });

@ApiTags('reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public()
  @Get('product/:productId')
  list(@Param('productId', ParseUUIDPipe) productId: string, @ZQuery(listQuery) q: z.infer<typeof listQuery>) {
    return this.reviews.list(productId, q);
  }

  @Get('product/:productId/eligibility')
  eligibility(@CurrentUser() u: AuthUser, @Param('productId', ParseUUIDPipe) productId: string) {
    return this.reviews.canReview(u.id, productId);
  }

  @Get('mine')
  mine(@CurrentUser() u: AuthUser) {
    return this.reviews.mine(u.id);
  }

  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('product/:productId')
  @ApiZodBody(reviewSchema)
  create(@CurrentUser() u: AuthUser, @Param('productId', ParseUUIDPipe) productId: string, @ZBody(reviewSchema) b: z.infer<typeof reviewSchema>) {
    return this.reviews.create(u.id, productId, b);
  }

  @Patch(':id')
  @ApiZodBody(reviewSchema)
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ZBody(reviewSchema) b: z.infer<typeof reviewSchema>) {
    return this.reviews.update(u.id, id, b);
  }

  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @HttpCode(204)
  @Post(':id/report')
  @ApiZodBody(reportSchema)
  report(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ZBody(reportSchema) b: z.infer<typeof reportSchema>) {
    return this.reviews.report(u.id, id, b.reason);
  }
}
