// Pages d'information du pied de page (hors mentions légales, CGV et confidentialité, dans legal.ts).
// Mêmes règles commerciales que les CGV : Espagne péninsulaire + Baléares, standard 4,90 € (offerte dès 60 €, 3–5 j),
// express 12,90 € (1–2 j), rétractation 14 jours, garantie légale 3 ans, paiement par carte, prix IVA comprise.
import { COMPANY_ES, COMPANY_FR, LEGAL_BODY, PRIVACY_BODY, TERMS_BODY } from './legal';

type Body = { fr: string; es: string };

export const ABOUT_BODY: Body = {
  fr: `NOVAVOX est une boutique en ligne espagnole qui réunit, au même endroit, ce dont on a besoin au quotidien : électronique, électroménager, maison, jardin, bricolage, mode, beauté, sport, jeux vidéo, jouets, bébé et auto.

## Notre idée

Faire ses achats sans passer d’un site à l’autre. Nous sélectionnons les meilleures ventes de chaque rayon, nous les présentons avec des fiches claires (caractéristiques, prix IVA comprise, délai de livraison) et nous les livrons partout en Espagne péninsulaire et aux Baléares.

## Ce que nous vous promettons

- **Des prix affichés sans surprise** : IVA comprise, frais de livraison connus avant de payer.
- **La livraison offerte dès 60 €** en livraison standard (3 à 5 jours ouvrés), ou l’express en 1 à 2 jours.
- **14 jours pour changer d’avis**, avec un retour à demander en quelques clics depuis votre compte.
- **3 ans de garantie légale** sur tous les produits neufs.
- **Un paiement sécurisé** : vos coordonnées bancaires ne sont jamais stockées par NOVAVOX.
- **Un service client qui répond**, du lundi au vendredi, de 9 h à 18 h.

## Comment nous choisissons les produits

Chaque rayon met en avant les produits les plus demandés du moment, régulièrement mis à jour. Nous écartons les fiches incomplètes et signalons clairement les produits expédiés « sur commande », avec leur délai.

## Qui sommes-nous

NOVAVOX est un nom commercial de ${COMPANY_FR.name}, ${COMPANY_FR.address}. Les informations légales complètes figurent dans les [Mentions légales](/fr/page/mentions-legales).

## Nous écrire

Une question, une suggestion, un produit que vous aimeriez trouver chez nous ? Écrivez-nous depuis la page [Contact](/fr/contact).`,

  es: `NOVAVOX es una tienda en línea española que reúne en un mismo lugar lo que se necesita a diario: electrónica, electrodomésticos, hogar, jardín, bricolaje, moda, belleza, deporte, videojuegos, juguetes, bebé y motor.

## Nuestra idea

Comprar sin saltar de una web a otra. Seleccionamos los más vendidos de cada sección, los presentamos con fichas claras (características, precio con IVA incluido, plazo de entrega) y los enviamos a toda la España peninsular y a Baleares.

## Lo que le prometemos

- **Precios sin sorpresas**: IVA incluido y gastos de envío visibles antes de pagar.
- **Envío gratuito desde 60 €** en envío estándar (3 a 5 días laborables), o express en 1 a 2 días.
- **14 días para cambiar de opinión**, con una devolución que se solicita en pocos clics desde su cuenta.
- **3 años de garantía legal** en todos los productos nuevos.
- **Pago seguro**: NOVAVOX nunca almacena sus datos bancarios.
- **Un servicio de atención al cliente que responde**, de lunes a viernes, de 9 a 18 h.

## Cómo elegimos los productos

Cada sección destaca los productos más demandados del momento, que actualizamos con regularidad. Descartamos las fichas incompletas e indicamos claramente los productos enviados «bajo pedido», con su plazo.

## Quiénes somos

NOVAVOX es un nombre comercial de ${COMPANY_ES.name}, ${COMPANY_ES.address}. La información legal completa figura en el [Aviso legal](/es/pagina/aviso-legal).

## Escríbanos

¿Una pregunta, una sugerencia, un producto que le gustaría encontrar? Escríbanos desde la página de [Contacto](/es/contacto).`,
};

