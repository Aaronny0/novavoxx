const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT = path.join(__dirname, "fiches_bs_agent4.csv");
const MAIN_OUTPUT = path.join(__dirname, "fiches.csv");
const KNOWN_ASINS = path.join(ROOT, "docs", "reprise", "asins_connus.txt");
const STATE = path.join(__dirname, "avancement_agent4.json");
const HTML_DIR = path.join(__dirname, "html");
const IMAGE_DIR = path.join(__dirname, "images");
const BROWSER_PROFILE = path.join(__dirname, ".agent4-browser-profile");
const CAPTCHA_PAUSE_MS = 15 * 60 * 1000;
const WAIT_MIN_MS = 1500;
const WAIT_MAX_MS = 3500;
const POSTAL_CODE = "28001";
const FIELDS = [
  "asin", "categorie", "rang", "titre", "prix", "prix_barre", "note",
  "nb_avis", "repartition_etoiles", "vendeur", "expediteur",
  "disponibilite", "etat", "puces", "description", "caracteristiques",
  "variantes", "images_locales", "url", "statut", "erreur",
];
const TARGETS = [
  ["car-seats", 90, "sillas de coche para bebé", "baby"],
  ["nursery", 90, "muebles para habitación de bebé", "baby"],
  ["baby-feeding", 91, "tronas biberones alimentación bebé", "baby"],
  ["baby-safety", 91, "seguridad barreras protección bebé", "baby"],
  ["baby-bath", 90, "bañeras y productos de higiene bebé", "baby"],
  ["baby-travel", 91, "portabebés y accesorios de viaje bebé", "baby"],
  ["diapers", 90, "pañales para bebé", "baby"],
  ["maternity", 90, "ropa premamá y lactancia", "fashion"],
  ["baby-clothes", 93, "ropa para bebé", "baby"],
  ["cycling", 90, "bicicletas y accesorios de ciclismo", "sports"],
  ["urban-mobility", 91, "patinetes eléctricos movilidad urbana", "sports"],
  ["jewelry", 95, "joyería y relojes", "fashion"],
  ["luggage", 90, "maletas bolsos y equipaje", "fashion"],
  ["car-parts", 90, "piezas y repuestos para coche", "automotive"],
  ["tyres", 90, "neumáticos para coche", "automotive"],
  ["vehicles", 90, "vehículos y accesorios de automoción", "automotive"],
  ["car-care", 90, "limpieza y cuidado del coche", "automotive"],
  ["roof-racks", 90, "barras de techo y portaequipajes para coche", "automotive"],
  ["car-tools", 90, "herramientas para automóvil mecánica", "automotive"],
  ["car-equipment", 90, "equipamiento y accesorios para coche", "automotive"],
  ["moto-equipment", 92, "equipamiento motorista casco chaqueta moto", "automotive"],
  ["car-electronics", 90, "electrónica para coche cámara dashcam GPS", "automotive"],
  ["camper", 90, "accesorios para autocaravana y caravana", "automotive"],
];
const REVIEW_SELECTORS = [
  "#reviewsMedley", "#reviews", "#cm_cr-review_list", "#customerReviews",
  "#detailBullets_averageCustomerReviews", "#averageCustomerReviews",
  "#acrPopover", "#acrCustomerReviewLink", "[data-hook='review']",
  "[data-hook='cr-widget-FocalReviews']", "#histogramTable",
];
const REVIEW_LABEL = /opiniones?\s+de(?:\s+los)?\s+clientes?|valoraci[oó]n(?:\s+media)?|customer\s+reviews?|ratings?/i;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomPause() {
  return sleep(WAIT_MIN_MS + Math.floor(Math.random() * (WAIT_MAX_MS - WAIT_MIN_MS + 1)));
}

function quoteCsv(value) {
  const text = value == null ? "" : String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function rowToCsv(row, fields = FIELDS) {
  return fields.map((field) => quoteCsv(row[field] || "")).join(";") + "\r\n";
}

function parseCsv(text, delimiter = ";") {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

function csvRows(filename) {
  if (!fs.existsSync(filename)) return [];
  const rows = parseCsv(fs.readFileSync(filename, "utf8").replace(/^\uFEFF/, ""));
  if (!rows.length) return [];
  const headers = rows[0];
  return rows.slice(1).map((cells) =>
    Object.fromEntries(headers.map((field, index) => [field, cells[index] || ""])),
  );
}

function walkCsvFiles(directory) {
  const found = [];
  if (!fs.existsSync(directory)) return found;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...walkCsvFiles(full));
    else if (/^fiches.*\.csv$/i.test(entry.name)) found.push(full);
  }
  return found;
}

