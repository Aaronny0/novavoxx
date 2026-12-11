const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const DIR = __dirname;
const ROOT = path.resolve(DIR, "..");
const OUTPUT = path.join(DIR, "fiches_bs_agent3.csv");
const MAIN_OUTPUT = path.join(DIR, "fiches.csv");
const KNOWN_FILE = path.join(ROOT, "docs", "reprise", "asins_connus.txt");
const HTML_DIR = path.join(DIR, "html");
const IMAGE_DIR = path.join(DIR, "images");
const PROFILE_DIR = path.join(DIR, ".agent3-browser-profile");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const CAPTCHA_PAUSE_MS = 15 * 60 * 1000;
const FIELDS = [
  "asin", "categorie", "rang", "titre", "prix", "prix_barre", "note",
  "nb_avis", "repartition_etoiles", "vendeur", "expediteur",
  "disponibilite", "etat", "puces", "description", "caracteristiques",
  "variantes", "images_locales", "url", "statut", "erreur", "source",
];
const MAIN_FIELDS = FIELDS.filter((field) => field !== "source");
const TARGETS = [
  ["pets", 90, "productos para mascotas"],
  ["garden-sheds", 90, "casetas y cobertizos de jardín"],
  ["garden-decor", 90, "decoración de jardín"],
  ["outdoor-lighting", 90, "iluminación exterior jardín"],
  ["heating", 90, "calefactores y calefacción para el hogar"],
  ["air-conditioning", 90, "aire acondicionado y ventilación"],
  ["tools", 90, "herramientas de bricolaje"],
  ["site-equipment", 95, "material de obra y construcción"],
  ["workshop", 90, "bancos de trabajo y equipamiento de taller"],
  ["joinery", 91, "carpintería puertas ventanas"],
  ["smart-home", 91, "domótica hogar inteligente"],
  ["bathroom-plumbing", 90, "grifería y fontanería de baño"],
  ["kitchen-plumbing", 91, "grifería y fontanería de cocina"],
  ["electrical", 90, "material eléctrico enchufes interruptores"],
  ["paint-flooring", 90, "pintura y revestimientos de suelo"],
  ["outdoor-toys", 91, "juguetes de exterior columpios"],
  ["construction-toys", 90, "juguetes de construcción bloques"],
  ["board-games", 90, "juegos de mesa y juegos educativos"],
  ["dolls-plush", 90, "muñecas y peluches"],
  ["pretend-play", 90, "disfraces cocinitas juegos de imitación"],
  ["creative-play", 90, "manualidades infantiles plastilina"],
  ["bar-games", 90, "juegos de mesa para bares futbolín dardos"],
  ["baby-toys", 90, "juguetes para bebé estimulación"],
  ["strollers", 91, "cochecitos y sillas de paseo para bebé"],
];
const REVIEW_SELECTORS = [
  "#reviewsMedley", "#reviews", "#cm_cr-review_list", "#customerReviews",
  "#detailBullets_averageCustomerReviews", "#averageCustomerReviews",
  "#acrPopover", "#acrCustomerReviewLink", "[data-hook='review']",
  "[data-hook='cr-widget-FocalReviews']",
];
const REVIEW_LABEL =
  /opiniones?\s+de(?:\s+los)?\s+clientes?|valoraci[oó]n(?:\s+media)?(?:\s+de\s+los?\s+clientes?)?|(?:customer\s+)?reviews?|(?:customer\s+)?ratings?/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randomPause = () => sleep(1500 + Math.floor(Math.random() * 2001));

function csvCell(value) {
  const text = String(value ?? "");
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvLine(values) {
  return values.map(csvCell).join(";") + "\r\n";
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ";") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.replace(/\r$/, ""));
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    if (row.some((value) => value !== "")) rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0].map((header) => header.trim());
  return rows.slice(1).map((cells) =>
    Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""])),
  );
}

function readCsv(file) {
  if (!fs.existsSync(file)) return [];
  return parseCsv(fs.readFileSync(file, "utf8"));
}