export const SHIPPING_BODY: Body = {
  fr: `## Où livrons-nous ?

En **Espagne péninsulaire** et aux **îles Baléares**. Les Canaries, Ceuta et Melilla ne sont pas encore desservies : ces territoires sont hors du champ de l’IVA et les envois y sont soumis à des formalités douanières. Une adresse dans ces territoires est refusée au moment de la commande.

## Modes, délais et tarifs

| Mode | Délai | Tarif |
|---|---|---|
| Livraison standard | 3 à 5 jours ouvrés | 4,90 € — **offerte dès 60 €** d’achat |
| Livraison express | 1 à 2 jours ouvrés | 12,90 € |

Les délais courent à partir de la confirmation du paiement, du lundi au vendredi hors jours fériés. Pour les produits expédiés « sur commande », le délai indiqué sur la fiche produit s’ajoute. Le mode, le délai et le prix exacts pour votre adresse sont affichés à l’étape **Livraison**, avant le paiement.

## Ce qu’il faut indiquer à la commande

- Une adresse complète, avec le **code postal** (la province est remplie automatiquement).
- Votre **DNI, NIE ou NIF** : il figure sur la facture et peut être demandé par le transporteur.
- Un **téléphone** joignable (format +34) pour que le livreur puisse vous prévenir.

## Suivre votre colis

Dès l’expédition, la commande passe à l’état « Expédiée » dans votre espace client, rubrique [Commandes](/fr/compte/commandes), avec les informations du transporteur. Si vous avez commandé sans compte, le lien de suivi se trouve dans l’e-mail de confirmation.

## À la réception

Vérifiez l’état du colis devant le livreur. S’il est abîmé, notez-le sur le bon de livraison ou refusez-le, puis prévenez-nous sous 48 heures depuis la page [Contact](/fr/contact) avec votre numéro de commande et, si possible, une photo.

## Retard ou colis introuvable

Si le délai annoncé est dépassé de plus de 2 jours ouvrés, contactez-nous : nous ouvrons une enquête auprès du transporteur. Au-delà de 30 jours après la commande, vous pouvez annuler et être remboursé intégralement.

## Retours

Vous disposez de 14 jours après la réception pour retourner un produit. Toutes les étapes sont décrites dans [Retours et remboursements](/fr/page/retours-et-remboursements).`,

  es: `## ¿Dónde enviamos?

A la **España peninsular** y a las **Islas Baleares**. Por ahora no enviamos a Canarias, Ceuta ni Melilla: estos territorios están fuera del ámbito del IVA y los envíos requieren trámites aduaneros. Una dirección en estos territorios se rechaza al hacer el pedido.

## Métodos, plazos y tarifas

| Método | Plazo | Tarifa |
|---|---|---|
| Envío estándar | 3 a 5 días laborables | 4,90 € — **gratis desde 60 €** de compra |
| Envío express | 1 a 2 días laborables | 12,90 € |

Los plazos cuentan desde la confirmación del pago, de lunes a viernes salvo festivos. En los productos enviados «bajo pedido», se suma el plazo indicado en la ficha. El método, el plazo y el precio exactos para su dirección se muestran en el paso **Entrega**, antes del pago.

## Qué indicar en el pedido

- Una dirección completa con el **código postal** (la provincia se rellena automáticamente).
- Su **DNI, NIE o NIF**: figura en la factura y puede solicitarlo el transportista.
- Un **teléfono** de contacto (formato +34) para que el repartidor pueda avisarle.

## Seguimiento del paquete

En cuanto se envía, el pedido pasa al estado «Enviado» en su área de cliente, sección [Pedidos](/es/cuenta/pedidos), con los datos del transportista. Si compró sin cuenta, el enlace de seguimiento está en el correo de confirmación.

## Al recibirlo

Compruebe el estado del paquete delante del repartidor. Si está dañado, indíquelo en el albarán o rechácelo, y avísenos en 48 horas desde la página de [Contacto](/es/contacto) con su número de pedido y, si es posible, una foto.

## Retraso o paquete perdido

Si se supera en más de 2 días laborables el plazo anunciado, contáctenos: abriremos una investigación con el transportista. Pasados 30 días desde el pedido, puede cancelarlo y recibir el reembolso íntegro.

## Devoluciones

Dispone de 14 días desde la recepción para devolver un producto. Todos los pasos se describen en [Devoluciones y reembolsos](/es/pagina/devoluciones-y-reembolsos).`,
};

