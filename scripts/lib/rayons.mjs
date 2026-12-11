// Arborescence des rayons beauté et jeux vidéo, partagée par les scripts d’import.
// ── Rayons : [code, code parent, nom fr, nom es] ─────────────────────────────
const NEW_CATEGORIES = [
  ['beauty-body', 'beauty', 'Soin du corps', 'Cuidado del cuerpo'],
  ['beauty-sun', 'beauty', 'Solaire', 'Solares'],
  ['beauty-men', 'beauty', 'Soin homme', 'Cuidado para hombre'],
  ['beauty-tools', 'beauty', 'Accessoires beauté', 'Accesorios de belleza'],
  ['beauty-wellness', 'beauty', 'Bien-être & compléments', 'Bienestar y complementos'],
  ['video-game-titles', 'video-games', 'Jeux d’occasion', 'Juegos de segunda mano'],
];

// Rayon source « R > C » → [code, parent, fr, es]. Une entrée sans nom range directement dans un rayon existant.
export const BEAUTY = {};
const group = (R, parent, list) => {
  for (const [C, code, fr, es] of list) BEAUTY[`${R} > ${C}`] = fr ? [code, parent, fr, es] : [code];
};
group('Parfum', 'beauty-fragrance', [
  ['Parfum femme', 'perfume-women', 'Parfum femme', 'Perfume de mujer'],
  ['Parfum homme', 'perfume-men', 'Parfum homme', 'Perfume de hombre'],
  ['Parfum mixte', 'perfume-unisex', 'Parfum mixte', 'Perfume unisex'],
  ['Parfum enfant', 'perfume-kids', 'Parfum enfant', 'Perfume infantil'],
  ['Coffrets parfum', 'perfume-sets', 'Coffrets parfum', 'Estuches de perfume'],
  ['Parfums cheveux', 'perfume-hair', 'Parfums cheveux', 'Perfumes para el cabello'],
  ['Corps parfumé & bain', 'perfume-body', 'Corps parfumé & bain', 'Cuerpo perfumado y baño'],
  ['Bougies & maison', 'perfume-home', 'Bougies & parfums d’intérieur', 'Velas y aromas del hogar'],
]);
group('Maquillage', 'beauty-makeup', [
  ['Teint', 'makeup-face', 'Teint', 'Rostro'],
  ['Yeux & sourcils', 'makeup-eyes', 'Yeux & sourcils', 'Ojos y cejas'],
  ['Lèvres', 'makeup-lips', 'Lèvres', 'Labios'],
  ['Palettes & coffrets', 'makeup-palettes', 'Palettes & coffrets', 'Paletas y estuches'],
  ['Pinceaux & accessoires', 'makeup-brushes', 'Pinceaux maquillage', 'Brochas de maquillaje'],
  ['Ongles', 'beauty-nails'],
]);
group('Soin visage', 'beauty-skin', [
  ['Hydratants visage', 'face-moisturizers', 'Hydratants visage', 'Hidratantes faciales'],
  ['Anti-âge', 'face-antiaging', 'Anti-âge', 'Antiedad'],
  ['Sérums & huiles', 'face-serums', 'Sérums & huiles', 'Sérums y aceites'],
  ['Nettoyants & démaquillants', 'face-cleansers', 'Nettoyants & démaquillants', 'Limpiadores y desmaquillantes'],
  ['Masques & gommages', 'face-masks', 'Masques & gommages visage', 'Mascarillas y exfoliantes'],
  ['Contour des yeux', 'face-eyes', 'Contour des yeux', 'Contorno de ojos'],
  ['Coffrets soin', 'face-sets', 'Coffrets soin', 'Estuches de cuidado'],
  ['Soin des lèvres', 'face-lips', 'Soin des lèvres', 'Cuidado de labios'],
  ['Purifiants & matifiants', 'face-purifying', 'Purifiants & matifiants', 'Purificantes y matificantes'],
]);
group('Soin corps', 'beauty-body', [
  ['Douche & bain', 'body-shower', 'Douche & bain', 'Ducha y baño'],
  ['Hydratants corps', 'body-moisturizers', 'Hydratants corps', 'Hidratantes corporales'],
  ['Mains & pieds', 'body-hands-feet', 'Mains & pieds', 'Manos y pies'],
  ['Gommages corps', 'body-scrubs', 'Gommages corps', 'Exfoliantes corporales'],
  ['Déodorants', 'body-deodorants', 'Déodorants', 'Desodorantes'],
  ['Minceur & fermeté', 'body-firming', 'Minceur & fermeté', 'Reductores y reafirmantes'],
]);
group('Cheveux', 'beauty-hair', [
  ['Shampoings', 'hair-shampoo', 'Shampoings', 'Champús'],
  ['Après-shampoings & masques', 'hair-masks', 'Après-shampoings & masques', 'Acondicionadores y mascarillas'],
  ['Coiffants', 'hair-styling', 'Coiffants', 'Fijación y peinado'],
  ['Huiles cheveux', 'hair-oils', 'Huiles cheveux', 'Aceites capilares'],
  ['Compléments cheveux', 'beauty-wellness'],
]);
group('Solaire', 'beauty-sun', [['Solaires & après-soleil', 'beauty-sun']]);
group('Soin homme', 'beauty-men', [
  ['Visage homme', 'men-face', 'Visage homme', 'Rostro hombre'],
  ['Corps homme', 'men-body', 'Corps homme', 'Cuerpo hombre'],
  ['Barbe & rasage', 'men-beard', 'Barbe & rasage', 'Barba y afeitado'],
]);
group('Accessoires', 'beauty-tools', [
  ['Cheveux', 'tools-hair-acc', 'Accessoires cheveux', 'Accesorios para el cabello'],
  ['Pinceaux & maquillage', 'makeup-brushes', 'Pinceaux maquillage', 'Brochas de maquillaje'],
  ['Yeux & sourcils', 'tools-eyes', 'Accessoires yeux & sourcils', 'Accesorios de ojos y cejas'],
  ['Ongles', 'tools-nails', 'Accessoires ongles', 'Accesorios de uñas'],
  ['Visage & autres', 'tools-face', 'Accessoires visage', 'Accesorios faciales'],
  ['Corps & bain', 'tools-body', 'Accessoires corps & bain', 'Accesorios de baño'],
  ['Trousses & voyage', 'tools-pouches', 'Trousses & voyage', 'Neceseres y viaje'],
  ['Maison & bougies', 'perfume-home', 'Bougies & parfums d’intérieur', 'Velas y aromas del hogar'],
]);
group('Bien-être', 'beauty-wellness', [['Compléments alimentaires', 'beauty-wellness']]);
// « Pinceaux maquillage » et « Bougies » sont partagés par deux rayons source : un seul parent chacun.
const PARENT = { 'makeup-brushes': 'beauty-makeup', 'perfume-home': 'beauty-fragrance' };