function csvHeaders(file) {
  if (!fs.existsSync(file)) return [];
  const firstLine = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0];
  return firstLine.split(";").map((header) => header.trim());
}

function allFichesCsvs(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.name.startsWith(".")) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      allFichesCsvs(fullPath, found);
    } else if (/^fiches.*\.csv$/i.test(entry.name)) {
      found.push(fullPath);
    }
  }
  return found;
}

function readKnownAsins() {
  const asins = new Set();
  if (fs.existsSync(KNOWN_FILE)) {
    for (const match of fs.readFileSync(KNOWN_FILE, "utf8").matchAll(/\b[A-Z0-9]{10}\b/gi)) {
      asins.add(match[0].toUpperCase());
    }
  }
  return asins;
}

function outputRows() {
  return readCsv(OUTPUT).filter((row) => row.asin);
}

function prepareOutput() {
  if (!fs.existsSync(OUTPUT)) {
    fs.writeFileSync(OUTPUT, `\uFEFF${csvLine(FIELDS)}`, { flag: "wx" });
  } else if (fs.statSync(OUTPUT).size === 0) {
    fs.writeFileSync(OUTPUT, `\uFEFF${csvLine(FIELDS)}`);
  }
}

function appendOutput(record) {
  const fd = fs.openSync(OUTPUT, "a");
  try {
    fs.writeSync(fd, csvLine(FIELDS.map((field) => record[field] ?? "")), null, "utf8");
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function otherAgentAsins(ownAsins) {
  const asins = readKnownAsins();
  const paths = allFichesCsvs(ROOT).filter((file) => path.resolve(file) !== path.resolve(OUTPUT));
  let rowsRead = 0;
  for (const file of paths) {
    const rows = readCsv(file);
    rowsRead += rows.length;
    for (const row of rows) {
      const asin = (row.asin || "").trim().toUpperCase();
      if (asin) asins.add(asin);
    }
  }
  for (const asin of ownAsins) asins.add(asin);
  return { asins, paths, rowsRead };
}

function sleepForCaptcha() {
  return sleep(CAPTCHA_PAUSE_MS);
}

async function hasCaptcha(page) {
  const title = (await page.title().catch(() => "")).toLowerCase();
  const url = page.url().toLowerCase();
  const body = (await page.locator("body").innerText({ timeout: 3000 }).catch(() => "")).toLowerCase();
  return ["captcha", "robot check", "validatecaptcha", "sorry, we just need to make sure"]
    .some((marker) => title.includes(marker) || url.includes(marker) || body.includes(marker));
}

async function openPage(page, url) {
  let response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => null);
  const reject = page.locator("#sp-cc-rejectall-link").first();
  if (await reject.count().catch(() => 0) && await reject.isVisible().catch(() => false)) {
    await reject.click().catch(() => {});
    await page.waitForTimeout(500);
  }
  if (!(await hasCaptcha(page))) return response;
  console.error(`CAPTCHA détecté. Pause obligatoire de 15 minutes; aucun contournement.`);
  await sleepForCaptcha();
  response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => null);
  if (await hasCaptcha(page)) throw new Error("CAPTCHA toujours présent après la pause de 15 minutes.");
  return response;
}

async function setDeliveryPostalCode(page) {
  const delivery = page.locator("#nav-global-location-popover-link");
  if (!(await delivery.count().catch(() => 0))) return;
  if ((await delivery.innerText().catch(() => "")).includes("28001")) return;
  const reject = page.locator("#sp-cc-rejectall-link").first();
  if (await reject.count().catch(() => 0) && await reject.isVisible().catch(() => false)) {
    await reject.click().catch(() => {});
  }
  await page.waitForTimeout(1500);
  let postalInput = page.locator("#GLUXZipUpdateInput");
  if (!(await postalInput.isVisible().catch(() => false))) {
    await delivery.click({ force: true }).catch(() => {});
    await page.waitForTimeout(2500);
    await postalInput.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
  }
  if (!(await postalInput.isVisible().catch(() => false))) {
    throw new Error("Impossible d’ouvrir le sélecteur d’adresse Amazon.es.");
  }
  await postalInput.fill("28001");
  await page.locator("#GLUXZipUpdate").click();
  await page.locator("#GLUXZipConfirmationSection").waitFor({ state: "visible", timeout: 15000 });
  const confirmed = await page.locator("#GLUXZipConfirmationSection").innerText();
  if (!confirmed.includes("28001")) throw new Error("Amazon.es n’a pas confirmé le code postal 28001.");
  const done = page.getByRole("button", { name: /^(hecho|done)$/i }).last();
  if (await done.count().catch(() => 0) && await done.isVisible().catch(() => false)) {
    await done.click().catch(() => {});
  }
}

