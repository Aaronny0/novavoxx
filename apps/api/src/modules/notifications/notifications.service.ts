import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService, Prisma, type Tx } from '../../database';

/** Notifications in-app : clé de message + paramètres, rendues dans la langue de l'utilisateur côté boutique. */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(userId: string | null | undefined, type: string, messageKey: string, params: Record<string, unknown>, link?: string, tx?: Tx) {
    if (!userId) return;
    await (tx ?? this.prisma).notification.create({ data: { userId, type, messageKey, params: params as Prisma.InputJsonValue, link } });
  }
}

@Global()
@Module({ providers: [NotificationsService], exports: [NotificationsService] })
export class NotificationsModule {}
