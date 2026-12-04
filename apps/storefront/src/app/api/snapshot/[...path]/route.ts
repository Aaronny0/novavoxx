import { NextResponse, type NextRequest } from 'next/server';
import { snapshotLookup } from '@/services/snapshot';

/**
 * Vitrine en lecture seule (déploiement sans API) : `/api/v1/*` est réécrit ici (voir next.config.ts).
 * Les lectures publiques viennent de la capture du catalogue ; session et écritures sont refusées proprement.
 */
const PRIVATE = /^\/(auth|account|wishlist|orders|reviews\/mine|checkout|payments)(\/|$)|^\/reviews\/product\/[^/]+\/eligibility$/;

const error = (status: number, code: string, message: string) => NextResponse.json({ code, message }, { status });

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const path = '/' + (await ctx.params).path.join('/');
  if (PRIVATE.test(path)) return error(401, 'auth.unauthenticated', 'Vitrine en lecture seule');
  const params = req.nextUrl.searchParams;
  const locale = params.get('locale') ?? req.headers.get('x-locale') ?? 'fr';
  const hit = await snapshotLookup(path, params, locale);
  return hit.found ? NextResponse.json(hit.body) : error(404, 'http.404', 'Not in snapshot');
}

const readOnly = () => error(403, 'read_only', 'Vitrine en lecture seule : cette action est désactivée en ligne.');
export const POST = readOnly;
export const PUT = readOnly;
export const PATCH = readOnly;
export const DELETE = readOnly;