async function listCandidates(page, query, sort, pageNumber) {
  const url = new URL("https://www.amazon.es/s/");
  url.searchParams.set("k", query);
  if (sort) url.searchParams.set("s", sort);
  if (pageNumber > 1) url.searchParams.set("page", String(pageNumber));
  const response = await openPage(page, url.toString());
  if (response && response.status() >= 400) return [];
  await page.waitForTimeout(700);
  const cards = await page.locator('[data-component-type="s-search-result"][data-asin]').evaluateAll((elements) =>
    elements.map((element, index) => ({
      asin: (element.getAttribute("data-asin") || "").toUpperCase(),
      title: element.querySelector("h2")?.innerText.trim() || "",
      url: element.querySelector("h2 a")?.href || "",
      rank: index + 1,
    })),
  ).catch(() => []);
  return cards.filter((card) => /^[A-Z0-9]{10}$/.test(card.asin) && card.title);
}

function highResolutionUrl(url) {
  if (!url) return "";
  return url.replace(/\._[^./]+_(\.(?:jpe?g|png|webp))(?:\?.*)?$/i, "._AC_SL1500_$1");
}

async function galleryUrls(page) {
  const urls = new Set();
  const add = (url) => {
    if (url && /^https:\/\/m\.media-amazon\.com\/images\/I\//i.test(url)) {
      urls.add(highResolutionUrl(url));
    }
  };
  const readMain = async () => {
    const main = page.locator("#landingImage, #js-masrw-main-image").first();
    if (!(await main.count().catch(() => 0))) return;
    add(await main.getAttribute("data-old-hires").catch(() => ""));
    const dynamic = await main.getAttribute("data-a-dynamic-image").catch(() => "");
    if (dynamic) {
      try {
        const map = JSON.parse(dynamic);
        for (const url of Object.keys(map)) add(url);
      } catch {}
    }
    add(await main.getAttribute("src").catch(() => ""));
  };
  await readMain();
  const thumbs = page.locator("#altImages li.imageThumbnail:not(.videoThumbnail)");
  const count = Math.min(await thumbs.count().catch(() => 0), 20);
  for (let index = 0; index < count; index += 1) {
    const item = thumbs.nth(index);
    const image = item.locator("img").first();
    add(await image.getAttribute("data-old-hires").catch(() => ""));
    const dynamic = await image.getAttribute("data-a-dynamic-image").catch(() => "");
    if (dynamic) {
      try {
        for (const url of Object.keys(JSON.parse(dynamic))) add(url);
      } catch {}
    }
    add(await image.getAttribute("src").catch(() => ""));
    await item.click({ force: true, timeout: 2500 }).catch(() => {});
    await page.waitForTimeout(150);
    await readMain();
  }
  if (!urls.size) {
    const fallback = await page.locator('meta[property="og:image"]').getAttribute("content").catch(() => "");
    add(fallback);
  }
  return [...urls];
}

