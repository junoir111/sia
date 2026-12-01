import { useEffect, useState } from 'react';
import type { Activite } from '../../logique/activite';
import { IconeChevron } from '../../ui/icones';
import { ilYa } from './navigation-mur';

/** Une nouvelle toutes les 4 s. */
const PAS_MS = 4000;

function mouvementReduit(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Fil « en ce moment » en haut du Mur : une nouvelle à la fois, qui défile toute seule (sauf si le téléphone
 * demande moins d'animations : on passe alors à la suivante avec la flèche). Aucun pseudo. Toucher la nouvelle
 * filtre le Mur sur ce métier.
 */
export function EnCeMoment({
  activites,
  maintenant,
  onChoisir,
}: {
  activites: readonly Activite[];
  maintenant: number;
  onChoisir: (filtre: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const nombre = activites.length;

  useEffect(() => {
    if (nombre < 2 || mouvementReduit()) return;
    const minuterie = setInterval(() => setIndex((i) => i + 1), PAS_MS);
    return () => clearInterval(minuterie);
  }, [nombre]);

  const activite = nombre > 0 ? activites[index % nombre] : undefined;
  if (!activite) return null;
  return (
    <section className="mur__direct" aria-label="En ce moment sur le Mur">
      <span className="mur__direct-point" aria-hidden="true" />
      <button
        key={activite.cle}
        type="button"
        className="mur__direct-ligne"
        onClick={() => onChoisir(activite.filtre)}
      >
        <span className="mur__direct-texte">{activite.texte}</span>
        <span className="mur__direct-quand">{ilYa(activite.quand, maintenant)}</span>
      </button>
      {nombre > 1 && (
        <button
          type="button"
          className="mur__direct-suivant"
          aria-label="Nouvelle suivante"
          onClick={() => setIndex((i) => i + 1)}
        >
          <IconeChevron />
        </button>
      )}
    </section>
  );
}
