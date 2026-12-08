import { Injectable } from '@nestjs/common';
import { Prisma, PrismaService, type Tx } from '../../database';
import { AppError, Conflict } from '../../common/errors';

type MovementType = 'RECEIPT' | 'ADJUSTMENT' | 'RESERVATION' | 'RELEASE' | 'SALE' | 'RETURN' | 'CORRECTION';

/**
 * Stocks par variante. Toutes les opérations sont des UPDATE conditionnels atomiques :
 * pas de lecture-puis-écriture, donc pas de survente en cas de concurrence.
 * Chaque mouvement est tracé dans stock_movements.
 *
 * Cycle d'une commande : RESERVATION (checkout) → SALE (paiement confirmé, une seule fois)
 *                       ou RELEASE (échec / expiration / annulation avant paiement).
 */
@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  private async movement(tx: Tx, variantId: string, type: MovementType, quantity: number, reference?: string, actorId?: string, note?: string) {
    await tx.stockMovement.create({ data: { variantId, type, quantity, reference, actorId, note } });
  }

  /** Vrai si la variante est suivie en stock (sinon : fabrication à la commande / expédition directe). */
  async isTracked(tx: Tx, variantId: string): Promise<boolean> {
    const v = await tx.productVariant.findUnique({ where: { id: variantId }, select: { fulfillmentMode: true, product: { select: { fulfillmentMode: true } }, inventory: { select: { variantId: true } } } });
    if (!v) return false;
    const mode = v.fulfillmentMode ?? v.product.fulfillmentMode;
    // Expédition fournisseur / fabrication : pas de stock à réserver, même si une ligne d'inventaire (vide) existe.
    // Même règle que availabilityOf() côté catalogue et panier, qui les affiche « sur commande ».
    if (mode === 'DROPSHIP' || mode === 'MADE_TO_ORDER') return false;
    return mode === 'STOCKED' || !!v.inventory;
  }

  async reserve(tx: Tx, variantId: string, qty: number, reference: string) {
    if (!(await this.isTracked(tx, variantId))) return;
    const n = await tx.$executeRaw(Prisma.sql`
      UPDATE inventories SET reserved = reserved + ${qty}, "updatedAt" = now()
      WHERE "variantId" = ${variantId}::uuid AND quantity - reserved >= ${qty}`);
    if (n !== 1) throw Conflict('stock.insufficient', 'Stock insuffisant', { variantId });
    await this.movement(tx, variantId, 'RESERVATION', -qty, reference);
  }

  async release(tx: Tx, variantId: string, qty: number, reference: string) {
    const n = await tx.$executeRaw(Prisma.sql`
      UPDATE inventories SET reserved = GREATEST(reserved - ${qty}, 0), "updatedAt" = now()
      WHERE "variantId" = ${variantId}::uuid`);
    if (n === 1) await this.movement(tx, variantId, 'RELEASE', qty, reference);
  }

  /** Transforme une réservation en vente (décrément définitif). */
  async commitSale(tx: Tx, variantId: string, qty: number, reference: string) {
    const n = await tx.$executeRaw(Prisma.sql`
      UPDATE inventories SET quantity = quantity - ${qty}, reserved = GREATEST(reserved - ${qty}, 0), "updatedAt" = now()
      WHERE "variantId" = ${variantId}::uuid AND quantity >= ${qty}`);
    if (n === 1) await this.movement(tx, variantId, 'SALE', -qty, reference);
  }

  async restock(tx: Tx, variantId: string, qty: number, reference: string, actorId?: string, note?: string) {
    const n = await tx.$executeRaw(Prisma.sql`UPDATE inventories SET quantity = quantity + ${qty}, "updatedAt" = now() WHERE "variantId" = ${variantId}::uuid`);
    if (n === 1) await this.movement(tx, variantId, 'RETURN', qty, reference, actorId, note);
  }

  /** Ajustement administratif (entrée, sortie, correction) ; refusé s'il passerait sous le réservé. */
  async adjust(variantId: string, delta: number, type: 'RECEIPT' | 'ADJUSTMENT' | 'CORRECTION', actorId: string, note?: string, reference?: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.inventory.upsert({ where: { variantId }, create: { variantId, quantity: 0 }, update: {} });
      const n = await tx.$executeRaw(Prisma.sql`
        UPDATE inventories SET quantity = quantity + ${delta}, "updatedAt" = now()
        WHERE "variantId" = ${variantId}::uuid AND quantity + ${delta} >= reserved AND quantity + ${delta} >= 0`);
      if (n !== 1) throw new AppError('stock.adjust_invalid', 'Ajustement impossible : le stock deviendrait inférieur aux quantités réservées', 409);
      await this.movement(tx, variantId, type, delta, reference, actorId, note);
      return tx.inventory.findUniqueOrThrow({ where: { variantId } });
    });
  }
}