async function extractProduct(page, asin) {
  return page.evaluate((productAsin) => {
    const text = (selector) => document.querySelector(selector)?.innerText.trim() || "";
    const unique = (values) => [...new Set(values.map((value) => value.trim()).filter(Boolean))];
    const reviewLabel = /opiniones?\s+de(?:\s+los)?\s+clientes?|valoraci[oó]n(?:\s+media)?(?:\s+de\s+los?\s+clientes?)?|(?:customer\s+)?reviews?|(?:customer\s+)?ratings?/i;
    const price = text(
      "#corePrice_feature_div .a-offscreen, #corePriceDisplay_desktop_feature_div .a-offscreen, " +
      "#apex_desktop .apex-core-price-identifier .a-offscreen, #apex_desktop .apex-pricetopay-value .a-offscreen, " +
      "#actualPriceValue, #priceblock_ourprice, #priceblock_dealprice",
    );
    const struck = text(
      "#corePriceDisplay_desktop_feature_div .basisPrice .a-offscreen, #corePrice_feature_div .a-text-price .a-offscreen, " +
      "#apex_desktop .basisPrice .a-offscreen, #apex_desktop .a-text-price .a-offscreen, #priceblock_listprice",
    );
    const specifications = [];
    const seen = new Set();
    const selectors = [
      "#prodDetails table tr", "#technicalSpecifications_feature_div table tr",
      "#technicalSpecifications_section_1 tr", "#productDetails_techSpec_section_1 tr",
      "#productDetails_detailBullets_sections1 tr", "#productDetails_db_sections tr",
      "#detailBullets_feature_div li", "#masTechnicalDetails-btf > div",
    ].join(",");
    for (const row of document.querySelectorAll(selectors)) {
      const heading = row.querySelector("th, .a-text-bold");
      let value = row.querySelector("td");
      if (heading && !value) value = heading.nextElementSibling?.querySelector("span") || heading.nextElementSibling;
      let label = heading?.innerText.trim().replace(/:$/, "") || "";
      let content = value?.innerText.trim() || "";
      if (!content) {
        const parts = row.innerText.trim().split(/\s*:\s*/, 2);
        if (parts.length === 2) [label, content] = parts;
      }
      if (!label || !content || reviewLabel.test(label)) continue;
      const key = `${label}\u0000${content}`;
      if (!seen.has(key)) {
        specifications.push({ libelle: label, valeur: content });
        seen.add(key);
      }
    }
    let brand = text("#bylineInfo").replace(/^(?:brand|marca)\s*:\s*/i, "");
    brand = brand.replace(/^(?:visita la tienda de|visit the|shop the)\s*/i, "").replace(/\s+(?:store|tienda)$/i, "").trim();
    if (!brand) {
      const row = specifications.find((item) => /^(?:brand|marca)$/i.test(item.libelle));
      brand = row?.valeur || "";
    }
    if (brand && !specifications.some((item) => /^(?:brand|marca|marque affichée)$/i.test(item.libelle))) {
      specifications.push({ libelle: "Marque affichée", valeur: brand });
    }
    const bullets = unique([...document.querySelectorAll("#feature-bullets li, #mas-product-feature li")]
      .map((node) => node.innerText)
      .filter((value) => !reviewLabel.test(value)));
    const descriptions = unique([
      text("#productDescription"),
      text("#dpx-product-description_feature_div"),
      text("#mas-product-description"),
    ]);
    const variations = [];
    for (const selector of [
      "#variation_size_name", "#variation_color_name", "#variation_style_name",
      "#variation_pattern_name", "#variation_item_package_quantity", "#variation_material_name",
    ]) {
      for (const group of document.querySelectorAll(selector)) {
        const label = group.querySelector("label, .a-form-label, .a-row")?.innerText.trim() || group.id;
        const options = unique([...group.querySelectorAll("li[title], li[aria-label], option, .swatchAvailable, .swatchSelect")]
          .map((item) => item.getAttribute("title") || item.getAttribute("aria-label") || item.innerText));
        if (label || options.length) variations.push({ libelle: label, options, texte: group.innerText.trim() });
      }
    }
    const seller = text("#sellerProfileTriggerId, #sellerProfileTriggerId a");
    const fulfillment = text("#fulfillerInfoFeature_feature_div");
    const main = document.querySelector("#landingImage, #js-masrw-main-image");
    const images = [];
    if (main?.getAttribute("data-old-hires")) images.push(main.getAttribute("data-old-hires"));
    if (main?.getAttribute("data-a-dynamic-image")) {
      try {
        const map = JSON.parse(main.getAttribute("data-a-dynamic-image"));
        const best = Object.entries(map).sort((a, b) => b[1][0] * b[1][1] - a[1][0] * a[1][1])[0]?.[0];
        if (best) images.push(best);
      } catch {}
    }
    return {
      asin: productAsin,
      title: text("#productTitle, #mas-atf-product-title-revamp, #btAsinTitle"),
      price,
      struck,
      brand,
      bullets,
      description: descriptions.join("\n\n"),
      specifications,
      variations,
      seller,
      fulfillment,
      availability: text("#availability"),
      condition: text("#condition, #conditionDescription, #desktop_buybox #conditionDescription"),
      imageCount: images.length,
    };
  }, asin);
}