export const RETURNS_BODY: Body = {
  fr: `Vous avez changé d’avis ou le produit ne vous convient pas ? Vous disposez de **14 jours naturels à compter de la réception** pour le retourner, sans avoir à vous justifier.

## Demander un retour

1. Connectez-vous et ouvrez [Mes commandes](/fr/compte/commandes).
2. Ouvrez la commande, choisissez **Demander un retour**, sélectionnez les articles et indiquez le motif (facultatif).
3. Vous recevez les instructions de renvoi et l’adresse de retour par e-mail. Votre demande apparaît dans [Mes retours](/fr/compte/retours), avec son état.

Sans compte, ou si vous préférez, écrivez-nous depuis la page [Contact](/fr/contact) en indiquant votre numéro de commande. Vous pouvez aussi utiliser le formulaire de rétractation figurant dans les [Conditions générales de vente](/fr/page/conditions-generales-de-vente).

## Renvoyer le produit

- Renvoyez-le au plus tard **14 jours après votre demande**.
- Le produit doit être complet (accessoires, notices) et, si possible, dans son emballage d’origine. Vous pouvez l’essayer comme en magasin ; une usure due à une utilisation excessive peut être déduite du remboursement.
- Conservez la preuve de dépôt jusqu’au remboursement.
- **Frais de retour** : à votre charge, sauf si le produit est défectueux, abîmé ou ne correspond pas à votre commande. Dans ce cas, nous vous envoyons une étiquette prépayée.

## Remboursement

| Étape | Délai |
|---|---|
| Réception et contrôle du retour | 2 à 3 jours ouvrés après l’arrivée du colis |
| Remboursement | Au plus tard 14 jours après votre demande |

Le remboursement est effectué sur le **moyen de paiement utilisé** pour la commande. Il comprend le prix du produit et les frais de livraison initiaux (dans la limite du tarif standard). Selon votre banque, le crédit peut apparaître sur votre compte quelques jours plus tard.

## Produits qui ne peuvent pas être retournés

Conformément à l’article 103 du TRLGDCU : produits personnalisés ou faits sur mesure ; produits d’hygiène ou de santé descellés après la livraison (cosmétiques, brosses à dents électriques, écouteurs intra-auriculaires, etc.) ; enregistrements audio, vidéo et logiciels descellés ; produits périssables.

## Produit défectueux ou erroné

Si le produit est arrivé abîmé, présente un défaut ou ne correspond pas à votre commande, il ne s’agit pas d’un retour ordinaire : consultez [Garanties et SAV](/fr/page/garanties-et-sav). Les frais sont alors à notre charge et le délai de 14 jours ne s’applique pas.`,

  es: `¿Ha cambiado de opinión o el producto no le convence? Dispone de **14 días naturales desde la recepción** para devolverlo, sin necesidad de justificarlo.

## Solicitar una devolución

1. Inicie sesión y abra [Mis pedidos](/es/cuenta/pedidos).
2. Abra el pedido, pulse **Solicitar una devolución**, seleccione los artículos y, si quiere, indique el motivo.
3. Recibirá por correo las instrucciones de envío y la dirección de devolución. Su solicitud aparece en [Mis devoluciones](/es/cuenta/devoluciones), con su estado.

Si no tiene cuenta, o si lo prefiere, escríbanos desde la página de [Contacto](/es/contacto) indicando su número de pedido. También puede utilizar el formulario de desistimiento de las [Condiciones generales de venta](/es/pagina/condiciones-generales-de-venta).

## Enviar el producto

- Envíelo como máximo **14 días después de su solicitud**.
- El producto debe estar completo (accesorios, instrucciones) y, si es posible, en su embalaje original. Puede probarlo como en una tienda; el desgaste por un uso excesivo puede descontarse del reembolso.
- Conserve el justificante de envío hasta recibir el reembolso.
- **Gastos de devolución**: a su cargo, salvo que el producto sea defectuoso, llegue dañado o no corresponda a su pedido. En ese caso le enviamos una etiqueta prepagada.

## Reembolso

| Paso | Plazo |
|---|---|
| Recepción y revisión de la devolución | 2 a 3 días laborables tras la llegada del paquete |
| Reembolso | Como máximo 14 días después de su solicitud |

El reembolso se realiza con el **mismo medio de pago** del pedido. Incluye el precio del producto y los gastos de envío iniciales (hasta la tarifa estándar). Según su banco, el abono puede tardar unos días en aparecer en su cuenta.

## Productos que no se pueden devolver

Según el artículo 103 del TRLGDCU: productos personalizados o hechos a medida; productos de higiene o salud desprecintados tras la entrega (cosméticos, cepillos de dientes eléctricos, auriculares intraurales, etc.); grabaciones de audio, vídeo y software desprecintados; productos perecederos.

## Producto defectuoso o equivocado

Si el producto llegó dañado, tiene un defecto o no corresponde a su pedido, no es una devolución ordinaria: consulte [Garantías y servicio técnico](/es/pagina/garantias-y-servicio-tecnico). Los gastos corren de nuestra cuenta y no se aplica el plazo de 14 días.`,
};

