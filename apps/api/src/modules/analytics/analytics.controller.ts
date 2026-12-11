import { Body, Controller, Delete, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentUser, Public, RequirePermissions, type AppRequest, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody, ZQuery } from '../../common/zod';
import { paginate } from '../../common/pagination';
import { AnalyticsService, trackSchema, type TrackInput } from './analytics.service';
import { AdminNotificationsService } from './admin-notifications.service';

const eventsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(120).optional(),
  type: z.enum(['PAGEVIEW', 'CLICK', 'LOGIN']).optional(),
  country: z.string().length(2).optional(),
  foreign: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
const summaryQuery = z.object({ from: z.coerce.date().default(() => new Date(Date.now() - 7 * 86_400_000)) });
const subscribeSchema = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(300), auth: z.string().max(100) }) });
const unsubscribeSchema = z.object({ endpoint: z.string().url().max(1000) });
const readSchema = z.object({ id: z.string().uuid().optional() });

/** Collecte publique des visites/clics (après consentement du visiteur). */
@ApiTags('analytics')
@Public()
@Controller('analytics')
export class TrackController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @HttpCode(202)
  @Post('track')
  @ApiZodBody(trackSchema)
  track(@ZBody(trackSchema) body: TrackInput, @Req() req: AppRequest) {
    return this.analytics.track(body, { ip: req.ip, userAgent: req.headers['user-agent'], cfCountry: req.headers['cf-ipcountry'] as string | undefined, userId: req.user?.id, email: req.user?.email });
  }
}

@ApiTags('admin · analytique')
@Controller('admin')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AnalyticsService, private readonly notices: AdminNotificationsService) {}

  @RequirePermissions('dashboard.read')
  @Get('analytics/summary')
  summary(@ZQuery(summaryQuery) q: z.infer<typeof summaryQuery>) {
    return this.analytics.summary(q.from);
  }

  @RequirePermissions('dashboard.read')
  @Get('analytics/events')
  async events(@ZQuery(eventsQuery) q: z.infer<typeof eventsQuery>) {
    const [rows, total] = await this.analytics.events(q);
    return paginate(rows, total, q.page, q.pageSize);
  }

  @RequirePermissions('dashboard.read')
  @Get('notifications')
  async list(@Query('unread') unread?: string) {
    const [items, unreadCount] = await Promise.all([this.notices.list(unread === 'true'), this.notices.unreadCount()]);
    return { items, unreadCount };
  }

  @RequirePermissions('dashboard.read')
  @HttpCode(200)
  @Post('notifications/read')
  @ApiZodBody(readSchema)
  read(@Body() body: unknown) {
    return this.notices.markRead(readSchema.parse(body ?? {}).id);
  }

  @RequirePermissions('dashboard.read')
  @Get('push/key')
  key() {
    return { publicKey: this.notices.publicKey() };
  }

  @RequirePermissions('dashboard.read')
  @HttpCode(200)
  @Post('push/subscribe')
  @ApiZodBody(subscribeSchema)
  subscribe(@ZBody(subscribeSchema) b: z.infer<typeof subscribeSchema>, @CurrentUser() u: AuthUser) {
    return this.notices.subscribe(u.id, { endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth });
  }

  @RequirePermissions('dashboard.read')
  @Delete('push/subscribe')
  @ApiZodBody(unsubscribeSchema)
  unsubscribe(@ZBody(unsubscribeSchema) b: z.infer<typeof unsubscribeSchema>) {
    return this.notices.unsubscribe(b.endpoint);
  }
}