async function cleanHtml(page) {
  await page.evaluate((selectors) => {
    for (const selector of selectors) {
      for (const node of document.querySelectorAll(selector)) node.remove();
    }
    const label = /opiniones?\s+de(?:\s+los)?\s+clientes?|valoraci[oó]n(?:\s+media)?(?:\s+de\s+los?\s+clientes?)?|(?:customer\s+)?reviews?|(?:customer\s+)?ratings?/i;
    for (const row of document.querySelectorAll("tr, li")) {
      const heading = row.querySelector("th, .a-text-bold");
      const value = heading?.innerText.trim() || row.innerText.trim();
      if (label.test(value)) row.remove();
    }
    for (const script of document.querySelectorAll("script")) {
      if (/reviewsMedley|cm_cr-review_list|customerReviews|acrPopover/i.test(script.textContent || "")) {
        script.remove();
      }
    }
  }, REVIEW_SELECTORS);
  return page.content();
}

function imageExtension(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return ".jpg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ".png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return ".webp";
  throw new Error("Format d’image non reconnu.");
}

async function saveImages(page, asin, urls) {
  const directory = path.join(IMAGE_DIR, asin);
  if (fs.existsSync(directory)) throw new Error("Dossier d’images déjà existant; aucune donnée ne sera écrasée.");
  fs.mkdirSync(directory, { recursive: true });
  const saved = [];
  try {
    for (const url of urls) {
      const response = await page.request.get(url, { timeout: 20000 });
      if (!response.ok()) throw new Error(`Image HTTP ${response.status()}`);
      const body = await response.body();
      const extension = imageExtension(body);
      const destination = path.join(directory, `${saved.length + 1}${extension}`);
      fs.writeFileSync(destination, body, { flag: "wx" });
      saved.push(path.relative(DIR, destination));
    }
    return saved;
  } catch (error) {
    fs.rmSync(directory, { recursive: true, force: true });
    throw error;
  }
}

function isComplete(product) {
  const hasTechnicalSpecs = product.specifications.some(
    (item) => !/^(?:brand|marca|marque affichée)$/i.test(item.libelle),
  );
  return Boolean(
    product.title && product.price && product.brand && product.bullets.length &&
    hasTechnicalSpecs && product.imageCount,
  );
}

