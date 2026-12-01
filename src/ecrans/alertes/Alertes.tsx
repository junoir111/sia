import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CHEMINS, cheminListeMetier } from '../../chemins';
import { useMatrix } from '../../coquille/FournisseurMatrix';
import { ALERTES_MAX, statutCorrespond, verifierAlerte } from '../../logique/alertes';
import type { Alerte } from '../../logique/alertes';
import { MODELES_DEMANDE } from '../../logique/modeles-demande';
import { LIMITES } from '../../logique/profil';
import { ErreurAlerte, ajouterMonAlerte, retirerMonAlerte } from '../../matrix/alertes';
import { statutNotifications, surStatutNotifications } from '../../matrix/notifications';
import { Bandeau } from '../../ui/Bandeau';
import { Champ } from '../../ui/Champ';
import { ChampQuartier } from '../../ui/ChampQuartier';
import { IconeRetour } from '../../ui/icones';
import { familleErreur } from '../profil-client/branchements';
import { useMoi } from '../mur/useMoi';
import { useMur } from '../mur/useMur';
import { useAlertes } from './useAlertes';
import './alertes.css';

const PAS_DE_RESEAU = 'Pas de réseau. Réessaie dans un instant.';
const PROBLEME = 'Ça n’a pas marché. Réessaie.';

function messageErreur(e: unknown): string {
  if (e instanceof ErreurAlerte) {
    return e.code === 'pleine'
      ? `${ALERTES_MAX} alertes au plus. Retire-en une d’abord.`
      : 'Tu as déjà cette alerte.';
  }
  return familleErreur(e) === 'reseau' ? PAS_DE_RESEAU : PROBLEME;
}

const cle = (a: Alerte): string => `${a.metier}|${a.zone}`;

