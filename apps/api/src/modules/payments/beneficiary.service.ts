import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService, Prisma } from '../../database';
import { AppError } from '../../common/errors';
import { AuditService } from '../audit/audit.service';

export const BENEFICIARY_KEY = 'payments.beneficiary';

/** Validation IBAN (longueur par pays non vérifiée : contrôle de format + clé modulo 97). */
export function isValidIban(raw: string): boolean {
  const iban = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const digits = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of digits) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

export const beneficiarySchema = z.object({
  holderName: z.string().trim().min(2).max(120),
  iban: z.string().trim().max(50).refine(isValidIban, 'IBAN invalide'),
  bic: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}([A-Z0-9]{3})?$/, 'BIC invalide').optional().or(z.literal('').transform(() => undefined)),
});
export type Beneficiary = z.infer<typeof beneficiarySchema>;

const mask = (iban: string) => `${iban.slice(0, 4)} •••• •••• ${iban.slice(-4)}`;

/**
 * Compte bénéficiaire des paiements (IBAN). Modifiable à chaud depuis l'administration ; lu par les prestataires
 * à chaque nouvelle tentative de paiement. Il n'est JAMAIS renvoyé à la boutique ni aux clients.
 */
@Injectable()
export class BeneficiaryService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /** Usage interne (prestataires de paiement). */
  async current(): Promise<Beneficiary | null> {
    const s = await this.prisma.setting.findUnique({ where: { key: BENEFICIARY_KEY } });
    const p = beneficiarySchema.safeParse(s?.value);
    return p.success ? p.data : null;
  }

  /** Vue admin : IBAN masqué par défaut. */
  async view(reveal: boolean) {
    const s = await this.prisma.setting.findUnique({ where: { key: BENEFICIARY_KEY } });
    const b = beneficiarySchema.safeParse(s?.value);
    if (!b.success) return { configured: false as const };
    const iban = b.data.iban.replace(/\s+/g, '').toUpperCase();
    return { configured: true as const, holderName: b.data.holderName, bic: b.data.bic ?? null, ibanMasked: mask(iban), iban: reveal ? iban : undefined, updatedAt: s!.updatedAt };
  }

  async update(input: Beneficiary, actorId: string, ip?: string) {
    const iban = input.iban.replace(/\s+/g, '').toUpperCase();
    if (!isValidIban(iban)) throw new AppError('beneficiary.iban_invalid', 'IBAN invalide', 422);
    const value = { holderName: input.holderName, iban, bic: input.bic } as Prisma.InputJsonValue;
    const previous = await this.current();
    await this.prisma.setting.upsert({ where: { key: BENEFICIARY_KEY }, create: { key: BENEFICIARY_KEY, value }, update: { value } });
    // Le journal ne conserve que la version masquée de l'ancien et du nouveau compte.
    await this.audit.log({ actorId, action: 'payments.beneficiary.update', entity: 'setting', entityId: BENEFICIARY_KEY, ip, metadata: { from: previous ? mask(previous.iban.replace(/\s+/g, '')) : null, to: mask(iban), holderName: input.holderName } });
    return this.view(false);
  }
}
