import { ClientEvent, type MatrixClient, type MatrixEvent } from 'matrix-js-sdk';
import {
  ajouterAlerte,
  contenuAlertes,
  nettoyerAlertes,
  retirerAlerte,
  type Alerte,
} from '../logique/alertes';
import { TYPE_ALERTES } from './evenements';

/*
 * « Préviens-moi » : les alertes du client, gardées sur son compte (donnée privée `io.sia.alertes`, que seuls lui
 * et le serveur lisent). Les règles de notification qui vont avec sont posées par coquille/ReglesNotifications
 * à chaque changement (voir reglerPreventions).
 */

const DELAI_ECRITURE_MS = 20_000;

let derniere: Promise<unknown> = Promise.resolve();

/** Une écriture à la fois : chacune part de la liste déjà mise à jour par la précédente. */
function enFile<T>(tache: () => Promise<T>): Promise<T> {
  const suite = derniere.then(tache);
  derniere = suite.catch(() => undefined);
  return suite;
}

/** Mes alertes, telles que la synchro les a apportées. Jamais d'exception (rien de lisible = aucune alerte). */
export function lireAlertes(c: MatrixClient): Alerte[] {
  try {
    return nettoyerAlertes(c.getAccountData(TYPE_ALERTES)?.getContent());
  } catch {
    return [];
  }
}

/** Prévient avec la liste à jour à chaque changement. Rend la fonction qui arrête d'écouter. */
export function ecouterAlertes(c: MatrixClient, rappel: (liste: Alerte[]) => void): () => void {
  const surCompte = (evenement: MatrixEvent): void => {
    if (evenement.getType() === TYPE_ALERTES) rappel(lireAlertes(c));
  };
  try {
    c.on(ClientEvent.AccountData, surCompte);
  } catch {
    return () => undefined; // client incomplet : pas d'écoute, la lecture de départ suffit
  }
  return () => {
    c.off(ClientEvent.AccountData, surCompte);
  };
}

async function ecrire(c: MatrixClient, liste: readonly Alerte[]): Promise<void> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<never>((_, refuser) => {
    minuterie = setTimeout(
      () => refuser(Object.assign(new Error('Écriture trop longue.'), { name: 'TimeoutError' })),
      DELAI_ECRITURE_MS,
    );
  });
  try {
    await Promise.race([c.setAccountData(TYPE_ALERTES, contenuAlertes(liste)), delai]);
  } finally {
    clearTimeout(minuterie);
  }
}

export class ErreurAlerte extends Error {
  constructor(readonly code: 'pleine' | 'deja') {
    super(code);
    this.name = 'ErreurAlerte';
  }
}

/** Ajoute une alerte. Rejette ErreurAlerte('pleine' | 'deja'), ou une erreur réseau. */
export function ajouterMonAlerte(c: MatrixClient, alerte: Alerte): Promise<void> {
  return enFile(async () => {
    const resultat = ajouterAlerte(lireAlertes(c), alerte);
    if (!resultat.ok) throw new ErreurAlerte(resultat.erreur);
    await ecrire(c, resultat.liste);
  });
}

export function retirerMonAlerte(c: MatrixClient, alerte: Alerte): Promise<void> {
  return enFile(async () => ecrire(c, retirerAlerte(lireAlertes(c), alerte)));
}
