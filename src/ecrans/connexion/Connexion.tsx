import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CHEMINS } from '../../chemins';
import { cheminApresConnexion } from '../../coquille/apres-connexion';
import { definirCode } from '../../appareil/verrou';
import { nettoyerSaisieCode } from '../../logique/code-secret';
import { normaliserIdentifiant } from '../../logique/inscription';
import { connecter } from '../../matrix/auth';
import type { ResultatConnexion, Session } from '../../matrix/auth';
import { enregistrerSession } from '../../matrix/session';
import { Bandeau } from '../../ui/Bandeau';
import { BoutonPrincipal } from '../../ui/BoutonPrincipal';
import { Champ } from '../../ui/Champ';
import { IconeRetour } from '../../ui/icones';
import './connexion.css';

const MESSAGES = {
  identifiants: 'Identifiant ou code incorrect.',
  reseau: 'Pas de réseau. Réessaie dans un instant.',
  'trop-de-demandes': 'Trop d’essais en même temps. Attends quelques secondes et réessaie.',
  verrouille: 'Compte bloqué après trop de codes faux. Demande à la personne qui t’a invité de le débloquer.',
  inconnue: 'Ça n’a pas marché. Réessaie.',
  stockage: 'Le téléphone n’a pas pu garder ta connexion. Réessaie.',
} as const;

/** E2 Se connecter (même style que E3). Le code à 4 chiffres est le mot de passe du compte. */
export function Connexion() {
  const navigate = useNavigate();
  const [identifiant, setIdentifiant] = useState('');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [bandeau, setBandeau] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Connexion réussie mais suite impossible (réseau) : on ne recrée pas un appareil au nouvel essai.
  const [connecte, setConnecte] = useState<Session | null>(null);

  const complet = identifiant.trim() !== '' && code.length === 4;

  function modifier(champ: 'identifiant' | 'code', valeur: string) {
    if (champ === 'identifiant') setIdentifiant(valeur);
    else setCode(nettoyerSaisieCode(valeur));
    setErreur(null);
  }

  async function allerPlusLoin(session: Session) {
    const suite = await cheminApresConnexion(session).catch(() => null);
    if (suite?.ok) {
      navigate(suite.chemin, { replace: true });
      return;
    }
    if (suite?.erreur === 'session') {
      setConnecte(null);
      setBandeau(MESSAGES.inconnue);
      return;
    }
    setBandeau(suite?.erreur === 'reseau' ? MESSAGES.reseau : MESSAGES.inconnue);
  }

  async function seConnecter(): Promise<Session | null> {
    const resultat = await connecter(normaliserIdentifiant(identifiant), code).catch(
      (): ResultatConnexion => ({ ok: false, erreur: 'inconnue' }),
    );
    if (!resultat.ok) {
      if (resultat.erreur === 'identifiants') setErreur(MESSAGES.identifiants);
      else setBandeau(MESSAGES[resultat.erreur]);
      return null;
    }
    try {
      enregistrerSession(resultat.session);
    } catch {
      setBandeau(MESSAGES.stockage);
      return null;
    }
    // Le code qui vient d'ouvrir le compte devient aussi le verrou de l'appli : plus de deuxième écran de code.
    await definirCode(code).catch(() => undefined);
    setConnecte(resultat.session);
    return resultat.session;
  }

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!complet || envoi) return;
    setBandeau(null);
    setErreur(null);
    setEnvoi(true);
    const session = connecte ?? (await seConnecter());
    if (session) await allerPlusLoin(session);
    setEnvoi(false);
  }

  return (
    <main className="ecran connexion">
      <button
        type="button"
        className="retour"
        aria-label="Retour"
        onClick={() => navigate(CHEMINS.accueil)}
      >
        <IconeRetour />
      </button>
      <h1 className="connexion__titre">Se connecter</h1>

      <form className="connexion__formulaire" onSubmit={envoyer} noValidate>
        <div className="connexion__champs">
          <Champ
            libelle="Identifiant"
            valeur={identifiant}
            onChange={(v) => modifier('identifiant', v)}
            aide="Le nom choisi à l'inscription."
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
          <Champ
            libelle="Code (4 chiffres)"
            valeur={code}
            onChange={(v) => modifier('code', v)}
            aide="Le code choisi à l'inscription."
            erreur={erreur ?? undefined}
            secret
            nomSecret="le code"
            inputMode="numeric"
            maxLength={4}
            autoComplete="current-password"
          />
        </div>

        <div className="connexion__bas">
          {bandeau && <Bandeau message={bandeau} />}
          <BoutonPrincipal type="submit" disabled={!complet} chargement={envoi}>
            {envoi ? 'Connexion…' : 'Entrer'}
          </BoutonPrincipal>
        </div>
      </form>
    </main>
  );
}
