import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { contactSchema, type Locale } from '@novavox/shared';
import type { z } from 'zod';
import { Lang, MarketCode, Public } from '../../common/request-context';
import { ApiZodBody, ZBody } from '../../common/zod';
import { NotFound } from '../../common/errors';
import { PricingService } from '../pricing/pricing.service';
import { MailService } from '../mail/mail.service';
import { ContentService } from './content.service';
import { PrismaService } from '../../database';

@ApiTags('content')
@Public()
@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService, private readonly pricing: PricingService, private readonly mail: MailService, private readonly prisma: PrismaService) {}

  @Get('home')
  async home(@Lang() locale: Locale, @MarketCode() market?: string) {
    return this.content.home(await this.pricing.context(market, locale));
  }

  @Get('announcements')
  announcements(@Lang() locale: Locale) {
    return this.content.announcements(locale);
  }

  @Get('collections')
  collections(@Lang() locale: Locale) {
    return this.content.collections(locale);
  }

  @Get('trust')
  async trust(@Lang() locale: Locale, @MarketCode() market?: string) {
    return this.content.trust(await this.pricing.context(market, locale));
  }

  @Get('pages/:slug')
  async page(@Param('slug') slug: string, @Lang() locale: Locale) {
    const p = await this.content.page(slug, locale);
    if (!p) throw NotFound('page');
    return p;
  }

  @Get('articles')
  articles(@Lang() locale: Locale, @Query('page') page?: string) {
    return this.content.articles(Math.min(1000, Math.max(1, Math.trunc(Number(page)) || 1)), locale);
  }

  @Get('articles/:slug')
  async article(@Param('slug') slug: string, @Lang() locale: Locale) {
    const a = await this.content.article(slug, locale);
    if (!a) throw NotFound('article');
    return a;
  }

  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(202)
  @Post('contact')
  @ApiZodBody(contactSchema)
  async contact(@ZBody(contactSchema) body: z.infer<typeof contactSchema>, @Lang() locale: Locale) {
    const to = await this.prisma.setting.findUnique({ where: { key: 'support.contact' } });
    const email = (to?.value as { email?: string } | null)?.email;
    if (email) await this.mail.send(email, 'contact', locale, body);
    return { ok: true, delivered: !!email };
  }
}