export const WARRANTY_BODY: Body = {
  fr: `## Garantie légale de conformité : 3 ans

Tous les produits neufs vendus par NOVAVOX sont couverts par la **garantie légale de conformité de 3 ans** à compter de la livraison (articles 114 et suivants du TRLGDCU). Les produits reconditionnés ou d’occasion, signalés comme tels sur leur fiche, sont couverts pendant au moins 1 an.

Pendant les **deux premières années**, un défaut est présumé exister dès la livraison : vous n’avez pas à le prouver.

## Ce que couvre la garantie

- Le produit ne fonctionne pas ou tombe en panne dans des conditions d’utilisation normales.
- Il ne correspond pas à la description de sa fiche (caractéristiques, modèle, couleur).
- Il est arrivé incomplet ou endommagé.

Elle ne couvre pas l’usure normale, les dommages causés par une chute, un choc, un liquide, une mauvaise utilisation ou une réparation faite par un tiers non agréé.

## Vos solutions

1. **Réparation** ou **remplacement**, à votre choix, gratuitement (transport compris), sauf si l’une des deux est impossible ou disproportionnée.
2. Si ce n’est pas possible ou n’aboutit pas dans un délai raisonnable : **réduction du prix** ou **remboursement**.

## Faire jouer la garantie

1. Écrivez-nous depuis la page [Contact](/fr/contact), sujet « Garantie / SAV », avec votre numéro de commande.
2. Décrivez le problème et joignez, si possible, une photo ou une courte vidéo.
3. Nous vous répondons sous 2 jours ouvrés avec la marche à suivre et, si un renvoi est nécessaire, une étiquette prépayée.
4. Après diagnostic, le produit est réparé, remplacé ou remboursé. Une réparation sous garantie prolonge celle-ci d’un an pour le défaut réparé.

Pour un produit endommagé pendant le transport, prévenez-nous **sous 48 heures** après la réception.

## Garantie du fabricant

De nombreuses marques offrent en plus une garantie commerciale ou un service technique (SAT) en Espagne. Elle s’ajoute à la garantie légale sans la remplacer. Les coordonnées figurent dans la notice ou sur le site du fabricant ; nous pouvons aussi vous orienter.

## Pièces et réparabilité

Le fabricant doit garantir la disponibilité des pièces détachées pendant 10 ans après l’arrêt de fabrication d’un produit (article 127 du TRLGDCU). Contactez-nous pour toute demande de pièce.`,

  es: `## Garantía legal de conformidad: 3 años

Todos los productos nuevos vendidos por NOVAVOX están cubiertos por la **garantía legal de conformidad de 3 años** desde la entrega (artículos 114 y siguientes del TRLGDCU). Los productos reacondicionados o de segunda mano, indicados como tales en su ficha, están cubiertos al menos 1 año.

Durante los **dos primeros años**, se presume que el defecto ya existía en la entrega: no tiene que demostrarlo.

## Qué cubre la garantía

- El producto no funciona o se avería en condiciones normales de uso.
- No corresponde a la descripción de su ficha (características, modelo, color).
- Llegó incompleto o dañado.

No cubre el desgaste normal ni los daños causados por caídas, golpes, líquidos, un uso inadecuado o reparaciones realizadas por terceros no autorizados.

## Sus opciones

1. **Reparación** o **sustitución**, a su elección y sin coste (transporte incluido), salvo que una de ellas sea imposible o desproporcionada.
2. Si no es posible o no se resuelve en un plazo razonable: **rebaja del precio** o **reembolso**.

## Cómo usar la garantía

1. Escríbanos desde la página de [Contacto](/es/contacto), asunto «Garantía / servicio técnico», con su número de pedido.
2. Describa el problema y adjunte, si puede, una foto o un vídeo corto.
3. Le respondemos en 2 días laborables con los pasos a seguir y, si hay que enviarlo, una etiqueta prepagada.
4. Tras el diagnóstico, el producto se repara, se sustituye o se reembolsa. Una reparación en garantía la amplía un año para el defecto reparado.

Si el producto se dañó durante el transporte, avísenos **en 48 horas** desde la recepción.

## Garantía del fabricante

Muchas marcas ofrecen además una garantía comercial o un servicio de asistencia técnica (SAT) en España. Se suma a la garantía legal, sin sustituirla. Los datos de contacto figuran en las instrucciones o en la web del fabricante; también podemos orientarle.

## Piezas de repuesto

El fabricante debe garantizar repuestos durante 10 años desde que el producto deja de fabricarse (artículo 127 del TRLGDCU). Contáctenos para cualquier solicitud de piezas.`,
};