/** « Préviens-moi » : le client choisit un métier (et un quartier) ; une notification part dès qu'il y a quelqu'un. */
export function Alertes() {
  const navigate = useNavigate();
  const [requete] = useSearchParams();
  const { client } = useMatrix();
  const alertes = useAlertes(client);
  const vue = useMur(client);
  const { moi, chargement } = useMoi();
  const notifications = useSyncExternalStore(surStatutNotifications, statutNotifications);
  const [metier, setMetier] = useState(() => requete.get('metier') ?? '');
  const [zone, setZone] = useState(() => requete.get('quartier') ?? '');
  const [erreurMetier, setErreurMetier] = useState<string | null>(null);
  const [bandeau, setBandeau] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  /** Alertes retirées : elles disparaissent tout de suite, le serveur confirme ensuite (sinon elles reviennent). */
  const [retirees, setRetirees] = useState<ReadonlySet<string>>(new Set());
  const idListe = useId();
  const ici = useRef(false);
  useEffect(() => {
    ici.current = true;
    return () => {
      ici.current = false;
    };
  }, []);

  // Propositions de métier : ceux du Mur en ce moment, puis ceux des demandes courantes (sans doublon).
  const suggestions = [
    ...new Set([
      ...vue.statuts.map((s) => s.metier.trim()),
      ...MODELES_DEMANDE.map((m) => m.service),
    ]),
  ];
  const affichees = alertes.filter((a) => !retirees.has(cle(a)));
  const pleine = affichees.length >= ALERTES_MAX;

  async function ajouter(e: FormEvent) {
    e.preventDefault();
    if (!client || envoi) return;
    setBandeau(null);
    const verifie = verifierAlerte(metier, zone);
    if (!verifie.ok) {
      setErreurMetier('Écris un métier (par exemple : plombier).');
      return;
    }
    setEnvoi(true);
    try {
      await ajouterMonAlerte(client, verifie.alerte);
      if (!ici.current) return;
      setMetier('');
      setZone('');
    } catch (erreur) {
      if (ici.current) setBandeau(messageErreur(erreur));
    } finally {
      if (ici.current) setEnvoi(false);
    }
  }

  async function retirer(alerte: Alerte) {
    if (!client) return;
    setBandeau(null);
    setRetirees((avant) => new Set(avant).add(cle(alerte)));
    try {
      await retirerMonAlerte(client, alerte);
    } catch (erreur) {
      setRetirees((avant) => {
        const reste = new Set(avant);
        reste.delete(cle(alerte));
        return reste;
      });
      if (ici.current) setBandeau(messageErreur(erreur));
    }
  }

  const retour = (
    <button
      type="button"
      className="retour"
      aria-label="Retour"
      onClick={() => navigate(CHEMINS.mur)}
    >
      <IconeRetour />
    </button>
  );

  if (moi?.role === 'prestataire') {
    return (
      <main className="ecran alertes">
        {retour}
        <h1 className="alertes__titre">Préviens-moi</h1>
        <p className="alertes__rappel">
          Les alertes servent aux clients. Toi, quand tu es disponible, tu es prévenu des nouvelles
          demandes.
        </p>
        <Link className="bouton bouton--secondaire" to={CHEMINS.mur}>
          Retour au Mur
        </Link>
      </main>
    );
  }

  return (
    <main className="ecran alertes">
      {retour}
      <h1 className="alertes__titre">Préviens-moi</h1>
      <p className="alertes__rappel">
        Choisis un métier (et un quartier si tu veux) : dès qu’un prestataire se rend disponible,
        ton téléphone te prévient.
      </p>
      {notifications === 'indisponible' && (
        <p className="alertes__info" role="status">
          Ce téléphone ne reçoit pas de notification (il faut les services Google). Tes alertes
          restent visibles en haut du Mur.
        </p>
      )}
      {notifications === 'autorisation-refusee' && (
        <p className="alertes__info" role="status">
          Autorise les notifications de SIA dans les réglages du téléphone pour être prévenu.
        </p>
      )}
      {bandeau && <Bandeau message={bandeau} />}

      {affichees.length > 0 && (
        <ul className="alertes__liste" aria-label="Mes alertes">
          {affichees.map((a) => {
            const trouves = vue.statuts.filter(
              (s) => s.fin > vue.maintenant && statutCorrespond(a, s),
            );
            const premier = trouves[0];
            return (
              <li key={cle(a)} className="alertes__ligne">
                <div className="alertes__textes">
                  <span className="alertes__metier">{a.metier}</span>
                  <span className="alertes__zone">{a.zone || 'Tous les quartiers'}</span>
                  {premier ? (
                    <Link
                      className="alertes__voir"
                      to={cheminListeMetier(premier.metier, a.zone || undefined)}
                    >
                      {trouves.length === 1
                        ? '1 disponible maintenant'
                        : `${trouves.length} disponibles maintenant`}
                    </Link>
                  ) : (
                    <span className="alertes__attente">Personne pour l’instant</span>
                  )}
                </div>
                <button
                  type="button"
                  className="alertes__retirer"
                  aria-label={`Retirer l’alerte ${a.metier}`}
                  onClick={() => void retirer(a)}
                >
                  Retirer
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {pleine ? (
        <p className="alertes__info">
          {ALERTES_MAX} alertes au plus. Retire-en une pour en ajouter une autre.
        </p>
      ) : (
        <form className="alertes__formulaire" onSubmit={(e) => void ajouter(e)} noValidate>
          <Champ
            libelle="Métier"
            valeur={metier}
            onChange={(v) => {
              setMetier(v);
              setErreurMetier(null);
            }}
            erreur={erreurMetier ?? undefined}
            list={idListe}
            autoComplete="off"
            maxLength={LIMITES.metier}
            placeholder="Plombier, coiffeuse…"
          />
          <datalist id={idListe}>
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <ChampQuartier valeur={zone} onChange={setZone} maxLength={LIMITES.zone} />
          <p className="alertes__aide">Laisse le quartier vide pour être prévenu partout.</p>
          <button
            type="submit"
            className="bouton bouton--principal"
            disabled={envoi || chargement || !client}
            aria-busy={envoi || undefined}
          >
            {envoi ? 'Enregistrement…' : 'Me prévenir'}
          </button>
        </form>
      )}
    </main>
  );
}
