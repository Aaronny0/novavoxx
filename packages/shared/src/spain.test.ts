import { describe, expect, it } from 'vitest';
import { isOutsideIvaTerritory, isSpanishPostalCode, isSpanishTaxId, normalizeTaxId, provinceFromPostalCode } from './spain';

describe('isSpanishTaxId', () => {
  it('accepte un DNI avec la bonne lettre', () => {
    expect(isSpanishTaxId('12345678Z')).toBe(true);
    expect(isSpanishTaxId('12.345.678-z')).toBe(true);
  });
  it('refuse un DNI avec une mauvaise lettre', () => {
    expect(isSpanishTaxId('12345678A')).toBe(false);
  });
  it('accepte un NIE (X, Y, Z)', () => {
    expect(isSpanishTaxId('X1234567L')).toBe(true);
    expect(isSpanishTaxId('Y1234567X')).toBe(true);
    expect(isSpanishTaxId('X1234567A')).toBe(false);
  });
  it('accepte un NIF de société avec chiffre de contrôle', () => {
    expect(isSpanishTaxId('B12345674')).toBe(true);
    expect(isSpanishTaxId('B12345675')).toBe(false);
  });
  it('refuse les formats inconnus', () => {
    expect(isSpanishTaxId('')).toBe(false);
    expect(isSpanishTaxId('ABC')).toBe(false);
  });
  it('normalise', () => expect(normalizeTaxId(' x-1234567.l ')).toBe('X1234567L'));
});

describe('codes postaux', () => {
  it('reconnaît la province', () => {
    expect(provinceFromPostalCode('28001')).toBe('Madrid');
    expect(provinceFromPostalCode('08001')).toBe('Barcelona');
    expect(provinceFromPostalCode('99001')).toBeNull();
  });
  it('valide le format', () => {
    expect(isSpanishPostalCode('28001')).toBe(true);
    expect(isSpanishPostalCode('2800')).toBe(false);
    expect(isSpanishPostalCode('53001')).toBe(false);
  });
  it('repère Canaries, Ceuta et Melilla', () => {
    expect(isOutsideIvaTerritory('35001')).toBe(true);
    expect(isOutsideIvaTerritory('38001')).toBe(true);
    expect(isOutsideIvaTerritory('51001')).toBe(true);
    expect(isOutsideIvaTerritory('52001')).toBe(true);
    expect(isOutsideIvaTerritory('07001')).toBe(false);
  });
});
