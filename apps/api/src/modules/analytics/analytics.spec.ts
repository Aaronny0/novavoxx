import { describe, expect, it } from 'vitest';
import { geoFromIp, normalizeIp, parseUserAgent } from './client-info';
import { isValidIban } from '../payments/beneficiary.service';

describe('IBAN', () => {
  it('accepte un IBAN valide, avec espaces et minuscules', () => {
    expect(isValidIban('ES91 2100 0418 4502 0005 1332')).toBe(true);
    expect(isValidIban('fr7630006000011234567890189')).toBe(true);
  });
  it('refuse une clé de contrôle fausse ou un format invalide', () => {
    expect(isValidIban('ES91 2100 0418 4502 0005 1333')).toBe(false);
    expect(isValidIban('1234')).toBe(false);
  });
});

describe('client-info', () => {
  it('normalise les IP et ignore les adresses privées pour la géolocalisation', async () => {
    expect(normalizeIp('::ffff:81.202.10.5')).toBe('81.202.10.5');
    expect(normalizeIp('pas-une-ip')).toBeNull();
    expect(await geoFromIp('192.168.1.10')).toEqual({ country: null, region: null, city: null });
  });
  it('le pays Cloudflare prime', async () => {
    expect((await geoFromIp('8.8.8.8', 'ES')).country).toBe('ES');
  });
  it('détecte navigateur, système et appareil', () => {
    const ua = parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0');
    expect(ua).toEqual({ browser: 'Edge 126', os: 'Windows', device: 'Ordinateur' });
    expect(parseUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36').device).toBe('Mobile');
  });
});