export const PAYMENT_BODY: Body = {
  fr: `## Moyens de paiement acceptés

| Moyen | Disponibilité |
|---|---|
| Carte bancaire Visa, Mastercard, American Express | Disponible |
| PayPal | Bientôt disponible |
| Bizum | Bientôt disponible |
| Apple Pay, Google Pay | Bientôt disponible |

Les moyens réellement proposés pour votre commande sont affichés à l’étape **Paiement**.

## Quand êtes-vous débité ?

Le montant total (produits, livraison, IVA comprise) est débité à la validation de la commande. Les articles vous sont réservés pendant 30 minutes, le temps du paiement. Si le paiement échoue ou est abandonné, aucune somme n’est prélevée et vous pouvez réessayer depuis la page de résultat.

## Sécurité

- Le paiement est traité par un **prestataire certifié PCI DSS** ; NOVAVOX ne voit ni ne conserve jamais le numéro complet de votre carte.
- Toutes les pages du site sont chiffrées (**HTTPS**).
- Votre banque peut vous demander une confirmation (**3D Secure**) dans son application ou par SMS, comme l’exige la directive européenne DSP2.
- Nous ne vous demanderons jamais vos coordonnées bancaires par e-mail, téléphone ou message.

## Facture

La facture, à votre nom et avec votre DNI/NIE/NIF, est disponible dans le détail de la commande de votre [espace client](/fr/compte/commandes), ou sur demande depuis la page [Contact](/fr/contact).

## Un problème de paiement ?

Vérifiez la date d’expiration et le plafond de votre carte, puis réessayez. Si le refus persiste, contactez votre banque ou écrivez-nous : nous ne voyons pas le motif exact du refus, qui dépend de votre banque.

## Remboursements

Un remboursement (rétractation, annulation, garantie) est toujours effectué sur le moyen de paiement utilisé lors de la commande.`,

  es: `## Medios de pago aceptados

| Medio | Disponibilidad |
|---|---|
| Tarjeta Visa, Mastercard, American Express | Disponible |
| PayPal | Próximamente |
| Bizum | Próximamente |
| Apple Pay, Google Pay | Próximamente |

Los medios disponibles para su pedido se muestran en el paso **Pago**.

## ¿Cuándo se realiza el cargo?

El importe total (productos, envío e IVA incluido) se carga al confirmar el pedido. Los artículos quedan reservados 30 minutos mientras realiza el pago. Si el pago falla o se abandona, no se cobra nada y puede volver a intentarlo desde la página de resultado.

## Seguridad

- El pago lo procesa un **proveedor certificado PCI DSS**; NOVAVOX nunca ve ni guarda el número completo de su tarjeta.
- Todas las páginas del sitio están cifradas (**HTTPS**).
- Su banco puede pedirle una confirmación (**3D Secure**) en su aplicación o por SMS, como exige la directiva europea PSD2.
- Nunca le pediremos sus datos bancarios por correo electrónico, teléfono o mensaje.

## Factura

La factura, a su nombre y con su DNI/NIE/NIF, está disponible en el detalle del pedido de su [área de cliente](/es/cuenta/pedidos), o bajo petición desde la página de [Contacto](/es/contacto).

## ¿Problemas con el pago?

Compruebe la fecha de caducidad y el límite de su tarjeta y vuelva a intentarlo. Si el rechazo continúa, contacte con su banco o escríbanos: no vemos el motivo exacto del rechazo, que depende de su banco.

## Reembolsos

Los reembolsos (desistimiento, cancelación, garantía) se realizan siempre con el medio de pago utilizado en el pedido.`,
};

