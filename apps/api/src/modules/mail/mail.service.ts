import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ROUTE_SEGMENTS, type Locale, type RouteKey } from '@novavox/shared';
import { env } from '../../config/env';

type Template = 'verify_email' | 'reset_password' | 'order_received' | 'order_confirmation' | 'order_status' | 'contact' | 'admin_code';
type Params = Record<string, unknown>;

const SUBJECTS: Record<Template, Record<Locale, string>> = {
  verify_email: { fr: 'Confirmez votre adresse email', es: 'Confirme su dirección de correo' },
  reset_password: { fr: 'Réinitialisation de votre mot de passe', es: 'Restablecimiento de su contraseña' },
  order_received: { fr: 'Nous avons bien reçu votre commande', es: 'Hemos recibido su pedido' },
  order_confirmation: { fr: 'Confirmation de votre commande', es: 'Confirmación de su pedido' },
  order_status: { fr: 'Mise à jour de votre commande', es: 'Actualización de su pedido' },
  contact: { fr: 'Nouveau message de contact', es: 'Nuevo mensaje de contacto' },
  admin_code: { fr: 'Votre code d’accès à l’administration NOVAVOX', es: 'Su código de acceso a la administración de NOVAVOX' },
};

const BODIES: Record<Template, Record<Locale, (p: Params) => string>> = {
  verify_email: {
    fr: (p) => `Bonjour,\n\nConfirmez votre adresse email en ouvrant ce lien :\n${p.url}\n\nSi vous n’avez pas créé de compte NOVAVOX, ignorez ce message.`,
    es: (p) => `Hola:\n\nConfirme su dirección de correo abriendo este enlace:\n${p.url}\n\nSi no ha creado una cuenta NOVAVOX, ignore este mensaje.`,
  },
  reset_password: {
    fr: (p) => `Bonjour,\n\nVotre code pour changer de mot de passe :\n\n${p.code}\n\nIl est valable ${p.minutes} minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.`,
    es: (p) => `Hola:\n\nSu código para cambiar la contraseña:\n\n${p.code}\n\nEs válido durante ${p.minutes} minutos. Si no ha solicitado este cambio, ignore este mensaje.`,
  },
  order_received: {
    fr: (p) => `Merci pour votre commande ${p.orderNumber}.\n\nSuivez-la ici :\n${p.url}`,
    es: (p) => `Gracias por su pedido ${p.orderNumber}.\n\nSígalo aquí:\n${p.url}`,
  },
  order_confirmation: {
    fr: (p) => `Le paiement de votre commande ${p.orderNumber} est confirmé. Nous la préparons.`,
    es: (p) => `El pago de su pedido ${p.orderNumber} está confirmado. Lo estamos preparando.`,
  },
  order_status: {
    fr: (p) => `Votre commande ${p.orderNumber} est passée au statut : ${p.status}.`,
    es: (p) => `Su pedido ${p.orderNumber} ha pasado al estado: ${p.status}.`,
  },
  contact: {
    fr: (p) => `Message de ${p.firstName} ${p.lastName} <${p.email}>, tél. ${p.phone} :\n\n${p.message}`,
    es: (p) => `Mensaje de ${p.firstName} ${p.lastName} <${p.email}>, tel. ${p.phone}:\n\n${p.message}`,
  },
  admin_code: {
    fr: (p) => `Votre code d’accès à l’administration NOVAVOX :\n\n${p.code}\n\nIl est valable ${p.minutes} minutes. Si vous n’avez pas demandé ce code, quelqu’un connaît peut-être votre mot de passe : changez-le.`,
    es: (p) => `Su código de acceso a la administración de NOVAVOX:\n\n${p.code}\n\nEs válido durante ${p.minutes} minutos. Si no ha solicitado este código, alguien podría conocer su contraseña: cámbiela.`,
  },
};

export function renderMail(template: Template, locale: Locale, params: Params) {
  return { subject: SUBJECTS[template][locale], text: BODIES[template][locale](params) };
}

/** Envoi d'e-mails : transport « log » (développement, écrit dans les logs) ou « smtp » (nodemailer). */
@Injectable()
export class MailService {
  private readonly logger = new Logger('Mail');
  private transporter?: Transporter;

  async send(to: string, template: Template, locale: Locale, params: Params) {
    const { subject, text } = renderMail(template, locale, params);
    const e = env();
    if (e.MAIL_TRANSPORT === 'log') {
      this.logger.log({ msg: 'email (transport log)', to, template, locale, subject, params });
      return;
    }
    this.transporter ??= createTransport({ host: e.SMTP_HOST, port: e.SMTP_PORT, secure: e.SMTP_SECURE, auth: { user: e.SMTP_USER, pass: e.SMTP_PASSWORD } });
    await this.transporter.sendMail({ from: e.MAIL_FROM, to, subject, text });
    this.logger.log({ msg: 'email envoyé (smtp)', to, template });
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
