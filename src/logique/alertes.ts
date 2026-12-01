import { LIMITES } from './profil';
import { cleTexte } from './mur';
import type { EntreeStatut } from './mur';

/*
 * « Préviens-moi » : un client demande à être prévenu quand un prestataire d'un métier se rend disponible
 * (dans un quartier, ou partout). Les alertes sont rangées sur SON compte (donnée privée `io.sia.alertes`) et
 * traduites en règles de notification sur le serveur. 3 au plus.
 */

export type Alerte = { metier: string; zone: string };

export const ALERTES_MAX = 3;

function texteSur(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(/\s+/g, ' ');
  return t.length <= max ? t : null;
}

/** Même alerte = même métier et même quartier, sans tenir compte des accents ni des majuscules. */
function cleAlerte(a: Alerte): string {
  return `${cleTexte(a.metier)}|${cleTexte(a.zone)}`;
}

/** Les alertes lues sur le compte (ce qui est mal formé est ignoré, 3 au plus, sans doublon). */
export function nettoyerAlertes(brut: unknown): Alerte[] {
  if (typeof brut !== 'object' || brut === null) return [];
  const liste = (brut as Record<string, unknown>).alertes;
  if (!Array.isArray(liste)) return [];
  const vues = new Set<string>();
  const propres: Alerte[] = [];
  for (const element of liste) {
    if (typeof element !== 'object' || element === null) continue;
    const o = element as Record<string, unknown>;
    const metier = texteSur(o.metier, LIMITES.metier);
    const zone = texteSur(o.zone ?? '', LIMITES.zone);
    if (!metier || zone === null) continue;
    const alerte = { metier, zone };
    if (vues.has(cleAlerte(alerte))) continue;
    vues.add(cleAlerte(alerte));
    propres.push(alerte);
    if (propres.length === ALERTES_MAX) break;
  }
  return propres;
}

export function contenuAlertes(alertes: readonly Alerte[]): { version: 1; alertes: Alerte[] } {
  return { version: 1, alertes: alertes.map(({ metier, zone }) => ({ metier, zone })) };
}

/** Vérifie ce qui est tapé. Quartier vide = partout. */
export function verifierAlerte(
  metier: string,
  zone: string,
): { ok: true; alerte: Alerte } | { ok: false; erreur: 'metier' } {
  const m = texteSur(metier, LIMITES.metier);
  const z = texteSur(zone, LIMITES.zone);
  if (!m || m.length < 2 || z === null) return { ok: false, erreur: 'metier' };
  return { ok: true, alerte: { metier: m, zone: z } };
}

/** La liste avec cette alerte en plus, ou la raison du refus. */
export function ajouterAlerte(
  liste: readonly Alerte[],
  alerte: Alerte,
): { ok: true; liste: Alerte[] } | { ok: false; erreur: 'pleine' | 'deja' } {
  if (liste.some((a) => cleAlerte(a) === cleAlerte(alerte))) return { ok: false, erreur: 'deja' };
  if (liste.length >= ALERTES_MAX) return { ok: false, erreur: 'pleine' };
  return { ok: true, liste: [...liste, alerte] };
}

export function retirerAlerte(liste: readonly Alerte[], alerte: Alerte): Alerte[] {
  return liste.filter((a) => cleAlerte(a) !== cleAlerte(alerte));
}

/** Vrai si ce prestataire disponible répond à l'alerte (métier contenu, et quartier contenu s'il y en a un). */
export function statutCorrespond(alerte: Alerte, statut: EntreeStatut): boolean {
  if (!cleTexte(statut.metier).includes(cleTexte(alerte.metier))) return false;
  return alerte.zone === '' || cleTexte(statut.zone).includes(cleTexte(alerte.zone));
}

/**
 * Motif pour une règle de notification du serveur (« glob » : `*` = n'importe quoi, `?` = une lettre).
 * Le serveur compare sans les majuscules mais AVEC les accents : chaque voyelle, « c » et lettre non latine
 * devient `?`, pour que « electricien » trouve aussi « Électricien ». Les signes spéciaux du glob sont retirés.
 */
export function motifRegle(texte: string): string {
  const simple = texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[*?[\]\\]/g, '')
    .trim()
    .replace(/[aeiouyc]|[^\x20-\x7e]/g, '?');
  return `*${simple}*`;
}
