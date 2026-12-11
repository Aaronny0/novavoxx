// Avis FICTIFS (4 et 5 étoiles) pour présenter la maquette en LOCAL. À supprimer avant toute mise en ligne :
// publier de faux avis est interdit dans l'Union européenne.
//   node --env-file=.env scripts/avis-demo.mjs             (ajoute à tous les produits)
//   node --env-file=.env scripts/avis-demo.mjs --supprimer (retire tous les avis fictifs et leurs comptes)
//
// Les comptes fictifs ont une adresse en @avis-demo.invalid et aucun mot de passe : on les reconnaît
// et on ne peut pas s'y connecter. Aucun avis n'est marqué « achat vérifié ».
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const DOMAIN = 'avis-demo.invalid';

const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
  console.error(`Refusé : la base ${url.hostname} n'est pas locale.`);
  process.exit(1);
}
url.search = '';
const db = new pg.Client({ connectionString: url.toString() });

const PEOPLE = [
  ['Lucía', 'García'], ['Javier', 'Martín'], ['Carmen', 'López'], ['Daniel', 'Sánchez'], ['Marta', 'Romero'],
  ['Pablo', 'Navarro'], ['Elena', 'Torres'], ['Sergio', 'Ruiz'], ['Laura', 'Díaz'], ['Álvaro', 'Moreno'],
  ['Cristina', 'Vega'], ['Hugo', 'Castro'], ['Nuria', 'Ortega'], ['Adrián', 'Molina'], ['Sara', 'Delgado'],
  ['Iván', 'Prieto'], ['Paula', 'Herrera'], ['Rubén', 'Campos'], ['Inés', 'Fuentes'], ['Marcos', 'Iglesias'],
  ['Alba', 'Cano'], ['Diego', 'Reyes'], ['Irene', 'Soler'], ['Óscar', 'Medina'],
];

// Textes volontairement généraux : ils doivent convenir aussi bien à un parfum qu'à un lave-linge.
const REVIEWS = {
  5: [
    ['Excelente compra', 'Tal como se describe. Llegó muy bien embalado y estoy encantado con la calidad.'],
    ['Muy recomendable', 'Superó mis expectativas. Volvería a comprarlo sin dudarlo.'],
    ['Perfecto', 'Todo correcto desde el pedido hasta la entrega. El producto es de diez.'],
    ['Gran calidad', 'Se nota que está bien hecho. Por este precio es difícil encontrar algo mejor.'],
    ['Justo lo que buscaba', 'Cumple perfectamente. En casa estamos todos muy contentos.'],
    ['Un acierto', 'Lo compré para regalar y ha gustado muchísimo. Presentación impecable.'],
    ['Encantado', 'Funciona de maravilla y la entrega fue más rápida de lo que esperaba.'],
  ],
  4: [
    ['Muy bien', 'Buen producto y bien protegido en el envío. Le falta muy poco para ser perfecto.'],
    ['Buena relación calidad-precio', 'Cumple con lo que promete. La entrega tardó un día más, pero sin problema.'],
    ['Contento con la compra', 'Responde a lo que necesitaba. Las instrucciones podrían ser más claras.'],
    ['Recomendable', 'Buena calidad en general. El embalaje podría mejorar un poco.'],
    ['Satisfecho', 'De momento todo funciona como debe. Repetiría.'],
  ],
};

async function refreshRatings(ids) {
  await db.query(
    `update products p set
       "ratingCount" = (select count(*) from reviews r where r."productId" = p.id and r.status = 'APPROVED'),
       "ratingAverage" = coalesce((select avg(rating) from reviews r where r."productId" = p.id and r.status = 'APPROVED'), 0)
     where p.id = any($1::uuid[])`,
    [ids],
  );
}

async function remove() {
  const { rows } = await db.query(`select distinct r."productId" id from reviews r join users u on u.id = r."userId" where u.email like $1`, [`%@${DOMAIN}`]);
  const del = await db.query('delete from users where email like $1', [`%@${DOMAIN}`]); // les avis partent en cascade
  await refreshRatings(rows.map((r) => r.id));
  console.log(`${del.rowCount} comptes fictifs supprimés, ${rows.length} produits remis à jour.`);
}

async function add() {
  const users = [];
  for (const [i, [first, last]] of PEOPLE.entries()) {
    const { rows } = await db.query(
      `insert into users (id, email, "firstName", "lastName", locale, "updatedAt") values ($1, $2, $3, $4, 'es', now())
       on conflict (email) do update set "updatedAt" = now() returning id`,
      [randomUUID(), `client${i + 1}@${DOMAIN}`, first, last],
    );
    users.push(rows[0].id);
  }
  // Tous les produits, en une seule requête : 3 à 8 avis chacun, tirage reproductible à partir de l'identifiant.
  // Les produits qui ont déjà des avis fictifs sont laissés tels quels : on peut relancer après un import.
  const res = await db.query(
    `with p as (
       select id, abs(hashtext(id::text)::bigint) seed from products
       where not exists (select 1 from reviews r where r."productId" = products.id and r."userId" = any($1::uuid[]))
     ), d as (
       select p.id, p.seed + k pick, abs(hashtext(p.id::text || ':' || k)::bigint) n
       from p cross join lateral generate_series(0, 2 + (p.seed % 6)::int) k
     ), t as (
       select *, case when n % 10 < 7 then '5' else '4' end rating from d
     )
     insert into reviews (id, "userId", "productId", rating, title, comment, locale, status, "createdAt", "updatedAt")
     select gen_random_uuid(), ($1::uuid[])[1 + (pick % cardinality($1::uuid[]))::int], id, rating::int,
            ($2::jsonb -> rating -> (pick % jsonb_array_length($2::jsonb -> rating))::int) ->> 0,
            ($2::jsonb -> rating -> (pick % jsonb_array_length($2::jsonb -> rating))::int) ->> 1,
            'es', 'APPROVED', now() - make_interval(days => (2 + (n / 256) % 150)::int), now()
     from t
     on conflict ("userId", "productId") do nothing`,
    [users, JSON.stringify(REVIEWS)],
  );
  const { rows } = await db.query('select id from products');
  await refreshRatings(rows.map((r) => r.id));
  const check = await db.query(
    `select count(*)::int total, count(*) filter (where "ratingCount" = 0)::int sans_avis,
            (select count(*)::int from reviews where rating < 4) sous_4_etoiles from products`,
  );
  console.log(`${res.rowCount} avis fictifs ajoutés.`, check.rows[0]);
}

await db.connect();
try {
  await (process.argv.includes('--supprimer') ? remove() : add());
} finally {
  await db.end();
}
