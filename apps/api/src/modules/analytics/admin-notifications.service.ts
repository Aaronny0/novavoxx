import { Global, Injectable, Logger, Module } from '@nestjs/common';
import * as webpushModule from 'web-push';
import { PrismaService, Prisma } from '../../database';
import { env } from '../../config/env';

// web-push est un module CommonJS : l'export par défaut diffère selon le chargeur (tsc, SWC, vitest).
const webpush: typeof webpushModule = (webpushModule as unknown as { default?: typeof webpushModule }).default ?? webpushModule;

export interface AdminNotice { type: string; title: string; body: string; link?: string; data?: Record<string, unknown> }

/** Alertes de l'équipe : enregistrées en base (cloche du back-office) puis poussées aux appareils abonnés (PWA). */
@Injectable()
export class AdminNotificationsService {
  private readonly logger = new Logger('AdminNotifications');
  private pushReady = false;

  constructor(private readonly prisma: PrismaService) {
    const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = env();
    if (pub && priv) {
      webpush.setVapidDetails(subject, pub, priv);
      this.pushReady = true;
    }
  }

  publicKey() {
    return env().VAPID_PUBLIC_KEY ?? null;
  }

  /** Ne lève jamais : une alerte ratée ne doit pas faire échouer un paiement ou une visite. */
  async notify(n: AdminNotice) {
    try {
      const row = await this.prisma.adminNotification.create({ data: { type: n.type, title: n.title, body: n.body, link: n.link, data: n.data as Prisma.InputJsonValue | undefined } });
      await this.push({ title: n.title, body: n.body, url: n.link ?? '/admin/notifications', tag: row.id });
      return row;
    } catch (e) {
      this.logger.error({ msg: 'notify failed', err: (e as Error).message });
      return null;
    }
  }

  private async push(payload: { title: string; body: string; url: string; tag: string }) {
    if (!this.pushReady) return;
    const staff = await this.prisma.user.findMany({ where: { isStaff: true, status: 'ACTIVE' }, select: { id: true } });
    const subs = await this.prisma.pushSubscription.findMany({ where: { userId: { in: staff.map((u) => u.id) } } });
    const message = JSON.stringify(payload);
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, message, { TTL: 86_400, urgency: 'high' });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) await this.prisma.pushSubscription.deleteMany({ where: { id: s.id } });
          else this.logger.warn({ msg: 'push failed', status });
        }
      }),
    );
  }

  list(unreadOnly: boolean, take = 50) {
    return this.prisma.adminNotification.findMany({ where: unreadOnly ? { readAt: null } : {}, orderBy: { createdAt: 'desc' }, take });
  }

  unreadCount() {
    return this.prisma.adminNotification.count({ where: { readAt: null } });
  }

  async markRead(id?: string) {
    const r = await this.prisma.adminNotification.updateMany({ where: { readAt: null, ...(id ? { id } : {}) }, data: { readAt: new Date() } });
    return { updated: r.count };
  }

  async subscribe(userId: string, sub: { endpoint: string; p256dh: string; auth: string }) {
    await this.prisma.pushSubscription.upsert({ where: { endpoint: sub.endpoint }, create: { userId, ...sub }, update: { userId, p256dh: sub.p256dh, auth: sub.auth } });
    return { ok: true };
  }

  async unsubscribe(endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { endpoint } });
    return { ok: true };
  }
}

@Global()
@Module({ providers: [AdminNotificationsService], exports: [AdminNotificationsService] })
export class AdminNotificationsModule {}
