import {
  ConditionKind,
  PushRuleActionName,
  PushRuleKind,
  type PushRuleCondition,
  type MatrixClient,
} from 'matrix-js-sdk';
import { lireDisponible } from '../appareil/disponible';
import { pushNatif, type PushNatif } from '../appareil/push-natif';
import { APP_ID_PUSH, URL_PASSERELLE_PUSH } from '../config';
import { TYPE_ANNONCE, TYPE_STATUT } from './evenements';
import { ALERTES_MAX, motifRegle, type Alerte } from '../logique/alertes';
import { rejoindreMur } from './mur';

/*
 * Notifications par Firebase (Google), Android seulement.
 * Le « pusher » Matrix dit au serveur où envoyer un signal ; format « event_id_only » : le signal ne contient
 * AUCUN texte ni nom. La passerelle du serveur le transmet à Google, et le téléphone affiche une notification
 * neutre (« Du nouveau »). Google ne sait donc que « ce téléphone a reçu un signal à telle heure ».
 */

const CLE_PUSHKEY = 'sia.pushkey';
const DELAI_RETRAIT_MS = 5_000;
const NOM_APPLI = 'SIA';
/** Règle de notification des demandes de clients (les règles par défaut ne connaissent pas ce type d'événement). */
const ID_REGLE_DEMANDES = 'sia.demandes';
/** Règle de notification des prestataires qui se rendent disponibles (pour les clients). */
const ID_REGLE_PRESTATAIRES = 'sia.prestataires';

/** Ce que voit l'écran « Mon compte ». `inactif` = navigateur ou pas encore lancé. */
export type StatutNotifications = 'inactif' | 'actif' | 'indisponible' | 'autorisation-refusee';

let statut: StatutNotifications = 'inactif';
const abonnes = new Set<() => void>();
let ecoutes: Array<{ remove: () => Promise<void> }> = [];

function changer(nouveau: StatutNotifications): void {
  if (statut === nouveau) return;
  statut = nouveau;
  abonnes.forEach((a) => a());
}

export function statutNotifications(): StatutNotifications {
  return statut;
}

/** Pour useSyncExternalStore. */
export function surStatutNotifications(action: () => void): () => void {
  abonnes.add(action);
  return () => abonnes.delete(action);
}

function pushkeyMemorisee(): string | null {
  try {
    return localStorage.getItem(CLE_PUSHKEY);
  } catch {
    return null;
  }
}

function memoriser(pushkey: string | null): void {
  try {
    if (pushkey === null) localStorage.removeItem(CLE_PUSHKEY);
    else localStorage.setItem(CLE_PUSHKEY, pushkey);
  } catch {
    // Stockage indisponible : le pusher sera simplement refait à la prochaine ouverture.
  }
}

async function retirerPusher(client: MatrixClient, pushkey: string): Promise<void> {
  await client.setPusher({ kind: null, app_id: APP_ID_PUSH, pushkey } as never);
}

/** Enregistre le pusher pour ce jeton ; retire l'ancien si le jeton a changé. */
async function publierPusher(client: MatrixClient, jeton: string): Promise<void> {
  const ancien = pushkeyMemorisee();
  await client.setPusher({
    kind: 'http',
    app_id: APP_ID_PUSH,
    app_display_name: NOM_APPLI,
    device_display_name: NOM_APPLI,
    lang: 'fr',
    pushkey: jeton,
    data: { url: URL_PASSERELLE_PUSH, format: 'event_id_only' },
    append: false,
  });
  memoriser(jeton);
  if (ancien !== null && ancien !== jeton) {
    await retirerPusher(client, ancien).catch(() => undefined);
  }
}

function arreterEcoutes(): void {
  const anciennes = ecoutes;
  ecoutes = [];
  for (const e of anciennes) void e.remove().catch(() => undefined);
}

async function ecouter(natif: PushNatif, client: MatrixClient): Promise<void> {
  arreterEcoutes();
  ecoutes = [
    // Google donne (ou change) le jeton de ce téléphone : le serveur doit le savoir.
    await natif.addListener('jeton', ({ jeton }) => {
      publierPusher(client, jeton).then(
        () => changer('actif'),
        () => undefined,
      );
    }),
  ];
}

/**
 * Pose (ou retire) une règle « prévenir pour ce type d'événement sur le Mur ». Ne rejette jamais :
 * règle déjà absente, serveur injoignable — elle sera refaite à la prochaine ouverture ou au prochain changement.
 */
async function reglerSurLeMur(
  client: MatrixClient,
  id: string,
  type: string,
  actif: boolean,
): Promise<void> {
  try {
    if (!actif) {
      await client.deletePushRule('global', PushRuleKind.Override, id);
      return;
    }
    const salonMur = await rejoindreMur(client);
    await client.addPushRule('global', PushRuleKind.Override, id, {
      conditions: [
        { kind: ConditionKind.EventMatch, key: 'type', pattern: type },
        { kind: ConditionKind.EventMatch, key: 'room_id', pattern: salonMur },
      ],
      actions: [PushRuleActionName.Notify],
    });
  } catch {
    // Voir le commentaire ci-dessus : l'échec n'est jamais bloquant.
  }
}

