// Ajoute à la capture la liste complète des produits : sans elle, la vitrine en lecture seule ne connaît que
// la première page de chaque rayon, et la pagination comme la recherche ignorent le reste du catalogue.
//   snap["fr:#cards"]            → toutes les vignettes, dans l'ordre par défaut de l'API
//   snap["fr:#category:<slug>"]  → identifiants des produits du rayon (idem #collection:, #onSale:true)
export async function addFullLists(snap, API, locales) {
  const getJson = async (path) => {
    for (let attempt = 1; ; attempt++) {
      const r = await fetch(API + path, { headers: { accept: 'application/json' } });
      if (r.ok) return r.json();
      if (attempt >= 8) throw new Error(`${path} → ${r.status}`);
      await new Promise((s) => setTimeout(s, r.status === 429 ? 15_000 : 2000));
    }
  };
  const everyPage = async (query, locale) => {
    const items = [];
    for (let page = 1, last = 1; page <= last; page++) {
      const body = await getJson(`/products?${query}${query ? '&' : ''}page=${page}&pageSize=60&locale=${locale}`);
      items.push(...body.items);
      last = body.totalPages;
    }
    return items;
  };
  const sitemap = await getJson('/sitemap');
  for (const l of locales) {
    const cards = await everyPage('', l);
    snap[`${l}:#cards`] = cards;
    const scopes = [
      ...sitemap.categories.map((c) => ['category', c.slugs[l]]),
      ...sitemap.collections.map((c) => ['collection', c.slug]),
      ['onSale', 'true'],
    ].filter(([, v]) => v);
    for (const [key, value] of scopes) {
      snap[`${l}:#${key}:${value}`] = (await everyPage(`${key}=${encodeURIComponent(value)}`, l)).map((i) => i.id);
    }
    console.log(`${l} : ${cards.length} vignettes, ${scopes.length} listes`);
  }
}