async function collectOne(page, category, candidate, sourceName, pageNumber) {
  const url = `https://www.amazon.es/dp/${candidate.asin}`;
  const response = await openPage(page, url);
  if (response && response.status() >= 400) return { reason: `HTTP ${response.status()}` };
  await page.waitForTimeout(700);
  if (await hasCaptcha(page)) throw new Error("CAPTCHA détecté après chargement de la fiche.");
  const product = await extractProduct(page, candidate.asin);
  if (!isComplete(product)) {
    return {
      reason: `Fiche incomplète (titre=${!!product.title}, prix=${!!product.price}, marque=${!!product.brand}, ` +
        `puces=${product.bullets.length}, caractéristiques=${product.specifications.length}, photos=${product.imageCount})`,
    };
  }
  if (!/€|EUR/i.test(product.price)) return { reason: "Prix Amazon.es non reconnu." };
  const htmlPath = path.join(HTML_DIR, `${candidate.asin}.html`);
  if (fs.existsSync(htmlPath)) return { reason: "HTML déjà présent; aucune donnée ne sera écrasée." };
  const urls = await galleryUrls(page);
  if (!urls.length) return { reason: "Aucune photo grand format disponible." };
  const localImages = await saveImages(page, candidate.asin, urls);
  let html;
  try {
    html = await cleanHtml(page);
    fs.mkdirSync(HTML_DIR, { recursive: true });
    fs.writeFileSync(htmlPath, html, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    fs.rmSync(path.join(IMAGE_DIR, candidate.asin), { recursive: true, force: true });
    fs.rmSync(htmlPath, { force: true });
    throw error;
  }
  const record = {
    asin: candidate.asin,
    categorie: category,
    rang: String((pageNumber - 1) * 50 + candidate.rank),
    titre: product.title,
    prix: product.price,
    prix_barre: product.struck,
    note: "",
    nb_avis: "",
    repartition_etoiles: "",
    vendeur: product.seller,
    expediteur: product.fulfillment,
    disponibilite: product.availability,
    etat: product.condition,
    puces: JSON.stringify(product.bullets),
    description: product.description,
    caracteristiques: JSON.stringify(product.specifications),
    variantes: JSON.stringify(product.variations),
    images_locales: JSON.stringify(localImages),
    url,
    statut: "ok",
    erreur: "",
    source: `${sourceName}_page_${pageNumber}`,
  };
  return { record };
}

function mergeIntoMain() {
  const agentRows = outputRows().filter((row) => row.statut === "ok");
  if (!agentRows.length) return { added: 0, skipped: 0 };
  if (!fs.existsSync(MAIN_OUTPUT)) {
    fs.writeFileSync(MAIN_OUTPUT, `\uFEFF${csvLine(MAIN_FIELDS)}`, { flag: "wx" });
  } else if (fs.statSync(MAIN_OUTPUT).size === 0) {
    fs.writeFileSync(MAIN_OUTPUT, `\uFEFF${csvLine(MAIN_FIELDS)}`);
  }
  const headers = csvHeaders(MAIN_OUTPUT);
  const mainRows = readCsv(MAIN_OUTPUT);
  const existing = new Set(mainRows.map((row) => (row.asin || "").toUpperCase()).filter(Boolean));
  const outputFd = fs.openSync(MAIN_OUTPUT, "a");
  let added = 0;
  let skipped = 0;
  try {
    for (const row of agentRows) {
      const asin = (row.asin || "").toUpperCase();
      if (!asin || existing.has(asin)) {
        skipped += 1;
        continue;
      }
      fs.writeSync(outputFd, csvLine(headers.map((field) => row[field] ?? "")));
      existing.add(asin);
      added += 1;
    }
    fs.fsyncSync(outputFd);
  } finally {
    fs.closeSync(outputFd);
  }
  return { added, skipped };
}

async function main() {
  const testMode = process.argv.includes("--test");
  if (!testMode) prepareOutput();
  const rows = outputRows();
  const ownAsins = new Set(rows.map((row) => (row.asin || "").toUpperCase()).filter(Boolean));
  const ownByCategory = new Map();
  for (const row of rows) {
    if (!ownByCategory.has(row.categorie)) ownByCategory.set(row.categorie, []);
    ownByCategory.get(row.categorie).push(row);
  }
  const context = await chromium.launchPersistentContext(PROFILE_DIR, {
    executablePath: EDGE,
    headless: true,
    locale: "es-ES",
    viewport: { width: 1365, height: 900 },
  });
  const page = await context.newPage();
  let stopReason = "";
  try {
    await openPage(page, "https://www.amazon.es/dp/B007ZY4D0W");
    await setDeliveryPostalCode(page);

    if (testMode) {
      for (const asin of ["B073YM3BDD", "B007ZY4D0W"]) {
        await openPage(page, `https://www.amazon.es/dp/${asin}`);
        const product = await extractProduct(page, asin);
        const images = await galleryUrls(page);
        await cleanHtml(page);
        const noReviewWidgets = await page.evaluate((selectors) =>
          selectors.every((selector) => document.querySelectorAll(selector).length === 0),
        REVIEW_SELECTORS);
        if (!product.title || !product.price || !product.brand || !product.bullets.length || !images.length || !noReviewWidgets) {
          throw new Error(`Test produit ${asin} incomplet ou contenant des avis clients.`);
        }
        console.log(
          `Test ${asin}: titre/prix/marque/puces/photos détectés; ` +
          `${product.specifications.length} caractéristiques; ${images.length} photos haute résolution.`,
        );
      }
    } else for (const [category, target, query] of TARGETS) {
      const currentRows = ownByCategory.get(category) || [];
      let valid = currentRows.filter((row) => row.statut === "ok").length;
      const other = otherAgentAsins(ownAsins);
      console.log(
        `\n${category}: relecture de ${other.paths.length} fichiers fiches*.csv (${other.rowsRead} lignes), ` +
        `cible ${target}, déjà valides ${valid}.`,
      );
      if (valid >= target) continue;

      const categorySeen = new Set(currentRows.map((row) => (row.asin || "").toUpperCase()));
      const sources = [
        ["los_mas_vendidos", "popularity-rank"],
        ["novedades", "date-desc-rank"],
        ["plan", ""],
      ];
      let exhausted = true;
      for (const [sourceName, sort] of sources) {
        if (valid >= target) break;
        let emptyPages = 0;
        for (let pageNumber = 1; pageNumber <= 10 && valid < target; pageNumber += 1) {
          let candidates;
          try {
            candidates = await listCandidates(page, query, sort, pageNumber);
          } catch (error) {
            stopReason = error.message;
            throw error;
          }
          if (!candidates.length) {
            emptyPages += 1;
            if (emptyPages >= 2) break;
            continue;
          }
          emptyPages = 0;
          console.log(`${category} / ${sourceName} page ${pageNumber}: ${candidates.length} produits visibles.`);
          for (const candidate of candidates) {
            if (valid >= target) break;
            const asin = candidate.asin.toUpperCase();
            if (categorySeen.has(asin) || other.asins.has(asin)) continue;
            categorySeen.add(asin);
            try {
              const result = await collectOne(page, category, candidate, sourceName, pageNumber);
              if (!result.record) {
                console.log(`  ${asin}: ignoré — ${result.reason}`);
                continue;
              }
              appendOutput(result.record);
              ownAsins.add(asin);
              other.asins.add(asin);
              currentRows.push(result.record);
              ownByCategory.set(category, currentRows);
              valid += 1;
              console.log(`  ${asin}: ${valid}/${target} — ${result.record.titre}`);
            } catch (error) {
              if (/CAPTCHA/i.test(error.message)) throw error;
              console.log(`  ${asin}: ignoré — ${error.message}`);
            }
            await randomPause();
          }
          await randomPause();
        }
        if (valid < target) exhausted = exhausted && true;
      }
      if (valid < target && exhausted) {
        console.log(`${category}: épuisée — ${valid}/${target}; les sources consultées n’ont fourni aucun autre produit admissible.`);
      }
    }
  } catch (error) {
    stopReason = stopReason || error.message;
    console.error(`Collecte interrompue sans contournement: ${stopReason}`);
  } finally {
    await context.close().catch(() => {});
    fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  }
  if (testMode) return;
  const merged = mergeIntoMain();
  const finalRows = outputRows();
  const counts = new Map();
  for (const row of finalRows) counts.set(row.categorie, (counts.get(row.categorie) || 0) + (row.statut === "ok" ? 1 : 0));
  console.log(`\nCSV agent3: ${finalRows.length} lignes valides. Fusion dans fiches.csv: ${merged.added} ajoutées, ${merged.skipped} doublons ignorés.`);
  for (const [category, target] of TARGETS) console.log(`${category}: ${counts.get(category) || 0}/${target}`);
  if (stopReason) process.exitCode = 2;
}

main().catch((error) => {
  console.error(error);
  fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  process.exitCode = 1;
});
