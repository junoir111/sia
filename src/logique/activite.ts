import type { EntreeDemande, EntreeStatut } from './mur';

/*
 * Fil « en ce moment » du Mur : ce qui vient de se passer, SANS aucun pseudo (on sent la vie du Mur sans savoir
 * qui). Calculé à partir de ce que le Mur montre déjà : rien de plus n'est lu ni envoyé.
 */

export type Activite = {
  cle: string;
  texte: string;
  /** Heure de l'événement (pour « il y a 2 min »). */
  quand: number;
  /** Ce qu'on tape dans la recherche du Mur quand on touche la ligne. */
  filtre: string;
};

/** Au-delà, une nouvelle n'est plus « en ce moment ». */
export const FENETRE_ACTIVITE_MS = 3 * 60 * 60 * 1000;
export const ACTIVITES_MAX = 8;

function majuscule(s: string): string {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Les dernières nouvelles du Mur, de la plus récente à la plus ancienne (les miennes exclues). */
export function activitesRecentes(
  statuts: readonly EntreeStatut[],
  demandes: readonly EntreeDemande[],
  maintenant: number,
  moi: string | null,
): Activite[] {
  const depuis = maintenant - FENETRE_ACTIVITE_MS;
  const liste: Activite[] = [];
  for (const s of statuts) {
    if (s.userId === moi || s.fin <= maintenant || s.creeLe === undefined || s.creeLe < depuis) {
      continue;
    }
    liste.push({
      cle: s.eventId,
      texte: `${majuscule(s.metier)} disponible à ${s.zone.trim()}`,
      quand: s.creeLe,
      filtre: s.metier.trim(),
    });
  }
  for (const d of demandes) {
    if (d.userId === moi || d.fin <= maintenant || d.creeLe < depuis) continue;
    liste.push({
      cle: d.eventId,
      texte: `Demande : ${d.service.trim().toLowerCase()} à ${d.zone.trim()}`,
      quand: d.creeLe,
      filtre: d.service.trim(),
    });
  }
  return liste.sort((a, b) => b.quand - a.quand).slice(0, ACTIVITES_MAX);
}