export const COOKIES_BODY: Body = {
  fr: `Un cookie est un petit fichier enregistré par votre navigateur. Le stockage local (localStorage) fonctionne de la même manière. Cette page explique ce que NOVAVOX enregistre sur votre appareil et pourquoi (article 22.2 de la LSSI-CE).

## Ce que nous utilisons

Uniquement des éléments **techniques**, indispensables au fonctionnement du site. Ils sont exemptés de consentement et ne servent ni à la publicité ni au suivi d’audience.

| Élément | Type | Rôle | Durée |
|---|---|---|---|
| Session | Cookie propre | Vous garder connecté et protéger les formulaires | Jusqu’à la déconnexion |
| Panier | Cookie propre | Conserver le contenu de votre panier | 30 jours |
| Langue et marché | Cookie propre | Mémoriser la langue et le pays de livraison | 12 mois |
| Favoris et comparateur | Stockage local | Garder vos favoris et produits comparés sans compte | Jusqu’à suppression |
| Consultés récemment | Stockage local | Afficher les derniers produits vus | Jusqu’à suppression |

## Ce que nous n’utilisons pas

Aucun cookie publicitaire, de réseau social ou de mesure d’audience tiers n’est déposé. Si nous en ajoutions, un bandeau vous demanderait d’abord votre accord, avec les choix **Accepter**, **Refuser** et **Paramétrer**, aussi simples l’un que l’autre, et cette page serait mise à jour.

## Supprimer ou bloquer les cookies

Vous pouvez supprimer les cookies et le stockage local à tout moment dans les réglages de votre navigateur (rubrique « Confidentialité » ou « Données de navigation »). Bloquer les cookies techniques empêche la connexion et vide le panier.

## En savoir plus

Le traitement de vos données personnelles est décrit dans la [Politique de confidentialité](/fr/page/confidentialite).`,

  es: `Una cookie es un pequeño archivo que guarda su navegador. El almacenamiento local (localStorage) funciona de forma parecida. Esta página explica qué guarda NOVAVOX en su dispositivo y por qué (artículo 22.2 de la LSSI-CE).

## Qué utilizamos

Solo elementos **técnicos**, imprescindibles para que el sitio funcione. Están exentos de consentimiento y no se usan para publicidad ni para medir la audiencia.

| Elemento | Tipo | Finalidad | Duración |
|---|---|---|---|
| Sesión | Cookie propia | Mantener la sesión iniciada y proteger los formularios | Hasta cerrar sesión |
| Carrito | Cookie propia | Conservar el contenido del carrito | 30 días |
| Idioma y mercado | Cookie propia | Recordar el idioma y el país de entrega | 12 meses |
| Favoritos y comparador | Almacenamiento local | Guardar favoritos y productos comparados sin cuenta | Hasta su eliminación |
| Vistos recientemente | Almacenamiento local | Mostrar los últimos productos vistos | Hasta su eliminación |

## Qué no utilizamos

No se instalan cookies publicitarias, de redes sociales ni de medición de audiencia de terceros. Si las añadiéramos, un aviso le pediría antes su consentimiento, con las opciones **Aceptar**, **Rechazar** y **Configurar**, igual de sencillas, y esta página se actualizaría.

## Eliminar o bloquear las cookies

Puede eliminar las cookies y el almacenamiento local en cualquier momento desde la configuración de su navegador (sección «Privacidad» o «Datos de navegación»). Bloquear las cookies técnicas impide iniciar sesión y vacía el carrito.

## Más información

El tratamiento de sus datos personales se describe en la [Política de privacidad](/es/pagina/privacidad).`,
};