function readKnownAsins() {
  const asins = new Set();
  if (fs.existsSync(KNOWN_ASINS)) {
    for (const match of fs.readFileSync(KNOWN_ASINS, "utf8").matchAll(/\b[A-Z0-9]{10}\b/gi)) {
      asins.add(match[0].toUpperCase());
    }
  }
  for (const filename of walkCsvFiles(ROOT)) {
    for (const row of csvRows(filename)) {
      if (row.asin) asins.add(row.asin.trim().toUpperCase());
    }
  }
  return asins;
}

function validRows(category) {
  return csvRows(OUTPUT).filter((row) => row.categorie === category && row.statut === "ok");
}

function writeState(update) {
  let state = {};
  if (fs.existsSync(STATE)) {
    try {
      state = JSON.parse(fs.readFileSync(STATE, "utf8"));
    } catch {}
  }
  Object.assign(state, update, { updated_at: new Date().toISOString() });
  fs.writeFileSync(STATE, JSON.stringify(state, null, 2), "utf8");
}

function ensureOutput() {
  if (!fs.existsSync(OUTPUT) || fs.statSync(OUTPUT).size === 0) {
    fs.writeFileSync(OUTPUT, "\uFEFF" + FIELDS.map(quoteCsv).join(";") + "\r\n", "utf8");
  }
}

function appendOutput(row) {
  fs.appendFileSync(OUTPUT, rowToCsv(row), "utf8");
}

function isCaptcha(text, url = "") {
  return /captcha|robot check|enter the characters you see below|validatecaptcha|sorry, we just need to make sure/i.test(`${text} ${url}`);
}