/**
 * Prestataire DISPONIBLE : prévenir quand un client pose une demande sur le Mur (pas de notification sinon : un client
 * n'a pas à être dérangé par les demandes des autres). Ne rejette jamais.
 */
export async function reglerNotificationDemandes(
  client: MatrixClient,
  disponible: boolean,
): Promise<void> {
  await reglerSurLeMur(client, ID_REGLE_DEMANDES, TYPE_ANNONCE, disponible);
}

/**
 * CLIENT : prévenir quand un prestataire se rend disponible sur le Mur. Un prestataire, lui, n'est pas
 * dérangé par les statuts de ses confrères (`estClient` faux retire la règle). Ne rejette jamais.
 */
export async function reglerNotificationPrestataires(
  client: MatrixClient,
  estClient: boolean,
): Promise<void> {
  await reglerSurLeMur(client, ID_REGLE_PRESTATAIRES, TYPE_STATUT, estClient);
}

function correspond(key: string, pattern: string): PushRuleCondition {
  return { kind: ConditionKind.EventMatch, key, pattern };
}

/** Préfixe des règles « Préviens-moi » (une par alerte : sia.alerte.0, .1, .2). */
const PREFIXE_REGLE_ALERTE = 'sia.alerte.';

/**
 * CLIENT : règles de notification selon ses alertes « Préviens-moi ».
 * - Aucune alerte : on est prévenu pour TOUT prestataire qui se rend disponible (règle large, comme avant).
 * - Des alertes : seulement pour le bon métier (et le bon quartier s'il y en a un) ; la règle large est retirée.
 * Un prestataire (`estClient` faux) n'a ni l'une ni les autres. Ne rejette jamais.
 */
export async function reglerPreventions(
  client: MatrixClient,
  estClient: boolean,
  alertes: readonly Alerte[],
): Promise<void> {
  const actives = estClient ? alertes.slice(0, ALERTES_MAX) : [];
  let salonMur: string | null = null;
  for (let i = 0; i < ALERTES_MAX; i += 1) {
    const id = `${PREFIXE_REGLE_ALERTE}${i}`;
    const alerte = actives[i];
    try {
      if (!alerte) {
        await client.deletePushRule('global', PushRuleKind.Override, id).catch(() => undefined);
        continue;
      }
      salonMur ??= await rejoindreMur(client);
      const conditions: PushRuleCondition[] = [
        correspond('type', TYPE_STATUT),
        correspond('room_id', salonMur),
        correspond('content.metier', motifRegle(alerte.metier)),
        ...(alerte.zone ? [correspond('content.zone', motifRegle(alerte.zone))] : []),
      ];
      await client.addPushRule('global', PushRuleKind.Override, id, {
        conditions,
        actions: [PushRuleActionName.Notify],
      });
    } catch {
      // Serveur injoignable : refait à la prochaine ouverture ou au prochain changement d'alerte.
    }
  }
  await reglerNotificationPrestataires(client, estClient && actives.length === 0);
}

/**
 * À la connexion (appelée à chaque ouverture) : demande à Google le jeton de ce téléphone, publie le pusher et règle
 * la notification des demandes selon la disponibilité. Hors Android : ne fait rien. Ne rejette jamais.
 */
export async function lancerNotifications(client: MatrixClient): Promise<StatutNotifications> {
  const natif = pushNatif();
  if (!natif) return statut;
  try {
    await ecouter(natif, client);
    const etat = await natif.etat();
    if (etat.jeton) {
      await publierPusher(client, etat.jeton).catch(() => undefined);
    }
    const { statut: resultat } = await natif.activer();
    if (resultat === 'ok') changer(etat.jeton ? 'actif' : statut);
    else changer(resultat);
    void reglerNotificationDemandes(client, lireDisponible());
  } catch {
    // Plugin ou Google en panne : l'appli marche sans notification.
  }
  return statut;
}

/** À la déconnexion : retire le pusher du serveur (5 s au plus) et éteint Firebase sur ce téléphone. Ne rejette jamais. */
export async function arreterNotifications(client: MatrixClient | null): Promise<void> {
  const natif = pushNatif();
  const cle = pushkeyMemorisee();
  arreterEcoutes();
  changer('inactif');
  if (!natif && cle === null) return;
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<void>((resoudre) => {
    minuterie = setTimeout(resoudre, DELAI_RETRAIT_MS);
  });
  const retrait =
    client && cle !== null ? retirerPusher(client, cle).catch(() => undefined) : Promise.resolve();
  try {
    await Promise.race([retrait, delai]);
  } finally {
    clearTimeout(minuterie);
  }
  memoriser(null);
  try {
    await natif?.desactiver();
  } catch {
    // Firebase absent : rien à défaire.
  }
}