export const FAQ_BODY: Body = {
  fr: `Vous trouverez ici les réponses aux questions les plus fréquentes. Si la vôtre n’y figure pas, écrivez-nous depuis la page [Contact](/fr/contact) : nous répondons du lundi au vendredi, de 9 h à 18 h.

## Commandes

### Faut-il créer un compte pour commander ?

Non, vous pouvez commander sans compte. Avec un compte, vous retrouvez vos commandes, vos retours, vos favoris et vos adresses pour commander plus vite.

### Pourquoi me demande-t-on mon DNI, NIE ou NIF ?

Il figure sur la facture, comme l’exige la réglementation espagnole, et le transporteur peut le demander à la livraison.

### Comment suivre ma commande ?

Dans votre espace client, rubrique [Commandes](/fr/compte/commandes), ou grâce au lien reçu par e-mail si vous avez commandé sans compte.

### Puis-je modifier ou annuler ma commande ?

Tant qu’elle n’est pas expédiée, écrivez-nous au plus vite avec votre numéro de commande. Une fois expédiée, il faut passer par un retour.

## Livraison

### Où livrez-vous ?

En Espagne péninsulaire et aux îles Baléares. Les Canaries, Ceuta et Melilla ne sont pas encore desservies.

### Quels sont les délais et les frais ?

- **Standard** : 3 à 5 jours ouvrés, 4,90 €, **offerte dès 60 €**.
- **Express** : 1 à 2 jours ouvrés, 12,90 €.

Tous les détails sont dans [Livraison](/fr/page/livraison-et-retours).

### Mon colis a du retard.

Vérifiez le suivi dans votre espace client. Au-delà de 2 jours ouvrés de retard, contactez-nous avec votre numéro de commande.

## Retours et garanties

### Puis-je retourner un article ?

Oui, dans les **14 jours après la réception**, depuis [Mes commandes](/fr/compte/commandes). Voir [Retours et remboursements](/fr/page/retours-et-remboursements).

### Quand serai-je remboursé ?

Au plus tard 14 jours après votre demande, sur le moyen de paiement utilisé.

### Mon produit est en panne.

Il est couvert par la garantie légale de 3 ans. Voir [Garanties et SAV](/fr/page/garanties-et-sav).

## Paiement et prix

### Quels moyens de paiement acceptez-vous ?

La carte bancaire (Visa, Mastercard, American Express). PayPal, Bizum, Apple Pay et Google Pay arrivent bientôt. Voir [Paiement sécurisé](/fr/page/paiement-securise).

### Les prix incluent-ils l’IVA ?

Oui. Tous les prix sont en euros, IVA comprise (21 %). Les frais de livraison s’ajoutent et sont affichés avant le paiement.

## Compte

### J’ai oublié mon mot de passe.

Sur la page de connexion, choisissez **Mot de passe oublié ?** : un lien de réinitialisation vous est envoyé par e-mail.

### À quoi servent les favoris et le comparateur ?

Le cœur d’une fiche ajoute le produit à vos **favoris**. Le **comparateur** affiche côte à côte les caractéristiques de plusieurs produits.

### Comment supprimer mon compte ?

Écrivez-nous depuis la page [Contact](/fr/contact). Vos données sont supprimées, sauf celles que la loi nous oblige à conserver (factures).`,

  es: `Aquí encontrará las respuestas a las preguntas más frecuentes. Si la suya no aparece, escríbanos desde la página de [Contacto](/es/contacto): respondemos de lunes a viernes, de 9 a 18 h.

## Pedidos

### ¿Necesito una cuenta para comprar?

No, puede comprar sin cuenta. Con una cuenta, encontrará sus pedidos, devoluciones, favoritos y direcciones para comprar más rápido.

### ¿Por qué me piden el DNI, NIE o NIF?

Figura en la factura, como exige la normativa española, y el transportista puede solicitarlo en la entrega.

### ¿Cómo sigo mi pedido?

En su área de cliente, sección [Pedidos](/es/cuenta/pedidos), o con el enlace recibido por correo si compró sin cuenta.

### ¿Puedo modificar o cancelar mi pedido?

Mientras no se haya enviado, escríbanos cuanto antes con su número de pedido. Una vez enviado, deberá hacer una devolución.

## Envíos

### ¿Dónde enviáis?

A la España peninsular y a las Islas Baleares. Por ahora no enviamos a Canarias, Ceuta ni Melilla.

### ¿Cuáles son los plazos y los gastos?

- **Estándar**: 3 a 5 días laborables, 4,90 €, **gratis desde 60 €**.
- **Express**: 1 a 2 días laborables, 12,90 €.

Todos los detalles en [Envíos](/es/pagina/envios-y-devoluciones).

### Mi paquete se retrasa.

Consulte el seguimiento en su área de cliente. Si el retraso supera 2 días laborables, contáctenos con su número de pedido.

## Devoluciones y garantías

### ¿Puedo devolver un artículo?

Sí, en los **14 días siguientes a la recepción**, desde [Mis pedidos](/es/cuenta/pedidos). Consulte [Devoluciones y reembolsos](/es/pagina/devoluciones-y-reembolsos).

### ¿Cuándo recibiré el reembolso?

Como máximo 14 días después de su solicitud, con el medio de pago utilizado.

### Mi producto se ha averiado.

Está cubierto por la garantía legal de 3 años. Consulte [Garantías y servicio técnico](/es/pagina/garantias-y-servicio-tecnico).

## Pago y precios

### ¿Qué medios de pago aceptáis?

Tarjeta (Visa, Mastercard, American Express). PayPal, Bizum, Apple Pay y Google Pay llegarán pronto. Consulte [Pago seguro](/es/pagina/pago-seguro).

### ¿Los precios incluyen IVA?

Sí. Todos los precios están en euros con IVA incluido (21 %). Los gastos de envío se suman y se muestran antes del pago.

## Cuenta

### He olvidado mi contraseña.

En la página de inicio de sesión, elija **¿Ha olvidado su contraseña?**: recibirá un enlace por correo para restablecerla.

### ¿Para qué sirven los favoritos y el comparador?

El corazón de una ficha añade el producto a sus **favoritos**. El **comparador** muestra lado a lado las características de varios productos.

### ¿Cómo elimino mi cuenta?

Escríbanos desde la página de [Contacto](/es/contacto). Sus datos se eliminan, salvo los que la ley nos obliga a conservar (facturas).`,
};

