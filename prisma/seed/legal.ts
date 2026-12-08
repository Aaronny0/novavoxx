// Pages légales de la boutique (droit espagnol : LSSI-CE, RGPD / LOPDGDD, TRLGDCU).
// Les champs entre crochets « [à compléter] » sont les informations de la société, à fournir par NOVAVOX :
// raison sociale, NIF, siège, inscription au registre du commerce, e-mail et téléphone du service client.
// Les conditions commerciales reprennent la configuration réelle de la boutique :
// livraison en Péninsule et aux Baléares, standard 4,90 € (offerte dès 60 €, 3–5 j), express 12,90 € (1–2 j),
// paiement par carte, rétractation 14 jours, garantie légale 3 ans, prix TTC (IVA 21 %).

export const COMPANY_FR = {
  name: '[à compléter : raison sociale]',
  nif: '[à compléter : NIF]',
  address: '[à compléter : adresse du siège]',
  registry: '[à compléter : Registro Mercantil, tome, folio, feuille, inscription]',
  email: '[à compléter : e-mail du service client]',
  phone: '[à compléter : téléphone du service client]',
};
export const COMPANY_ES = {
  name: '[por completar: razón social]',
  nif: '[por completar: NIF]',
  address: '[por completar: domicilio social]',
  registry: '[por completar: Registro Mercantil, tomo, folio, hoja, inscripción]',
  email: '[por completar: correo del servicio de atención al cliente]',
  phone: '[por completar: teléfono del servicio de atención al cliente]',
};


export const LEGAL_BODY = {
  fr: `Conformément à l’article 10 de la loi espagnole 34/2002 du 11 juillet sur les services de la société de l’information et du commerce électronique (LSSI-CE), voici les informations relatives à l’éditeur du site.

## Éditeur du site

- **Raison sociale** : ${COMPANY_FR.name}
- **Nom commercial** : NOVAVOX
- **NIF** : ${COMPANY_FR.nif}
- **Siège social** : ${COMPANY_FR.address}
- **Inscription** : ${COMPANY_FR.registry}
- **E-mail** : ${COMPANY_FR.email}
- **Téléphone** : ${COMPANY_FR.phone}

## Objet du site

Le site NOVAVOX est une boutique en ligne qui vend aux particuliers des produits d’électronique, de mode, de maison, de beauté, de sport et de loisirs, livrés en Espagne péninsulaire et aux îles Baléares. Les conditions d’achat sont décrites dans les [Conditions générales de vente](/fr/page/conditions-generales-de-vente).

## Conditions d’utilisation

L’accès au site est libre et gratuit. En le parcourant, vous vous engagez à l’utiliser de façon licite, sans porter atteinte aux droits de NOVAVOX ou de tiers, et sans tenter d’en perturber le fonctionnement (introduction de virus, accès non autorisé aux systèmes, extraction massive de contenus, etc.).

La création d’un compte client est facultative. Vous êtes responsable de la confidentialité de votre mot de passe et des informations que vous saisissez, qui doivent être exactes et à jour.

## Propriété intellectuelle

La marque NOVAVOX, le logo, la charte graphique, les textes et l’organisation du site sont la propriété de ${COMPANY_FR.name} ou utilisés avec l’autorisation de leurs titulaires. Les photographies et descriptions des produits peuvent appartenir à leurs fabricants respectifs. Toute reproduction, distribution ou transformation sans autorisation écrite est interdite, sauf usage strictement privé.

## Responsabilité

NOVAVOX veille à l’exactitude des informations publiées (caractéristiques, prix, disponibilité) et corrige toute erreur dès qu’elle en a connaissance. NOVAVOX ne peut garantir l’absence totale d’interruption du site et n’est pas responsable du contenu des sites tiers vers lesquels des liens peuvent renvoyer.

## Données personnelles et cookies

Le traitement de vos données est décrit dans la [Politique de confidentialité](/fr/page/confidentialite), qui comprend la politique de cookies.

## Droit applicable

Le présent avis légal est régi par le droit espagnol. Pour les consommateurs, les tribunaux compétents sont ceux de leur domicile.`,

  es: `En cumplimiento del artículo 10 de la Ley 34/2002, de 11 de julio, de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE), se facilitan los datos del titular de este sitio web.

## Titular del sitio web

- **Razón social**: ${COMPANY_ES.name}
- **Nombre comercial**: NOVAVOX
- **NIF**: ${COMPANY_ES.nif}
- **Domicilio social**: ${COMPANY_ES.address}
- **Datos registrales**: ${COMPANY_ES.registry}
- **Correo electrónico**: ${COMPANY_ES.email}
- **Teléfono**: ${COMPANY_ES.phone}

## Objeto del sitio web

NOVAVOX es una tienda en línea que vende a consumidores productos de electrónica, moda, hogar, belleza, deporte y ocio, con entrega en la España peninsular y en las Islas Baleares. Las condiciones de compra se describen en las [Condiciones generales de venta](/es/pagina/condiciones-generales-de-venta).

## Condiciones de uso

El acceso al sitio es libre y gratuito. Al utilizarlo, usted se compromete a hacerlo de forma lícita, sin vulnerar los derechos de NOVAVOX ni de terceros y sin intentar alterar su funcionamiento (introducción de virus, accesos no autorizados, extracción masiva de contenidos, etc.).

La creación de una cuenta de cliente es opcional. Usted es responsable de la confidencialidad de su contraseña y de que los datos que facilite sean veraces y estén actualizados.

## Propiedad intelectual e industrial

La marca NOVAVOX, el logotipo, el diseño, los textos y la estructura del sitio son propiedad de ${COMPANY_ES.name} o se utilizan con autorización de sus titulares. Las fotografías y descripciones de los productos pueden pertenecer a sus respectivos fabricantes. Queda prohibida su reproducción, distribución o transformación sin autorización escrita, salvo para uso estrictamente privado.

## Responsabilidad

NOVAVOX procura la exactitud de la información publicada (características, precios, disponibilidad) y corrige cualquier error en cuanto tiene conocimiento de él. NOVAVOX no puede garantizar la ausencia total de interrupciones del sitio y no se hace responsable del contenido de sitios de terceros enlazados.

## Datos personales y cookies

El tratamiento de sus datos se describe en la [Política de privacidad](/es/pagina/privacidad), que incluye la política de cookies.

## Legislación aplicable

Este aviso legal se rige por la legislación española. Para los consumidores, serán competentes los juzgados y tribunales de su domicilio.`,
};

