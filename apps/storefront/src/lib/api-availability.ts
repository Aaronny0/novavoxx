/** Vrai uniquement sur un déploiement Netlify ou Vercel construit sans API_INTERNAL_URL (valeur figée au build, voir next.config.ts). */
export const API_MISSING = process.env.NOVAVOX_API_MISSING === '1';