function categoryRegex(category) {
  const patterns = {
    "car-seats": /\b(sillas?\s+(?:de\s+)?coche|sillitas?\s+(?:de\s+)?coche|asientos?\s+(?:de\s+)?coche|alzador(?:es)?|booster(?:\s+seat)?|car\s+seats?)\b/i,
    nursery: /\b(cuna|cunas|mois[eé]s|minicuna|cambiador|cuna\s+de\s+viaje|mueble(?:s)?\s+para\s+beb[eé]|nursery|crib)\b/i,
    "baby-feeding": /\b(trona|tronas|biber[oó]n|biberones|chupete|sacaleches|extractor\s+de\s+leche|vajilla\s+infantil|alimentaci[oó]n\s+de\s+beb[eé]|baby\s+feeding)\b/i,
    "baby-safety": /\b(barrera\s+de\s+seguridad|barreras\s+de\s+seguridad|protector\s+de\s+enchufe|bloqueo\s+de\s+seguridad|seguridad\s+para\s+beb[eé]|baby\s+proof|baby\s+safety)\b/i,
    "baby-bath": /\b(ba[nñ]era\s+(?:para\s+)?beb[eé]|ba[nñ]era\s+infantil|asiento\s+de\s+ba[nñ]o\s+para\s+beb[eé]|toalla\s+de\s+beb[eé]|higiene\s+del\s+beb[eé]|baby\s+bath)\b/i,
    "baby-travel": /\b(portabeb[eé]s?|mochila\s+portabeb[eé]s?|fular\s+portabeb[eé]s?|accesorios?\s+de\s+viaje\s+para\s+beb[eé]|baby\s+carrier|baby\s+travel)\b/i,
    diapers: /\b(pa[nñ]ales?|pañales?|diapers?|nappies?)\b/i,
    maternity: /\b(ropa\s+premam[aá]|vestido\s+premam[aá]|camiseta\s+premam[aá]|sujetador\s+de\s+lactancia|ropa\s+de\s+lactancia|maternity\s+(?:clothes|wear)|nursing\s+bra)\b/i,
    "baby-clothes": /\b(ropa\s+de\s+beb[eé]|ropa\s+para\s+beb[eé]|body\s+de\s+beb[eé]|pijama\s+de\s+beb[eé]|pelele|babygrow|baby\s+clothes)\b/i,
    cycling: /\b(bicicleta|bicicletas|ciclismo|ciclista|casco\s+de\s+bicicleta|bike|bicycle|cycling)\b/i,
    "urban-mobility": /\b(patinete(?:s)?\s+el[eé]ctric[oa]s?|scooter(?:s)?\s+el[eé]ctric[oa]s?|movilidad\s+urbana|e[- ]scooter)\b/i,
    jewelry: /\b(joya|joyer[ií]a|anillo|collar|pulsera|pendientes?|colgante|broche|reloj(?:es)?|jewell?ery|necklace|bracelet|earrings?|ring|watch)\b/i,
    luggage: /\b(maleta|maletas|equipaje|bolsa\s+de\s+viaje|mochila\s+de\s+viaje|trolley|suitcase|luggage|travel\s+bag)\b/i,
    "car-parts": /\b(recambio|repuesto|pieza|piezas|autoparte|auto\s+part|car\s+part|spare\s+part)\b/i,
    tyres: /\b(neum[aá]tico|neum[aá]ticos|llanta|llantas|tyres?|tires?)\b/i,
    vehicles: /\b(veh[ií]culo|autom[oó]vil|coche|automoci[oó]n|vehicle|automotive)\b/i,
    "car-care": /\b(limpieza\s+(?:del\s+)?coche|cuidado\s+(?:del\s+)?coche|limpiador\s+(?:para\s+)?coche|cera\s+(?:para\s+)?coche|pulimento|lavado\s+de\s+coches|car\s+care)\b/i,
    "roof-racks": /\b(baca|barras?\s+de\s+techo|portaequipajes?|portabicicletas?\s+de\s+techo|roof\s+rack|roof\s+bars?)\b/i,
    "car-tools": /\b(herramientas?\s+(?:para|de)\s+autom[oó]vil|herramientas?\s+(?:para|de)\s+coche|gato\s+hidr[aá]ulico|llave\s+de\s+ruedas|car\s+repair\s+tool|automotive\s+tool)\b/i,
    "car-equipment": /\b(equipamiento\s+(?:para\s+)?coche|accesorios?\s+(?:para\s+)?coche|alfombrillas?\s+(?:de|para)\s+coche|organizador\s+(?:de|para)\s+coche|car\s+accessor(?:y|ies))\b/i,
    "moto-equipment": /\b(casco\s+(?:de\s+)?moto|chaqueta\s+(?:de\s+)?moto|guantes?\s+(?:de\s+)?moto|equipamiento\s+(?:de|para)\s+motorista|motorcycle\s+(?:helmet|jacket|gloves)|moto\s+equipment)\b/i,
    "car-electronics": /\b(dashcam|dash\s+cam|c[aá]mara\s+(?:para|de)\s+coche|gps\s+(?:para|de)\s+coche|radio\s+(?:para|de)\s+coche|electr[oó]nica\s+(?:para|de)\s+coche|car\s+electronics)\b/i,
    camper: /\b(autocaravana|caravana|furgoneta\s+camper|accesorios?\s+(?:para\s+)?camper|motorhome|campervan|camper\s+accessor(?:y|ies))\b/i,
  };
  return patterns[category] || /.+/;
}

function categoryExcluded(category, text) {
  const exclusions = {
    "car-seats": /\b(espejo|mirror|funda|protector|cubreasiento|seat\s+cover|juguete|toy|stroller|carrito)\b/i,
    nursery: /\b(juguete|toy|ropa|clothes|pañal|diaper|carrito|stroller)\b/i,
    "baby-feeding": /\b(juguete|toy|mordedor|teether)\b/i,
    "baby-safety": /\b(coche|car\s+seat|automotive|motorcycle)\b/i,
    "baby-bath": /\b(champ[uú]\s+para\s+adultos|adult\s+bath|ba[nñ]era\s+de\s+hidromasaje)\b/i,
    diapers: /\b(toallitas?|wipes?|crema|cream|cambiador|changing\s+mat)\b/i,
    maternity: /\b(almohada|coj[ií]n|pillow|faja|cintur[oó]n|belt|crema|cream)\b/i,
    "baby-clothes": /\b(disfraz|costume|ropa\s+premam[aá]|maternity|nursing\s+bra)\b/i,
    cycling: /\b(moto|motorcycle|patinete|scooter|coche|carro\s+de\s+beb[eé])\b/i,
    "urban-mobility": /\b(juguete|toy|miniatura|miniature|patinete\s+infantil\s+sin\s+motor)\b/i,
    luggage: /\b(organizador\s+de\s+maleta|luggage\s+organizer\s+only)\b/i,
    "car-parts": /\b(moto|motorcycle|camper|caravana|neum[aá]tico|tyre|tire)\b/i,
    tyres: /\b(cadena|chains?|tapacubos?|hubcaps?|funda|cover)\b/i,
    "car-care": /\b(limpiador\s+de\s+hogar|household\s+cleaner|limpieza\s+facial)\b/i,
    "roof-racks": /\b(portaequipajes?\s+de\s+techo\s+para\s+bicicleta|bike\s+roof\s+rack)\b/i,
    "car-tools": /\b(herramienta\s+de\s+jard[ií]n|garden\s+tool|moto|motorcycle)\b/i,
    "car-equipment": /\b(moto|motorcycle|techo|roof\s+rack|neum[aá]tico|tyre|tire)\b/i,
    "moto-equipment": /\b(bicicleta|bicycle|cycling|disfraz|costume)\b/i,
    "car-electronics": /\b(cargador\s+de\s+m[oó]vil|phone\s+charger|c[aá]mara\s+de\s+vigilancia|security\s+camera)\b/i,
    camper: /\b(tienda\s+de\s+campa[nñ]a|camping\s+tent|saco\s+de\s+dormir|sleeping\s+bag)\b/i,
  };
  return Boolean(exclusions[category]?.test(text));
}

