import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ROUTE_SEGMENTS, type Locale, type RouteKey } from '@novavox/shared';
import { env } from '../../config/env';

type Template = 'verify_email' | 'reset_password' | 'order_received' | 'order_confirmation' | 'order_status' | 'contact';

const SUBJECTS: Record<Template, Record<Locale, string>> = {
  verify_email: { fr: 'Confirmez votre adresse email', es: 'Confirme su dirección de correo' },
  reset_password: { fr: 'Réinitialisation de votre mot de passe', es: 'Restablecimiento de su contraseña' },
  order_received: { fr: 'Nous avons bien reçu votre commande', es: 'Hemos recibido su pedido' },
  order_confirmation: { fr: 'Confirmation de votre commande', es: 'Confirmación de su pedido' },
  order_status: { fr: 'Mise à jour de votre commande', es: 'Actualización de su pedido' },
  contact: { fr: 'Nouveau message de contact', es: 'Nuevo mensaje de contacto' },
};

/**
 * Envoi d'emails. Seul le transport "log" est implémenté (développement) : les emails sont écrits
 * dans les logs structurés. Un transport réel (SMTP / prestataire) doit être branché avant production.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger('Mail');

  async send(to: string, template: Template, locale: Locale, params: Record<string, unknown>) {
    const subject = SUBJECTS[template][locale];
    if (env().MAIL_TRANSPORT === 'log') {
      this.logger.log({ msg: 'email (transport log)', to, template, locale, subject, params });
    }
  }

  link(path: string) {
    return `${env().STOREFRONT_URL}${path}`;
  }

  /** Lien vers une page localisée de la boutique (segments d'URL traduits partagés avec le frontend). */
  localizedLink(locale: Locale, route: RouteKey, rest = '', query?: Record<string, string>) {
    const qs = query ? `?${new URLSearchParams(query).toString()}` : '';
    return this.link(`/${locale}/${ROUTE_SEGMENTS[route][locale]}${rest}${qs}`);
  }
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
