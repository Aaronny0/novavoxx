import { Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { paginationSchema } from '@novavox/shared';
import { CurrentUser, Public, type AuthUser } from '../../common/request-context';
import { ZQuery, ZBody, ApiZodBody } from '../../common/zod';
import { OrdersService } from './orders.service';
import { PaymentsService } from '../payments/payments.service';

const payAgainSchema = z.object({ paymentProvider: z.string().min(1).max(40) });

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService, private readonly payments: PaymentsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @ZQuery(paginationSchema) q: z.infer<typeof paginationSchema>) {
    return this.orders.listForUser(user.id, q.page, Math.min(q.pageSize, 50));
  }

  /** Consultation par le propriétaire (cookie) ou par un invité (en-tête X-Order-Token). */
  @Public()
  @Get(':number')
  get(@Param('number') number: string, @CurrentUser() user: AuthUser | undefined, @Headers('x-order-token') token?: string) {
    return this.orders.getAuthorized(number, user?.id, token);
  }

  @Public()
  @Get(':number/payment-status')
  async paymentStatus(@Param('number') number: string, @CurrentUser() user: AuthUser | undefined, @Headers('x-order-token') token?: string) {
    const order = await this.orders.getAuthorized(number, user?.id, token);
    return { orderStatus: order.status, payment: await this.payments.statusForOrder(order.id), reservationExpiresAt: order.reservationExpiresAt };
  }

  @Public()
  @Post(':number/pay')
  @ApiZodBody(payAgainSchema)
  async payAgain(@Param('number') number: string, @ZBody(payAgainSchema) body: z.infer<typeof payAgainSchema>, @CurrentUser() user: AuthUser | undefined, @Headers('x-order-token') token?: string) {
    const order = await this.orders.getAuthorized(number, user?.id, token);
    return this.payments.initiate(order.id, body.paymentProvider);
  }

  @HttpCode(204)
  @Post(':number/cancel')
  cancel(@Param('number') number: string, @CurrentUser() user: AuthUser) {
    return this.orders.cancelByCustomer(number, user.id);
  }
}
