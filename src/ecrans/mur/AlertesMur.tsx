import { Link } from 'react-router-dom';
import { cheminAlertes, cheminDemandeRapide, cheminListeMetier } from '../../chemins';
import { statutCorrespond, type Alerte } from '../../logique/alertes';
import { MODELES_DEMANDE } from '../../logique/modeles-demande';
import type { EntreeStatut } from '../../logique/mur';
import { IconeChevron, IconeCloche } from '../../ui/icones';

/** « Demandes en un toucher » : un besoin courant ouvre la page de demande déjà remplie. */
export function DemandesRapides() {
  return (
    <section className="mur__rapides" aria-label="Demandes en un toucher">
      <h2 className="mur__section">Besoin de quelque chose ?</h2>
      <ul className="mur__puces mur__puces--rapides">
        {MODELES_DEMANDE.map((m) => (
          <li key={m.libelle}>
            <Link
              className="mur__puce mur__puce--lien"
              to={cheminDemandeRapide(m.service, m.texte)}
            >
              {m.libelle}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Pour un CLIENT : ses alertes « Préviens-moi » en haut du Mur, avec qui est disponible maintenant pour chacune.
 * Sans alerte : une seule ligne pour en créer une. Rien n'est une impasse : chaque ligne mène quelque part.
 */
export function AlertesMur({
  alertes,
  statuts,
  maintenant,
}: {
  alertes: readonly Alerte[];
  statuts: readonly EntreeStatut[];
  maintenant: number;
}) {
  if (alertes.length === 0) {
    return (
      <Link className="mur__prevenir" to={cheminAlertes()}>
        <IconeCloche taille={20} />
        <span>Préviens-moi quand un prestataire est disponible</span>
        <IconeChevron />
      </Link>
    );
  }
  return (
    <section className="mur__bloc mur__alertes" aria-label="Mes alertes">
      <div className="mur__alertes-tete">
        <h2 className="mur__section">Mes alertes</h2>
        <Link className="mur__alertes-gerer" to={cheminAlertes()}>
          Gérer
        </Link>
      </div>
      <ul className="mur__alertes-liste">
        {alertes.map((a) => {
          const trouves = statuts.filter((s) => s.fin > maintenant && statutCorrespond(a, s));
          const premier = trouves[0];
          const nom = `${a.metier} · ${a.zone || 'partout'}`;
          return (
            <li key={`${a.metier}|${a.zone}`} className="mur__alerte">
              <span className="mur__alerte-nom">{nom}</span>
              {premier ? (
                <Link
                  className="mur__alerte-voir"
                  to={cheminListeMetier(premier.metier, a.zone || undefined)}
                >
                  {trouves.length === 1 ? 'Voir le disponible' : `Voir les ${trouves.length}`}
                </Link>
              ) : (
                <span className="mur__alerte-attente">On te prévient</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