export const TERMS_BODY = {
  fr: `Les présentes conditions générales de vente (CGV) régissent les achats effectués sur le site NOVAVOX par des consommateurs. Elles sont conformes au décret royal législatif 1/2007 (texte refondu de la loi générale pour la défense des consommateurs et des usagers, TRLGDCU) et à la LSSI-CE. Elles sont disponibles en français et en espagnol ; le contrat est conclu dans la langue choisie lors de la commande.

## 1. Vendeur

${COMPANY_FR.name} (NOVAVOX), NIF ${COMPANY_FR.nif}, ${COMPANY_FR.address}. Service client : ${COMPANY_FR.email} · ${COMPANY_FR.phone}.

## 2. Produits

Les caractéristiques essentielles de chaque produit sont présentées sur sa fiche. Les photographies sont aussi fidèles que possible mais n’ont pas de valeur contractuelle pour les détails de couleur ou d’échelle. La disponibilité est indiquée sur chaque fiche ; certains produits sont expédiés « sur commande », avec le délai précisé avant l’achat.

## 3. Prix

Les prix sont indiqués en euros, **IVA comprise** (21 % pour les livraisons en Espagne péninsulaire et aux Baléares). Les frais de livraison s’ajoutent et sont affichés avant la validation de la commande. Le prix applicable est celui affiché au moment de la commande. En cas d’erreur de prix manifeste, NOVAVOX vous en informe et vous pouvez confirmer la commande au bon prix ou l’annuler sans frais.

## 4. Commande

1. Ajoutez les produits au panier, puis choisissez « Choisir ma livraison ».
2. Indiquez votre adresse de livraison, votre **DNI, NIE ou NIF** (nécessaire à la facture et au transporteur) et votre téléphone.
3. Choisissez le mode de livraison, puis le moyen de paiement.
4. Vérifiez le récapitulatif, acceptez les présentes CGV et cliquez sur « Commander et payer ».

Le contrat est conclu à la confirmation du paiement. Vous recevez un e-mail de confirmation récapitulant la commande ; la facture est disponible dans votre espace client ou sur demande. NOVAVOX conserve le document électronique de la commande, consultable depuis votre espace client.

Les articles sont réservés pendant 30 minutes après la validation, le temps du paiement.

## 5. Paiement

Le paiement s’effectue par carte bancaire (Visa, Mastercard, American Express) via un prestataire de paiement sécurisé. NOVAVOX n’a jamais accès aux numéros complets de votre carte. Le montant est débité à la validation de la commande.

## 6. Livraison

- **Zone** : Espagne péninsulaire et îles Baléares. Les Canaries, Ceuta et Melilla ne sont pas desservies pour le moment (territoires hors IVA soumis à des formalités douanières).
- **Livraison standard** : 3 à 5 jours ouvrés, 4,90 €, **offerte dès 60 €** d’achat.
- **Livraison express** : 1 à 2 jours ouvrés, 12,90 €.
- Pour les produits « sur commande », le délai indiqué sur la fiche s’ajoute.

Le délai maximal de livraison est de 30 jours à compter de la commande. En cas de retard au-delà, vous pouvez annuler la commande et être remboursé sans délai. Vérifiez l’état du colis à la réception et signalez toute anomalie au transporteur et à notre service client dans les meilleurs délais.

## 7. Droit de rétractation (14 jours)

Vous disposez de **14 jours naturels à compter de la réception** du produit pour vous rétracter, sans avoir à vous justifier (articles 102 et suivants du TRLGDCU).

- **Comment** : depuis votre espace client (Commandes → Demander un retour), ou par e-mail à ${COMPANY_FR.email} avec votre numéro de commande. Vous pouvez utiliser le formulaire type ci-dessous, sans obligation.
- **Renvoi** : renvoyez le produit au plus tard 14 jours après nous avoir informés de votre décision. Les frais de retour sont à votre charge, sauf produit défectueux ou erreur de notre part.
- **Remboursement** : sous 14 jours à compter de votre demande, par le même moyen de paiement, frais de livraison initiaux inclus (dans la limite du tarif standard). NOVAVOX peut différer le remboursement jusqu’à réception du produit ou de la preuve de son expédition.
- **État du produit** : vous pouvez l’examiner comme en magasin. Une dépréciation due à une manipulation excessive peut être déduite du remboursement.

**Exceptions** (article 103 du TRLGDCU) : produits personnalisés ou faits sur mesure ; produits descellés après livraison qui ne peuvent être renvoyés pour des raisons d’hygiène ou de santé ; enregistrements audio, vidéo ou logiciels descellés ; produits périssables.

**Formulaire de rétractation** : « À l’attention de ${COMPANY_FR.name}, ${COMPANY_FR.address}, ${COMPANY_FR.email} : je vous notifie par la présente ma rétractation du contrat portant sur la vente du bien ci-dessous : [produit], commandé le [date] / reçu le [date], nom, adresse, date. »

## 8. Garantie légale

Tous les produits neufs bénéficient de la **garantie légale de conformité de 3 ans** à compter de la livraison (articles 114 et suivants du TRLGDCU). Les produits d’occasion ou reconditionnés, lorsqu’ils sont signalés comme tels, bénéficient d’une garantie d’au moins 1 an. Pendant les deux premières années, tout défaut est présumé exister à la livraison.

En cas de défaut, vous pouvez obtenir la réparation ou le remplacement du produit, sans frais ; à défaut, une réduction du prix ou la résolution du contrat. Contactez le service client avec votre numéro de commande et, si possible, une photo du défaut. Cette garantie s’ajoute aux éventuelles garanties commerciales des fabricants.

## 9. Service client et réclamations

Pour toute question ou réclamation : page [Contact](/fr/contact), ${COMPANY_FR.email} ou ${COMPANY_FR.phone}. NOVAVOX répond dans un délai maximal d’un mois. Des feuilles de réclamation officielles (hojas de reclamaciones) sont disponibles sur demande. Vous pouvez également vous adresser aux services de consommation de votre communauté autonome ou au Système arbitral de consommation.

## 10. Données personnelles

Vos données sont traitées conformément à la [Politique de confidentialité](/fr/page/confidentialite).

## 11. Droit applicable

Les présentes CGV sont soumises au droit espagnol. En cas de litige, le consommateur peut saisir les tribunaux de son domicile.`,

  es: `Las presentes condiciones generales de venta regulan las compras realizadas por consumidores en el sitio NOVAVOX. Se ajustan al Real Decreto Legislativo 1/2007, por el que se aprueba el texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios (TRLGDCU), y a la LSSI-CE. Están disponibles en español y en francés; el contrato se formaliza en el idioma elegido al hacer el pedido.

## 1. Vendedor

${COMPANY_ES.name} (NOVAVOX), NIF ${COMPANY_ES.nif}, ${COMPANY_ES.address}. Atención al cliente: ${COMPANY_ES.email} · ${COMPANY_ES.phone}.

## 2. Productos

Las características esenciales de cada producto se presentan en su ficha. Las fotografías son lo más fieles posible, pero no tienen valor contractual en cuanto a detalles de color o escala. La disponibilidad se indica en cada ficha; algunos productos se envían «bajo pedido», con el plazo indicado antes de la compra.

## 3. Precios

Los precios se indican en euros, **IVA incluido** (21 % para entregas en la España peninsular y Baleares). Los gastos de envío se añaden y se muestran antes de confirmar el pedido. El precio aplicable es el mostrado en el momento del pedido. En caso de error manifiesto en el precio, NOVAVOX se lo comunicará y podrá confirmar el pedido con el precio correcto o anularlo sin coste.

## 4. Pedido

1. Añada los productos a la cesta y pulse «Elegir el envío».
2. Indique su dirección de entrega, su **DNI, NIE o NIF** (necesario para la factura y el transportista) y su teléfono.
3. Elija el método de envío y el medio de pago.
4. Revise el resumen, acepte estas condiciones y pulse «Pedir y pagar».

El contrato se perfecciona con la confirmación del pago. Recibirá un correo de confirmación con el resumen del pedido; la factura está disponible en su área de cliente o previa solicitud. NOVAVOX archiva el documento electrónico del pedido, accesible desde su área de cliente.

Los artículos quedan reservados durante 30 minutos tras la validación, mientras se realiza el pago.

## 5. Pago

El pago se realiza con tarjeta bancaria (Visa, Mastercard, American Express) a través de un proveedor de pagos seguro. NOVAVOX nunca tiene acceso al número completo de su tarjeta. El importe se carga al confirmar el pedido.

## 6. Envío

- **Zona**: España peninsular e Islas Baleares. Por el momento no se realizan envíos a Canarias, Ceuta y Melilla (territorios fuera del ámbito del IVA sujetos a trámites aduaneros).
- **Envío estándar**: de 3 a 5 días laborables, 4,90 €, **gratuito a partir de 60 €** de compra.
- **Envío exprés**: de 1 a 2 días laborables, 12,90 €.
- En los productos «bajo pedido» se suma el plazo indicado en la ficha.

El plazo máximo de entrega es de 30 días desde el pedido. Si se supera, podrá anular el pedido y obtener el reembolso sin demora. Compruebe el estado del paquete al recibirlo y comunique cualquier incidencia al transportista y a nuestro servicio de atención al cliente lo antes posible.

## 7. Derecho de desistimiento (14 días)

Dispone de **14 días naturales desde la recepción** del producto para desistir del contrato sin necesidad de justificación (artículos 102 y siguientes del TRLGDCU).

- **Cómo**: desde su área de cliente (Pedidos → Solicitar una devolución) o por correo a ${COMPANY_ES.email} indicando su número de pedido. Puede utilizar el modelo de formulario siguiente, aunque no es obligatorio.
- **Devolución**: envíe el producto como máximo 14 días después de comunicarnos su decisión. Los gastos de devolución corren de su cuenta, salvo producto defectuoso o error nuestro.
- **Reembolso**: en un plazo de 14 días desde su solicitud, por el mismo medio de pago, incluidos los gastos de envío iniciales (hasta el importe de la tarifa estándar). NOVAVOX podrá retener el reembolso hasta recibir el producto o la prueba de su envío.
- **Estado del producto**: puede examinarlo como lo haría en una tienda. La depreciación derivada de una manipulación excesiva podrá descontarse del reembolso.

**Excepciones** (artículo 103 del TRLGDCU): productos personalizados o confeccionados a medida; productos precintados que, por razones de higiene o salud, no sean aptos para ser devueltos una vez desprecintados; grabaciones de audio o vídeo y programas informáticos desprecintados; productos perecederos.

**Modelo de formulario de desistimiento**: «A la atención de ${COMPANY_ES.name}, ${COMPANY_ES.address}, ${COMPANY_ES.email}: por la presente le comunico que desisto de mi contrato de venta del siguiente bien: [producto], pedido el [fecha] / recibido el [fecha], nombre, dirección, fecha.»

## 8. Garantía legal

Todos los productos nuevos cuentan con la **garantía legal de conformidad de 3 años** desde la entrega (artículos 114 y siguientes del TRLGDCU). Los productos de segunda mano o reacondicionados, cuando se indiquen como tales, cuentan con una garantía mínima de 1 año. Durante los dos primeros años se presume que cualquier falta de conformidad ya existía en el momento de la entrega.

Ante una falta de conformidad, puede exigir la reparación o la sustitución del producto, sin coste; en su defecto, la rebaja del precio o la resolución del contrato. Contacte con el servicio de atención al cliente indicando su número de pedido y, si es posible, una foto del defecto. Esta garantía es independiente de las garantías comerciales de los fabricantes.

## 9. Atención al cliente y reclamaciones

Para cualquier consulta o reclamación: página de [Contacto](/es/contacto), ${COMPANY_ES.email} o ${COMPANY_ES.phone}. NOVAVOX responde en un plazo máximo de un mes. Hay hojas de reclamaciones oficiales a su disposición previa solicitud. También puede dirigirse a los servicios de consumo de su comunidad autónoma o al Sistema Arbitral de Consumo.

## 10. Datos personales

Sus datos se tratan conforme a la [Política de privacidad](/es/pagina/privacidad).

## 11. Legislación aplicable

Estas condiciones se rigen por la legislación española. En caso de controversia, el consumidor podrá acudir a los juzgados y tribunales de su domicilio.`,
};