/** Toutes les pages éditoriales : clé technique, [slug, titre] par langue, contenu. */
export const CONTENT_PAGES: Array<{ key: string; fr: [string, string]; es: [string, string]; body: Body }> = [
  { key: 'about', fr: ['a-propos', 'À propos de NOVAVOX'], es: ['sobre-nosotros', 'Sobre NOVAVOX'], body: ABOUT_BODY },
  { key: 'faq', fr: ['faq', 'Questions fréquentes'], es: ['preguntas-frecuentes', 'Preguntas frecuentes'], body: FAQ_BODY },
  { key: 'shipping', fr: ['livraison-et-retours', 'Livraison'], es: ['envios-y-devoluciones', 'Envíos'], body: SHIPPING_BODY },
  { key: 'returns', fr: ['retours-et-remboursements', 'Retours et remboursements'], es: ['devoluciones-y-reembolsos', 'Devoluciones y reembolsos'], body: RETURNS_BODY },
  { key: 'warranty', fr: ['garanties-et-sav', 'Garanties et SAV'], es: ['garantias-y-servicio-tecnico', 'Garantías y servicio técnico'], body: WARRANTY_BODY },
  { key: 'payment', fr: ['paiement-securise', 'Paiement sécurisé'], es: ['pago-seguro', 'Pago seguro'], body: PAYMENT_BODY },
  { key: 'legal', fr: ['mentions-legales', 'Mentions légales'], es: ['aviso-legal', 'Aviso legal'], body: LEGAL_BODY },
  { key: 'terms', fr: ['conditions-generales-de-vente', 'Conditions générales de vente'], es: ['condiciones-generales-de-venta', 'Condiciones generales de venta'], body: TERMS_BODY },
  { key: 'privacy', fr: ['confidentialite', 'Politique de confidentialité'], es: ['privacidad', 'Política de privacidad'], body: PRIVACY_BODY },
  { key: 'cookies', fr: ['cookies', 'Politique de cookies'], es: ['politica-de-cookies', 'Política de cookies'], body: COOKIES_BODY },
];
