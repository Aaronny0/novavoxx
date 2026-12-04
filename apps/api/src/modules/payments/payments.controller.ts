import { Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { Public, type AppRequest } from '../../common/request-context';
import { ApiZodBody, ZBody } from '../../common/zod';
import { PaymentsService } from './payments.service';

const simulateSchema = z.object({ reference: z.string().min(5).max(100), outcome: z.enum(['SUCCEEDED', 'FAILED', 'CANCELLED']) });

@ApiTags('payments')
@Public()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('methods')
  methods() {
    return this.payments.available();
  }

  /** Point d'entrée des webhooks prestataires (authentifiés par signature, pas par cookie). */
  @SkipThrottle()
  @HttpCode(200)
  @Post('webhooks/:provider')
  webhook(@Param('provider') provider: string, @Req() req: AppRequest & { rawBody?: Buffer }) {
    return this.payments.handleWebhook(provider, req.rawBody, req.headers);
  }

  @Get('test/info')
  testInfo(@Query('ref') ref: string) {
    return this.payments.testPaymentInfo(String(ref ?? ''));
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('test/simulate')
  @ApiZodBody(simulateSchema)
  simulate(@ZBody(simulateSchema) body: z.infer<typeof simulateSchema>) {
    return this.payments.simulateTest(body.reference, body.outcome);
  }
}