// Console source → [code, nom affiché]
export const PLATFORMS = {
  'Playstation 5': ['games-ps5', 'PS5'],
  'Playstation 4': ['games-ps4', 'PS4'],
  'Playstation 3': ['games-ps3', 'PS3'],
  'Playstation 2': ['games-ps-classic', 'PS2'],
  'Playstation One': ['games-ps-classic', 'PlayStation'],
  'Playstation Portable': ['games-psp-vita', 'PSP'],
  'Playstation Vita': ['games-psp-vita', 'PS Vita'],
  'XBOX séries X': ['games-xbox-series', 'Xbox Series X'],
  'Xbox One': ['games-xbox-one', 'Xbox One'],
  'Xbox 360': ['games-xbox-360', 'Xbox 360'],
  'Switch 2': ['games-switch-2', 'Switch 2'],
  Switch: ['games-switch', 'Switch'],
  'Wii U': ['games-wii', 'Wii U'],
  Wii: ['games-wii', 'Wii'],
  '3DS': ['games-ds', '3DS'],
  DS: ['games-ds', 'DS'],
};
const GAME_AISLES = [
  ['games-ps5', 'Jeux PS5', 'Juegos PS5'], ['games-ps4', 'Jeux PS4', 'Juegos PS4'], ['games-ps3', 'Jeux PS3', 'Juegos PS3'],
  ['games-switch-2', 'Jeux Switch 2', 'Juegos Switch 2'], ['games-switch', 'Jeux Switch', 'Juegos Switch'],
  ['games-xbox-series', 'Jeux Xbox Series X', 'Juegos Xbox Series X'], ['games-xbox-one', 'Jeux Xbox One', 'Juegos Xbox One'], ['games-xbox-360', 'Jeux Xbox 360', 'Juegos Xbox 360'],
  ['games-wii', 'Jeux Wii & Wii U', 'Juegos Wii y Wii U'], ['games-ds', 'Jeux DS & 3DS', 'Juegos DS y 3DS'],
  ['games-psp-vita', 'Jeux PSP & PS Vita', 'Juegos PSP y PS Vita'], ['games-ps-classic', 'Jeux PS1 & PS2', 'Juegos PS1 y PS2'],
  ['games-other', 'Rétro & autres', 'Retro y otros'],
];

export const wanted = new Map(NEW_CATEGORIES.map(([code, parent, fr, es]) => [code, { code, parent, fr, es }]));
for (const entry of Object.values(BEAUTY)) {
  const [code, parent, fr, es] = entry;
  if (fr) wanted.set(code, { code, parent: PARENT[code] ?? parent, fr, es });
}
for (const [code, fr, es] of GAME_AISLES) wanted.set(code, { code, parent: 'video-game-titles', fr, es });

/** Corrige les rangements de la source que le nom du produit contredit clairement. */
export function refineCategory(name, code) {
  const n = name.toLowerCase();
  if (/^coffret\b/.test(n)) {
    if (/^perfume-(women|men|unisex|body|kids)$/.test(code)) return 'perfume-sets';
    if (/^makeup-(face|eyes|lips)$/.test(code)) return 'makeup-palettes';
    if (/^(face-(?!sets)|body-|hair-|men-)|^beauty-(skin|body|sun)$/.test(code)) return 'face-sets';
    return code;
  }
  if (/^trousse\b/.test(n)) return code;
  if (/gel douche/.test(n) && /^(hair-|men-face)/.test(code)) return 'body-shower';
  if (/apr[èe]s[- ]rasage/.test(n) && code === 'perfume-body') return 'men-beard';
  if (/d[ée]odorant/.test(n) && /^(perfume-(women|men)|men-face)$/.test(code)) return 'body-deodorants';
  if (/^pinceau\b/.test(n) && code === 'beauty-makeup') return 'makeup-brushes';
  if (code === 'beauty-skin' && /\bbougie\b/.test(n)) return 'perfume-home';
  if (code === 'beauty-skin' && /solaire|auto-?bronzant/.test(n)) return 'beauty-sun';
  return code;
}
