import { createRequire } from 'node:module';
import { isIP } from 'node:net';

const require = createRequire(__filename);

interface GeoResult { country?: string; region?: string; city?: string }
let lookupFn: ((ip: string) => Promise<GeoResult | null>) | null | undefined;

/** Base GeoIP embarquée (hors ligne : l'IP des visiteurs n'est envoyée à aucun tiers). */
async function geoLookup(ip: string): Promise<GeoResult | null> {
  if (lookupFn === undefined) {
    try {
      lookupFn = (require('fast-geoip') as { lookup: (ip: string) => Promise<GeoResult | null> }).lookup;
    } catch {
      lookupFn = null;
    }
  }
  try {
    return lookupFn ? await lookupFn(ip) : null;
  } catch {
    return null;
  }
}

export function normalizeIp(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const ip = raw.replace(/^::ffff:/i, '').trim();
  return isIP(ip) ? ip : null;
}

const PRIVATE = /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80)/i;

export interface Geo { country: string | null; region: string | null; city: string | null }

/** Pays/région/ville d'une IP publique ; l'en-tête `cf-ipcountry` (Cloudflare) prime pour le pays s'il est présent. */
export async function geoFromIp(ip: string | null, cfCountry?: string): Promise<Geo> {
  const cf = /^[A-Z]{2}$/.test(cfCountry ?? '') && cfCountry !== 'XX' ? cfCountry! : null;
  if (!ip || PRIVATE.test(ip)) return { country: cf, region: null, city: null };
  const g = await geoLookup(ip);
  return { country: cf ?? g?.country ?? null, region: g?.region || null, city: g?.city || null };
}

export interface UaInfo { browser: string; os: string; device: string }

/** Analyse volontairement simple du User-Agent (navigateur, système, type d'appareil). */
export function parseUserAgent(ua: string | undefined): UaInfo {
  const s = ua ?? '';
  const ver = (m: RegExpMatchArray | null) => (m?.[1] ? ` ${m[1].split('.')[0]}` : '');
  let browser = 'Inconnu';
  if (/Edg(e|A|iOS)?\//.test(s)) browser = `Edge${ver(s.match(/Edg(?:e|A|iOS)?\/([\d.]+)/))}`;
  else if (/OPR\/|Opera/.test(s)) browser = `Opera${ver(s.match(/OPR\/([\d.]+)/))}`;
  else if (/SamsungBrowser\//.test(s)) browser = `Samsung Internet${ver(s.match(/SamsungBrowser\/([\d.]+)/))}`;
  else if (/(Firefox|FxiOS)\//.test(s)) browser = `Firefox${ver(s.match(/(?:Firefox|FxiOS)\/([\d.]+)/))}`;
  else if (/(Chrome|CriOS)\//.test(s)) browser = `Chrome${ver(s.match(/(?:Chrome|CriOS)\/([\d.]+)/))}`;
  else if (/Safari\//.test(s) && /Version\//.test(s)) browser = `Safari${ver(s.match(/Version\/([\d.]+)/))}`;
  else if (/bot|crawl|spider/i.test(s)) browser = 'Robot';
  let os = 'Inconnu';
  if (/Windows NT/.test(s)) os = 'Windows';
  else if (/Android/.test(s)) os = 'Android';
  else if (/iPhone|iPad|iPod/.test(s)) os = 'iOS';
  else if (/Mac OS X/.test(s)) os = 'macOS';
  else if (/Linux/.test(s)) os = 'Linux';
  const device = /iPad|Tablet/.test(s) ? 'Tablette' : /Mobi|Android|iPhone/.test(s) ? 'Mobile' : 'Ordinateur';
  return { browser, os, device };
}