export const PRIVACY_BODY = {
  fr: `NOVAVOX traite vos données personnelles conformément au règlement (UE) 2016/679 (RGPD) et à la loi organique espagnole 3/2018 sur la protection des données et la garantie des droits numériques (LOPDGDD).

## 1. Responsable du traitement

${COMPANY_FR.name} (NOVAVOX), NIF ${COMPANY_FR.nif}, ${COMPANY_FR.address}. Contact pour toute question sur vos données : ${COMPANY_FR.email}.

## 2. Données collectées

- **Identité et contact** : nom, prénom, e-mail, téléphone.
- **Livraison et facturation** : adresses, **DNI, NIE ou NIF** (obligatoire pour la facture et demandé par les transporteurs en Espagne).
- **Compte** : identifiants (le mot de passe est conservé sous forme chiffrée irréversible), préférences de langue et de communication.
- **Commandes** : produits achetés, montants, mode de livraison, suivi, retours.
- **Paiement** : seul le résultat du paiement et une référence de transaction ; les données de carte sont traitées exclusivement par le prestataire de paiement.
- **Utilisation du compte** : favoris, produits consultés lorsque vous êtes connecté, avis publiés, messages envoyés au service client.
- **Données techniques** : adresse IP et journaux de sécurité (prévention de la fraude et des abus).

## 3. Finalités et bases légales

| Finalité | Base légale |
|---|---|
| Traiter et livrer vos commandes, gérer retours et garanties | Exécution du contrat (art. 6.1.b RGPD) |
| Gérer votre compte client | Exécution du contrat |
| Répondre à vos demandes au service client | Exécution du contrat / intérêt légitime |
| Facturation, comptabilité, obligations fiscales | Obligation légale (art. 6.1.c RGPD) |
| Sécurité du site et prévention de la fraude | Intérêt légitime (art. 6.1.f RGPD) |
| Envoi d’offres par e-mail | Consentement (art. 6.1.a RGPD), retirable à tout moment |
| Publication de vos avis produits | Consentement |

Aucune décision automatisée produisant des effets juridiques n’est prise à votre égard.

## 4. Durées de conservation

- Données de commande et factures : **6 ans** (Code de commerce espagnol, art. 30) et délais de prescription fiscale.
- Compte client : jusqu’à sa suppression, puis archivage limité aux obligations légales.
- Offres par e-mail : jusqu’au retrait de votre consentement.
- Journaux de sécurité : 12 mois au maximum.

## 5. Destinataires

Vos données ne sont jamais vendues. Elles sont communiquées uniquement aux prestataires nécessaires, liés par contrat et agissant sur instruction de NOVAVOX : prestataire de paiement, transporteurs, hébergeur du site et de la base de données, service d’envoi d’e-mails, ainsi qu’aux administrations lorsque la loi l’exige (administration fiscale, juges). En cas de transfert hors de l’Espace économique européen, il est encadré par les garanties prévues par le RGPD (décision d’adéquation ou clauses contractuelles types).

## 6. Vos droits

Vous pouvez à tout moment exercer vos droits d’**accès, de rectification, d’effacement, d’opposition, de limitation et de portabilité**, et retirer votre consentement, en écrivant à ${COMPANY_FR.email} avec une preuve d’identité. Une partie de vos données est directement modifiable depuis votre espace client (profil, adresses, préférences de notification).

Si vous estimez que vos droits ne sont pas respectés, vous pouvez déposer une réclamation auprès de l’**Agencia Española de Protección de Datos** (AEPD, www.aepd.es).

## 7. Sécurité

Les échanges avec le site sont chiffrés (HTTPS), les mots de passe sont hachés, l’accès aux données est limité au personnel habilité et les actions d’administration sont journalisées.

## 8. Cookies et stockage local

Le site utilise uniquement des cookies et un stockage local **techniques**, nécessaires à son fonctionnement et exemptés de consentement (article 22.2 de la LSSI-CE) :

| Nom / élément | Rôle | Durée |
|---|---|---|
| Session | Vous garder connecté et sécuriser les formulaires | Jusqu’à la déconnexion |
| Panier | Conserver le contenu de votre panier | 30 jours |
| Langue et marché | Mémoriser la langue et le pays de livraison choisis | 12 mois |
| Stockage local (favoris, comparateur) | Garder vos favoris et produits comparés sur cet appareil sans compte | Jusqu’à suppression dans le navigateur |

Aucun cookie publicitaire ni de mesure d’audience n’est déposé. Si de tels outils étaient ajoutés, un bandeau vous demanderait votre consentement préalable, que vous pourriez accepter, refuser ou paramétrer. Vous pouvez supprimer les cookies à tout moment dans les réglages de votre navigateur.

## 9. Mineurs

Le site s’adresse aux personnes majeures. Les personnes de moins de 14 ans ne peuvent pas créer de compte (article 7 de la LOPDGDD).

## 10. Modifications

Cette politique peut être mise à jour ; la date de dernière mise à jour figure en haut de la page.`,

  es: `NOVAVOX trata sus datos personales de conformidad con el Reglamento (UE) 2016/679 (RGPD) y la Ley Orgánica 3/2018, de Protección de Datos Personales y garantía de los derechos digitales (LOPDGDD).

## 1. Responsable del tratamiento

${COMPANY_ES.name} (NOVAVOX), NIF ${COMPANY_ES.nif}, ${COMPANY_ES.address}. Contacto para cualquier cuestión sobre sus datos: ${COMPANY_ES.email}.

## 2. Datos que tratamos

- **Identificación y contacto**: nombre, apellidos, correo electrónico, teléfono.
- **Entrega y facturación**: direcciones, **DNI, NIE o NIF** (obligatorio para la factura y requerido por los transportistas en España).
- **Cuenta**: credenciales (la contraseña se guarda cifrada de forma irreversible), preferencias de idioma y de comunicación.
- **Pedidos**: productos comprados, importes, método de envío, seguimiento, devoluciones.
- **Pago**: solo el resultado del pago y una referencia de la transacción; los datos de la tarjeta los trata exclusivamente el proveedor de pagos.
- **Uso de la cuenta**: favoritos, productos consultados cuando ha iniciado sesión, opiniones publicadas, mensajes enviados al servicio de atención al cliente.
- **Datos técnicos**: dirección IP y registros de seguridad (prevención del fraude y de usos indebidos).

## 3. Finalidades y bases jurídicas

| Finalidad | Base jurídica |
|---|---|
| Tramitar y entregar sus pedidos, gestionar devoluciones y garantías | Ejecución del contrato (art. 6.1.b RGPD) |
| Gestionar su cuenta de cliente | Ejecución del contrato |
| Atender sus consultas | Ejecución del contrato / interés legítimo |
| Facturación, contabilidad y obligaciones fiscales | Obligación legal (art. 6.1.c RGPD) |
| Seguridad del sitio y prevención del fraude | Interés legítimo (art. 6.1.f RGPD) |
| Envío de ofertas por correo electrónico | Consentimiento (art. 6.1.a RGPD), revocable en cualquier momento |
| Publicación de sus opiniones sobre productos | Consentimiento |

No se toman decisiones automatizadas que produzcan efectos jurídicos sobre usted.

## 4. Plazos de conservación

- Datos de pedidos y facturas: **6 años** (artículo 30 del Código de Comercio) y plazos de prescripción tributaria.
- Cuenta de cliente: hasta su supresión; después, conservación bloqueada limitada a las obligaciones legales.
- Ofertas por correo: hasta que retire su consentimiento.
- Registros de seguridad: 12 meses como máximo.

## 5. Destinatarios

Sus datos nunca se venden. Solo se comunican a los proveedores necesarios, vinculados por contrato y que actúan siguiendo instrucciones de NOVAVOX: proveedor de pagos, transportistas, proveedor de alojamiento del sitio y de la base de datos, servicio de envío de correos, así como a las administraciones cuando lo exija la ley (Agencia Tributaria, juzgados). Si se realiza alguna transferencia fuera del Espacio Económico Europeo, se ampara en las garantías del RGPD (decisión de adecuación o cláusulas contractuales tipo).

## 6. Sus derechos

Puede ejercer en cualquier momento sus derechos de **acceso, rectificación, supresión, oposición, limitación y portabilidad**, y retirar su consentimiento, escribiendo a ${COMPANY_ES.email} con una prueba de identidad. Parte de sus datos puede modificarse directamente desde su área de cliente (perfil, direcciones, preferencias de notificación).

Si considera que no se han respetado sus derechos, puede presentar una reclamación ante la **Agencia Española de Protección de Datos** (AEPD, www.aepd.es).

## 7. Seguridad

Las comunicaciones con el sitio están cifradas (HTTPS), las contraseñas se almacenan con hash, el acceso a los datos se limita al personal autorizado y las acciones de administración quedan registradas.

## 8. Cookies y almacenamiento local

El sitio utiliza únicamente cookies y almacenamiento local **técnicos**, necesarios para su funcionamiento y exentos de consentimiento (artículo 22.2 de la LSSI-CE):

| Nombre / elemento | Función | Duración |
|---|---|---|
| Sesión | Mantener la sesión iniciada y proteger los formularios | Hasta cerrar sesión |
| Cesta | Conservar el contenido de su cesta | 30 días |
| Idioma y mercado | Recordar el idioma y el país de entrega elegidos | 12 meses |
| Almacenamiento local (favoritos, comparador) | Guardar sus favoritos y productos comparados en este dispositivo sin cuenta | Hasta que los borre en el navegador |

No se instalan cookies publicitarias ni de medición de audiencia. Si se añadieran estas herramientas, un aviso le pediría su consentimiento previo, que podría aceptar, rechazar o configurar. Puede eliminar las cookies en cualquier momento desde la configuración de su navegador.

## 9. Menores

El sitio está dirigido a personas mayores de edad. Los menores de 14 años no pueden crear una cuenta (artículo 7 de la LOPDGDD).

## 10. Cambios

Esta política puede actualizarse; la fecha de la última actualización figura al principio de la página.`,
};
