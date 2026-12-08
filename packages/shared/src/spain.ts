/**
 * Règles propres à l'Espagne, partagées par l'API (validation serveur) et la boutique (formulaires) :
 * provinces (code INE = deux premiers chiffres du code postal), identifiant fiscal (DNI, NIE, NIF de société)
 * et territoires hors du champ de l'IVA (Canaries, Ceuta, Melilla).
 */

/** Les 52 provinces, indexées par leur code INE (préfixe du code postal). */
export const ES_PROVINCES: ReadonlyArray<{ code: string; name: string }> = [
  { code: '01', name: 'Araba/Álava' },
  { code: '02', name: 'Albacete' },
  { code: '03', name: 'Alicante/Alacant' },
  { code: '04', name: 'Almería' },
  { code: '05', name: 'Ávila' },
  { code: '06', name: 'Badajoz' },
  { code: '07', name: 'Illes Balears' },
  { code: '08', name: 'Barcelona' },
  { code: '09', name: 'Burgos' },
  { code: '10', name: 'Cáceres' },
  { code: '11', name: 'Cádiz' },
  { code: '12', name: 'Castellón/Castelló' },
  { code: '13', name: 'Ciudad Real' },
  { code: '14', name: 'Córdoba' },
  { code: '15', name: 'A Coruña' },
  { code: '16', name: 'Cuenca' },
  { code: '17', name: 'Girona' },
  { code: '18', name: 'Granada' },
  { code: '19', name: 'Guadalajara' },
  { code: '20', name: 'Gipuzkoa' },
  { code: '21', name: 'Huelva' },
  { code: '22', name: 'Huesca' },
  { code: '23', name: 'Jaén' },
  { code: '24', name: 'León' },
  { code: '25', name: 'Lleida' },
  { code: '26', name: 'La Rioja' },
  { code: '27', name: 'Lugo' },
  { code: '28', name: 'Madrid' },
  { code: '29', name: 'Málaga' },
  { code: '30', name: 'Murcia' },
  { code: '31', name: 'Navarra' },
  { code: '32', name: 'Ourense' },
  { code: '33', name: 'Asturias' },
  { code: '34', name: 'Palencia' },
  { code: '35', name: 'Las Palmas' },
  { code: '36', name: 'Pontevedra' },
  { code: '37', name: 'Salamanca' },
  { code: '38', name: 'Santa Cruz de Tenerife' },
  { code: '39', name: 'Cantabria' },
  { code: '40', name: 'Segovia' },
  { code: '41', name: 'Sevilla' },
  { code: '42', name: 'Soria' },
  { code: '43', name: 'Tarragona' },
  { code: '44', name: 'Teruel' },
  { code: '45', name: 'Toledo' },
  { code: '46', name: 'Valencia/València' },
  { code: '47', name: 'Valladolid' },
  { code: '48', name: 'Bizkaia' },
  { code: '49', name: 'Zamora' },
  { code: '50', name: 'Zaragoza' },
  { code: '51', name: 'Ceuta' },
  { code: '52', name: 'Melilla' },
];

const PROVINCE_BY_CODE = new Map(ES_PROVINCES.map((p) => [p.code, p.name]));
const PROVINCE_NAMES = new Set(ES_PROVINCES.map((p) => p.name));

/** Code postal espagnol : 5 chiffres dont les deux premiers désignent une province existante. */
export function isSpanishPostalCode(postalCode: string | undefined | null): boolean {
  const pc = (postalCode ?? '').trim();
  return /^\d{5}$/.test(pc) && PROVINCE_BY_CODE.has(pc.slice(0, 2));
}

/** Province correspondant au code postal, ou null. */
export function provinceFromPostalCode(postalCode: string | undefined | null): string | null {
  const pc = (postalCode ?? '').trim();
  return /^\d{5}$/.test(pc) ? (PROVINCE_BY_CODE.get(pc.slice(0, 2)) ?? null) : null;
}

export function isSpanishProvince(name: string | undefined | null): boolean {
  return PROVINCE_NAMES.has((name ?? '').trim());
}

/**
 * Canaries (35, 38), Ceuta (51) et Melilla (52) : hors du territoire d'application de l'IVA
 * (IGIC aux Canaries, IPSI à Ceuta et Melilla), avec des formalités douanières pour les envois.
 */
export function isOutsideIvaTerritory(postalCode: string | undefined | null): boolean {
  return /^(35|38|51|52)\d{3}$/.test((postalCode ?? '').trim());
}

/** Met un identifiant fiscal au format canonique : majuscules, sans espace, point ni tiret. */
export function normalizeTaxId(value: string): string {
  return value.toUpperCase().replace(/[\s.\-]/g, '');
}

const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

/**
 * Identifiant fiscal espagnol valide (lettre ou chiffre de contrôle compris) :
 * DNI (8 chiffres + lettre), NIE (X/Y/Z + 7 chiffres + lettre), NIF de personne morale (lettre + 7 chiffres + contrôle).
 */
export function isSpanishTaxId(raw: string | undefined | null): boolean {
  const v = normalizeTaxId(raw ?? '');
  if (/^\d{8}[A-Z]$/.test(v)) return DNI_LETTERS[Number(v.slice(0, 8)) % 23] === v[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(v)) {
    const n = Number(String('XYZ'.indexOf(v[0]!)) + v.slice(1, 8));
    return DNI_LETTERS[n % 23] === v[8];
  }
  if (/^[KLM]\d{7}[A-Z]$/.test(v)) {
    // NIF spéciaux de personnes physiques (mineurs, non-résidents) : même lettre de contrôle que le DNI sur les 7 chiffres.
    return DNI_LETTERS[Number(v.slice(1, 8)) % 23] === v[8];
  }
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(v)) {
    const digits = v.slice(1, 8);
    let sum = 0;
    for (let i = 0; i < 7; i++) {
      const d = Number(digits[i]);
      if (i % 2 === 0) {
        const x = d * 2;
        sum += Math.floor(x / 10) + (x % 10);
      } else sum += d;
    }
    const control = (10 - (sum % 10)) % 10;
    const letter = 'JABCDEFGHI'[control]!;
    const last = v[8]!;
    // Selon le type d'entité, le contrôle est une lettre (P, Q, R, S, N, W), un chiffre (A, B, E, H) ou l'un des deux.
    if ('PQRSNW'.includes(v[0]!)) return last === letter;
    if ('ABEH'.includes(v[0]!)) return last === String(control);
    return last === letter || last === String(control);
  }
  return false;
}
