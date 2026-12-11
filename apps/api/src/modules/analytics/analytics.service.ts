import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService, Prisma } from '../../database';
import { AdminNotificationsService } from './admin-notifications.service';
import { geoFromIp, normalizeIp, parseUserAgent } from './client-info';

/** Pays autorisé : tout accès venant d'ailleurs déclenche une alerte admin. */
export const HOME_COUNTRY = 'ES';
/** Une même IP étrangère n'alerte qu'une fois par fenêtre (évite l'inondation par un robot). */
const ALERT_WINDOW_MS = 6 * 3_600_000;

export const trackSchema = z.object({
  /** Le navigateur n'envoie rien sans consentement ; l'API l'exige explicitement. */
  consent: z.literal(true),
  visitorId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/),
  events: z.array(z.object({
    type: z.enum(['PAGEVIEW', 'CLICK']),
    path: z.string().max(300),
    target: z.string().max(160).optional(),
    referrer: z.string().max(300).optional(),
  })).min(1).max(25),
});
export type TrackInput = z.infer<typeof trackSchema>;

export interface RequestInfo { ip?: string; userAgent?: string; cfCountry?: string; userId?: string; email?: string }

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService, private readonly notices: AdminNotificationsService) {}

  private async describe(info: RequestInfo) {
    const ip = normalizeIp(info.ip);
    const geo = await geoFromIp(ip, info.cfCountry);
    const ua = parseUserAgent(info.userAgent);
    return { ip, ...geo, ...ua, userAgent: info.userAgent?.slice(0, 300) ?? null, foreign: !!geo.country && geo.country !== HOME_COUNTRY };
  }

  async track(body: TrackInput, info: RequestInfo) {
    const d = await this.describe(info);
    await this.prisma.siteEvent.createMany({
      data: body.events.map((e) => ({
        type: e.type, visitorId: body.visitorId, userId: info.userId ?? null, email: info.email ?? null,
        ip: d.ip, country: d.country, region: d.region, city: d.city, browser: d.browser, os: d.os, device: d.device, userAgent: d.userAgent,
        path: e.path, referrer: e.referrer ?? null, target: e.target ?? null, foreign: d.foreign,
      })),
    });
    if (d.foreign) await this.alertForeign(d, info.email, body.events[0]?.path);
    return { ok: true };
  }

  /** Connexion / inscription : journal de sécurité (intérêt légitime), enregistré même sans consentement analytique. */
  async recordLogin(info: RequestInfo) {
    try {
      const d = await this.describe(info);
      await this.prisma.siteEvent.create({
        data: { type: 'LOGIN', userId: info.userId ?? null, email: info.email ?? null, ip: d.ip, country: d.country, region: d.region, city: d.city, browser: d.browser, os: d.os, device: d.device, userAgent: d.userAgent, foreign: d.foreign },
      });
      if (d.foreign) await this.alertForeign(d, info.email, '/connexion');
    } catch {
      /* ne jamais bloquer une connexion pour un échec de journalisation */
    }
  }

  private async alertForeign(d: Awaited<ReturnType<AnalyticsService['describe']>>, email: string | undefined, path: string | undefined) {
    const since = new Date(Date.now() - ALERT_WINDOW_MS);
    const recent = await this.prisma.adminNotification.findFirst({ where: { type: 'foreign_access', createdAt: { gte: since }, data: { path: ['ip'], equals: d.ip ?? '' } }, select: { id: true } });
    if (recent) return;
    const place = [d.city, d.region, d.country].filter(Boolean).join(', ');
    await this.notices.notify({
      type: 'foreign_access',
      title: `Accès hors Espagne : ${place || d.country}`,
      body: `IP ${d.ip ?? '?'} · ${d.browser} / ${d.os}${email ? ` · ${email}` : ''}${path ? ` · ${path}` : ''}`,
      link: '/admin/analytics?foreign=true',
      data: { ip: d.ip, country: d.country, city: d.city, email: email ?? null },
    });
  }

  async summary(from: Date) {
    const where: Prisma.SiteEventWhereInput = { createdAt: { gte: from } };
    const [pageviews, clicks, logins, foreign, visitors, byCountry, topPaths, byBrowser, byDevice] = await Promise.all([
      this.prisma.siteEvent.count({ where: { ...where, type: 'PAGEVIEW' } }),
      this.prisma.siteEvent.count({ where: { ...where, type: 'CLICK' } }),
      this.prisma.siteEvent.count({ where: { ...where, type: 'LOGIN' } }),
      this.prisma.siteEvent.count({ where: { ...where, foreign: true } }),
      this.prisma.siteEvent.findMany({ where: { ...where, visitorId: { not: null } }, distinct: ['visitorId'], select: { visitorId: true } }),
      this.prisma.siteEvent.groupBy({ by: ['country'], where, _count: { _all: true }, orderBy: { _count: { country: 'desc' } }, take: 15 }),
      this.prisma.siteEvent.groupBy({ by: ['path'], where: { ...where, type: 'PAGEVIEW' }, _count: { _all: true }, orderBy: { _count: { path: 'desc' } }, take: 10 }),
      this.prisma.siteEvent.groupBy({ by: ['browser'], where, _count: { _all: true }, orderBy: { _count: { browser: 'desc' } }, take: 8 }),
      this.prisma.siteEvent.groupBy({ by: ['device'], where, _count: { _all: true }, orderBy: { _count: { device: 'desc' } } }),
    ]);
    return {
      pageviews, clicks, logins, foreign, visitors: visitors.length, homeCountry: HOME_COUNTRY,
      byCountry: byCountry.map((r) => ({ country: r.country, count: r._count._all })),
      topPaths: topPaths.map((r) => ({ path: r.path, count: r._count._all })),
      byBrowser: byBrowser.map((r) => ({ browser: r.browser, count: r._count._all })),
      byDevice: byDevice.map((r) => ({ device: r.device, count: r._count._all })),
    };
  }

  events(q: { page: number; pageSize: number; q?: string; type?: string; foreign?: boolean; country?: string; from?: Date; to?: Date }) {
    const where: Prisma.SiteEventWhereInput = {
      ...(q.type ? { type: q.type as 'PAGEVIEW' | 'CLICK' | 'LOGIN' } : {}),
      ...(q.foreign ? { foreign: true } : {}),
      ...(q.country ? { country: q.country.toUpperCase() } : {}),
      ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
      ...(q.q ? { OR: [{ email: { contains: q.q, mode: 'insensitive' } }, { ip: { contains: q.q } }, { path: { contains: q.q, mode: 'insensitive' } }, { city: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    return Promise.all([
      this.prisma.siteEvent.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.siteEvent.count({ where }),
    ]);
  }
}