function makeSearchUrl(query, page) {
  return `https://www.amazon.es/s?k=${encodeURIComponent(query)}&page=${page}`;
}

async function checkCaptchaAndPause(page, response) {
  for (const selector of ["#sp-cc-rejectall-link", "#sp-cc-rejectall", "#sp-cc-accept"]) {
    const cookieButton = page.locator(selector).first();
    if (await cookieButton.count() && await cookieButton.isVisible().catch(() => false)) {
      await cookieButton.click({ timeout: 3000 }).catch(() => {});
      break;
    }
  }
  const text = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
  if (response && response.status() === 503 || isCaptcha(text, page.url())) {
    console.log("CAPTCHA/robot check détecté. Pause de 15 minutes, sans contournement.");
    await sleep(CAPTCHA_PAUSE_MS);
    const retry = await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => null);
    const after = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
    if ((retry && retry.status() === 503) || isCaptcha(after, page.url())) {
      throw new Error("CAPTCHA toujours présent après la pause obligatoire de 15 minutes.");
    }
  }
}

async function confirmDeliveryDestination(page) {
  const response = await page.goto("https://www.amazon.es/gp/bestsellers/baby/1862257031", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await checkCaptchaAndPause(page, response);
  await page.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const delivery = page.locator("#nav-global-location-popover-link");
  await delivery.waitFor({ state: "visible", timeout: 10000 });
  if ((await delivery.innerText()).includes(POSTAL_CODE)) return;

  const postalInput = page.locator("#GLUXZipUpdateInput");
  if (!(await postalInput.isVisible().catch(() => false))) await delivery.click({ timeout: 5000 });
  await postalInput.waitFor({ state: "visible", timeout: 10000 });
  await postalInput.fill(POSTAL_CODE);
  await page.locator("#GLUXZipUpdate").click({ timeout: 5000 });
  const confirmation = page.locator("#GLUXZipConfirmationSection");
  await confirmation.waitFor({ state: "visible", timeout: 10000 });
  if (!(await confirmation.innerText()).includes(POSTAL_CODE)) {
    throw new Error(`Amazon.es n'a pas confirmé le code postal ${POSTAL_CODE}`);
  }

  const done = page.getByRole("button", { name: /^(hecho|done)$/i }).last();
  if (await done.count() && await done.isVisible().catch(() => false)) {
    await done.click({ timeout: 5000 });
  } else {
    const close = page.locator("button.a-button-close[data-action='a-popover-close']").last();
    if (await close.count() && await close.isVisible().catch(() => false)) {
      await close.click({ timeout: 5000 });
    }
  }
  await page.waitForFunction(
    (postalCode) => document.querySelector("#nav-global-location-popover-link")?.innerText.includes(postalCode),
    POSTAL_CODE,
    { timeout: 10000 },
  );
}

async function searchCandidates(page, url, source) {
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await checkCaptchaAndPause(page, response);
  await page.waitForTimeout(1000);
  return page.locator("body").evaluate((body, sourceName) => {
    const cards = [...body.querySelectorAll('[data-component-type="s-search-result"][data-asin], #gridItemRoot')];
    return cards.map((card, index) => {
      const link = card.querySelector('a[href*="/dp/"]');
      const title = card.querySelector("h2, .p13n-sc-truncate, ._cDEzb_p13n-sc-css-line-clamp-3_g3dy1")?.innerText?.trim() || "";
      const asin = (card.getAttribute("data-asin") || link?.href?.match(/\/dp\/([A-Z0-9]{10})/i)?.[1] || "").toUpperCase();
      const rank = Number(card.innerText.match(/^\s*#?\s*(\d+)\b/)?.[1] || index + 1);
      return {
        asin,
        rank,
        title,
        url: `https://www.amazon.es/dp/${asin}`,
        source: sourceName,
      };
    }).filter((candidate) => /^[A-Z0-9]{10}$/.test(candidate.asin));
  }, source);
}

async function categoryCandidates(page, category, query, department, searchPageLimit = 20) {
  const candidates = [];
  const seen = new Set();
  const specificPaths = {
    "car-seats": "baby/1862257031",
    nursery: "baby/1862260031",
    "baby-feeding": "baby/1862259031",
    "baby-safety": "baby/1862258031",
    "baby-bath": "baby/1862264031",
    "baby-travel": "baby/1862261031",
    diapers: "baby/1862266031",
    maternity: "baby/1895732031",
  };
  const browsePath = specificPaths[category] || department;
  const sources = [
    [`https://www.amazon.es/gp/bestsellers/${browsePath}`, "los-mas-vendidos"],
    [`https://www.amazon.es/gp/new-releases/${browsePath}`, "novedades"],
  ];
  for (const [url, source] of sources) {
    const rows = await searchCandidates(page, url, source);
    for (const row of rows) {
      if (!seen.has(row.asin)) {
        candidates.push(row);
        seen.add(row.asin);
      }
    }
  }
  for (let pageNumber = 1; pageNumber <= searchPageLimit; pageNumber += 1) {
    const rows = await searchCandidates(page, makeSearchUrl(query, pageNumber), `busqueda-p${pageNumber}`);
    if (!rows.length) break;
    for (const row of rows) {
      if (!seen.has(row.asin)) {
        candidates.push(row);
        seen.add(row.asin);
      }
    }
    if (candidates.length > 700) break;
    await randomPause();
  }
  return candidates;
}

async function imageUrls(page) {
  const collect = async () => page.evaluate(() => {
    const found = new Map();
    const add = (url, width = 0, height = 0) => {
      if (!url || !/\/images\/I\/.+\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.test(url)) return;
      const key = url.replace(/\._[^./]+(?=\.(?:jpg|jpeg|png|webp)(?:\?|$))/i, "");
      const old = found.get(key);
      if (!old || width * height > old.area) found.set(key, { url, area: width * height });
    };
    const imgs = [
      ...document.querySelectorAll("#landingImage, #js-masrw-main-image, #altImages img, #imageBlock img, #imageBlock_feature_div img"),
    ];
    for (const image of imgs) {
      add(image.getAttribute("data-old-hires"));
      add(image.currentSrc || image.src, image.naturalWidth || 0, image.naturalHeight || 0);
      const dynamic = image.getAttribute("data-a-dynamic-image");
      if (dynamic) {
        try {
          for (const [url, size] of Object.entries(JSON.parse(dynamic))) add(url, size[0], size[1]);
        } catch {}
      }
    }
    for (const node of document.querySelectorAll("#altImages li:not(.videoThumbnail), #masrw-screenshot-thumbs-image li")) {
      const image = node.querySelector("img");
      const dynamic = image?.getAttribute("data-a-dynamic-image");
      if (dynamic) {
        try {
          for (const [url, size] of Object.entries(JSON.parse(dynamic))) add(url, size[0], size[1]);
        } catch {}
      }
    }
    return [...found.values()].map(({ url }) =>
      url.replace(/\._[^./]+(?=\.(?:jpg|jpeg|png|webp)(?:\?|$))/i, "._AC_SL1500_"),
    );
  });
  const urls = await collect();
  const thumbnails = page.locator("#altImages li.imageThumbnail:not(.videoThumbnail)");
  for (let index = 0; index < await thumbnails.count(); index += 1) {
    const item = thumbnails.nth(index);
    await item.scrollIntoViewIfNeeded({ timeout: 2500 }).catch(() => {});
    await item.click({ timeout: 2500, force: true }).catch(() => {});
    await page.waitForTimeout(250);
    urls.push(...await collect());
  }
  return [...new Set(urls)];
}

async function productDetails(page, candidate, category) {
  const response = await page.goto(candidate.url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await checkCaptchaAndPause(page, response);
  await page.locator("#productTitle, #mas-atf-product-title-revamp, #btAsinTitle [title]")
    .first().waitFor({ state: "visible", timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    window.scrollTo(0, 0);
  });
  const data = await page.evaluate(() => {
    const text = (selector) => document.querySelector(selector)?.innerText?.trim() || "";
    const values = (selector) => [...document.querySelectorAll(selector)]
      .map((node) => node.innerText.trim())
      .filter(Boolean);
    const title = text("#productTitle") || text("#mas-atf-product-title-revamp") || text("#btAsinTitle [title]");
    const price = text("#corePrice_feature_div .a-offscreen, #corePriceDisplay_desktop_feature_div .a-offscreen, #apex_desktop .a-offscreen, #actualPriceValue, #priceblock_ourprice, #priceblock_dealprice");
    const priceOld = text("#corePriceDisplay_desktop_feature_div .basisPrice .a-offscreen, #corePrice_feature_div .a-text-price .a-offscreen, #apex_desktop .basisPrice .a-offscreen, #priceblock_listprice");
    let brand = text("#bylineInfo")
      .replace(/^(?:visita la tienda de|visit the)\s*/i, "")
      .replace(/\s+(?:store|tienda)$/i, "")
      .trim();
    if (!brand) {
      const row = [...document.querySelectorAll("#prodDetails tr, #productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr")]
        .find((item) => /^(marca|brand)$/i.test(item.querySelector("th")?.innerText.trim() || ""));
      brand = row?.querySelector("td")?.innerText?.trim() || "";
    }
    const bullets = values("#feature-bullets li:not(.aok-hidden), #mas-product-feature li")
      .filter((value) => !/para consultar el precio|accede para obtener/i.test(value));
    const description = values("#productDescription, #dpx-product-description_feature_div").join("\n\n");
    const specifications = [];
    const seen = new Set();
    for (const row of document.querySelectorAll(
      "#prodDetails table tr, #technicalSpecifications_feature_div table tr, #technicalSpecifications_section_1 tr, #productDetails_techSpec_section_1 tr, #productDetails_detailBullets_sections1 tr, #productDetails_db_sections tr, #detailBullets_feature_div li",
    )) {
      let label = row.querySelector("th, .a-text-bold")?.innerText?.trim().replace(/:$/, "") || "";
      let value = row.querySelector("td")?.innerText?.trim()
        || row.querySelector(".a-list-item")?.innerText?.trim()
        || row.innerText.trim();
      if (!label) {
        const parts = value.split(/\s*:\s*/, 2);
        if (parts.length === 2) [label, value] = parts;
      }
      if (!label || !value || /opiniones?|valoraci[oó]n|ratings?|reviews?/i.test(label)) continue;
      const key = `${label}\u0000${value}`;
      if (!seen.has(key)) {
        specifications.push({ libelle: label, valeur: value });
        seen.add(key);
      }
    }
    if (brand && !specifications.some((row) => row.libelle === "Marque affichée")) {
      specifications.push({ libelle: "Marque affichée", valeur: brand });
    }
    const status = text("#availability");
    const delivery = values("#deliveryBlockMessage, #mir-layout-DELIVERY_BLOCK, #deliveryBlock_feature_div, #deliveryBlockContainer, #deliveryMessageMirId").join(" ");
    return {
      title, price, priceOld, brand, bullets, description, specifications,
      status, delivery,
    };
  });
  const pageText = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
  if (isCaptcha(pageText, page.url())) throw new Error("CAPTCHA détecté sur la fiche produit.");
  if (!data.title) throw new Error("Titre absent");
  if (!data.price) throw new Error("Aucun prix affiché");
  if (!data.brand) throw new Error("Marque absente de la fiche");
  if (!data.bullets.length) throw new Error("Points clés absents");
  if (!data.specifications.some((row) => row.libelle !== "Marque affichée")) {
    throw new Error("Fiche technique absente");
  }
  if (/sin stock|no disponible|agotado|out of stock|currently unavailable/i.test(data.status)) {
    throw new Error("Produit épuisé / indisponible");
  }
  if (/\b(?:4|[5-9]|\d{2,})\s*(?:-|a)\s*\d+\s*semanas?\b|\b(?:4|[5-9]|\d{2,})\s*semanas?\b/i.test(data.delivery)) {
    throw new Error("Livraison annoncée au-delà de trois semaines");
  }
  if (!categoryRegex(category).test(`${data.title} ${data.bullets.join(" ")} ${data.specifications.map((x) => x.valeur).join(" ")}`)) {
    throw new Error("Produit hors sujet pour cette catégorie");
  }
  if (categoryExcluded(category, data.title)) {
    throw new Error("Produit hors sujet pour cette catégorie");
  }
  const gallery = await imageUrls(page);
  if (!gallery.length) throw new Error("Aucune photo de galerie");

  const productImageDir = path.join(IMAGE_DIR, candidate.asin);
  fs.mkdirSync(productImageDir, { recursive: true });
  const localImages = [];
  for (const url of gallery) {
    const responseImage = await page.request.get(url, { timeout: 20000 });
    if (!responseImage.ok()) throw new Error(`Photo non téléchargée (HTTP ${responseImage.status()})`);
    const body = await responseImage.body();
    let ext = ".jpg";
    if (body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ext = ".png";
    else if (body.subarray(0, 4).toString() === "RIFF" && body.subarray(8, 12).toString() === "WEBP") ext = ".webp";
    else if (!(body[0] === 255 && body[1] === 216 && body[2] === 255)) {
      throw new Error("Format de photo non reconnu");
    }
    const destination = path.join(productImageDir, `${localImages.length + 1}${ext}`);
    fs.writeFileSync(destination, body);
    localImages.push(path.relative(__dirname, destination).split(path.sep).join("/"));
  }
  if (!localImages.length) throw new Error("Aucune image grand format téléchargeable");

  const cleanedHtml = await page.evaluate((selectors) => {
    for (const selector of selectors) {
      for (const node of document.querySelectorAll(selector)) node.remove();
    }
    const pattern = /opiniones?\s+de(?:\s+los)?\s+clientes?|valoraci[oó]n(?:\s+media)?|customer\s+reviews?|ratings?/i;
    for (const node of document.querySelectorAll("tr, li")) {
      const label = node.querySelector("th, .a-text-bold")?.innerText || node.innerText || "";
      if (pattern.test(label)) node.remove();
    }
    return `<!doctype html>\n${document.documentElement.outerHTML}`;
  }, REVIEW_SELECTORS);
  fs.mkdirSync(HTML_DIR, { recursive: true });
  fs.writeFileSync(path.join(HTML_DIR, `${candidate.asin}.html`), cleanedHtml, "utf8");

  return {
    asin: candidate.asin,
    categorie: category,
    rang: String(candidate.rank),
    titre: data.title,
    prix: data.price,
    prix_barre: data.priceOld,
    note: "",
    nb_avis: "",
    repartition_etoiles: "",
    vendeur: "",
    expediteur: "",
    disponibilite: data.status,
    etat: "",
    puces: JSON.stringify(data.bullets),
    description: data.description,
    caracteristiques: JSON.stringify(data.specifications),
    variantes: "",
    images_locales: JSON.stringify(localImages),
    url: candidate.url,
    statut: "ok",
    erreur: "",
  };
}

async function collectCategory(browser, target, testLimit = 0) {
  const [category, targetCount, query, department] = target;
  const known = readKnownAsins();
  const rows = validRows(category);
  let validCount = rows.length;
  if (validCount >= targetCount) {
    console.log(`${category}: déjà complet (${validCount}/${targetCount}).`);
    return;
  }
  const page = await browser.newPage({ locale: "es-ES" });
  const categoryState = { category, target: targetCount, valid: validCount, state: "en cours" };
  writeState({ active_category: category, categories: { ...(loadState().categories || {}), [category]: categoryState } });
  const ignored = [];
  let processed = 0;
  try {
    await confirmDeliveryDestination(page);
    let candidates;
    try {
      candidates = await categoryCandidates(
        page,
        category,
        query,
        department,
        testLimit ? 2 : 20,
      );
    } catch (error) {
      const reason = error.message || String(error);
      if (/CAPTCHA/i.test(reason)) {
        writeState({
          active_category: category,
          last_blocker: reason,
          categories: {
            ...(loadState().categories || {}),
            [category]: { category, target: targetCount, valid: validCount, state: "bloquée CAPTCHA", reason },
          },
        });
      }
      throw error;
    }
    for (const candidate of candidates) {
      if (validCount >= targetCount || (testLimit && validCount >= testLimit)) break;
      if (known.has(candidate.asin)) continue;
      known.add(candidate.asin);
      processed += 1;
      try {
        const record = await productDetails(page, candidate, category);
        appendOutput(record);
        validCount += 1;
        console.log(`${category}: ${validCount}/${targetCount} — ${candidate.asin} — ${record.titre}`);
        const updatedState = loadState();
        updatedState.categories = updatedState.categories || {};
        updatedState.categories[category] = {
          category, target: targetCount, valid: validCount, state: "en cours",
          processed, updated_at: new Date().toISOString(),
        };
        writeState(updatedState);
      } catch (error) {
        const reason = error.message || String(error);
        fs.rmSync(path.join(IMAGE_DIR, candidate.asin), { recursive: true, force: true });
        fs.rmSync(path.join(HTML_DIR, `${candidate.asin}.html`), { force: true });
        ignored.push({ asin: candidate.asin, reason });
        console.log(`${category}: ignoré ${candidate.asin} — ${reason}`);
        if (/CAPTCHA/i.test(reason)) {
          writeState({
            active_category: category,
            last_blocker: reason,
            categories: { ...(loadState().categories || {}), [category]: { category, target: targetCount, valid: validCount, state: "bloquée CAPTCHA", reason } },
          });
          throw error;
        }
      }
      if (processed % 20 === 0) await sleep(60000);
      await randomPause();
    }
    const exhausted = validCount < targetCount && !(testLimit && validCount >= testLimit);
    categoryState.valid = validCount;
    categoryState.state = exhausted ? "épuisée" : validCount >= targetCount ? "terminée" : "test de 2 produits vérifié";
    categoryState.reason = exhausted ? `Candidats uniques insuffisants après ${candidates.length} résultats; motifs: ${JSON.stringify(ignored.slice(-20))}` : "";
    categoryState.processed = processed;
    categoryState.sources = [...new Set(candidates.map((candidate) => candidate.source))];
    writeState({
      active_category: category,
      categories: { ...(loadState().categories || {}), [category]: categoryState },
    });
    console.log(`${category}: ${validCount}/${targetCount}; ${categoryState.state}.`);
  } finally {
    await page.close();
  }
}

function loadState() {
  if (!fs.existsSync(STATE)) return {};
  try {
    return JSON.parse(fs.readFileSync(STATE, "utf8"));
  } catch {
    return {};
  }
}

function mergeVerifiedRows() {
  ensureOutput();
  const agentRows = csvRows(OUTPUT).filter((row) => row.statut === "ok");
  const oldRows = csvRows(MAIN_OUTPUT);
  const existingAsins = new Set(oldRows.map((row) => (row.asin || "").toUpperCase()));
  const headers = oldRows.length
    ? [...new Set([...Object.keys(oldRows[0]), ...FIELDS])]
    : [...FIELDS];
  if (!fs.existsSync(MAIN_OUTPUT) || fs.statSync(MAIN_OUTPUT).size === 0) {
    fs.writeFileSync(MAIN_OUTPUT, "\uFEFF" + headers.map(quoteCsv).join(";") + "\r\n", "utf8");
  } else {
    const currentHeader = parseCsv(fs.readFileSync(MAIN_OUTPUT, "utf8").replace(/^\uFEFF/, ""))[0] || [];
    if (!FIELDS.every((field) => currentHeader.includes(field))) {
      console.log("Fusion différée: fiches.csv utilise un schéma différent; aucune modification de l’existant.");
      return;
    }
  }
  let added = 0;
  for (const row of agentRows) {
    if (existingAsins.has((row.asin || "").toUpperCase())) continue;
    fs.appendFileSync(MAIN_OUTPUT, rowToCsv(row, headers), "utf8");
    existingAsins.add((row.asin || "").toUpperCase());
    added += 1;
  }
  console.log(`Fusion additive: ${added} fiches vérifiées ajoutées à fiches.csv.`);
}

async function main() {
  const args = process.argv.slice(2);
  const testIndex = args.indexOf("--test");
  const testing = testIndex >= 0;
  const testLimit = testing ? Number(args[testIndex + 1] || 2) : 0;
  if (testing && testLimit !== 2) throw new Error("La validation initiale doit tester exactement 2 produits.");
  ensureOutput();
  const browser = await chromium.launchPersistentContext(BROWSER_PROFILE, {
    headless: true,
    channel: "msedge",
    locale: "es-ES",
    viewport: { width: 1365, height: 900 },
  });
  try {
    const targets = testing ? [TARGETS[0]] : TARGETS;
    for (const target of targets) {
      await collectCategory(browser, target, testLimit);
      if (testing) break;
    }
    if (!testing) mergeVerifiedRows();
  } finally {
    await browser.close();
    fs.rmSync(BROWSER_PROFILE, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.stack || error.message || error);
  process.exitCode = 1;
});
