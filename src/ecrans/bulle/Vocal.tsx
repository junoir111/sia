import { useEffect, useRef, useState } from 'react';
import { App } from '@capacitor/app';
import type { MatrixClient } from 'matrix-js-sdk';
import { demarrerEnregistrement, microDisponible } from '../../appareil/micro';
import type { Enregistrement, VocalEnregistre } from '../../appareil/micro';
import { DUREE_VOCAL_MAX_MS, chargerVocal } from '../../matrix/bulles';
import type { FichierChiffre } from '../../matrix/piece-jointe';
import { IconeCroix, IconeEnvoyer, IconeLecture, IconeMicro } from '../../ui/icones';

/*
 * Messages vocaux : on touche le micro, on parle, on touche « envoyer ». L'autre l'écoute UNE fois sur son
 * téléphone, puis le bouton passe à « Écouté » (et le message s'efface comme les autres, 1 min après affichage).
 */

const MICRO_REFUSE = 'Le micro n’est pas autorisé. Autorise-le dans les réglages du téléphone.';

/** Vocaux déjà écoutés sur cet appareil (gardé le temps de la session : le message s'efface vite). */
const ecoutes = new Set<string>();

export function formaterDuree(ms: number): string {
  const secondes = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(secondes / 60)}:${String(secondes % 60).padStart(2, '0')}`;
}

/** Un vocal dans le fil. Le mien : juste sa durée. Celui de l'autre : « Écouter » une seule fois. */
export function VocalRecu({
  c,
  id,
  moi,
  vocal,
}: {
  c: MatrixClient;
  id: string;
  moi: boolean;
  vocal: { file: FichierChiffre; dureeMs: number };
}) {
  const [etat, setEtat] = useState<'pret' | 'chargement' | 'lecture' | 'ecoute' | 'erreur'>(() =>
    ecoutes.has(id) ? 'ecoute' : 'pret',
  );
  const lecteur = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);

  function liberer() {
    lecteur.current?.pause();
    lecteur.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }
  useEffect(() => liberer, []);

  async function ecouter() {
    if (etat !== 'pret') return;
    setEtat('chargement');
    const son = await chargerVocal(c, vocal.file);
    if (!son) {
      setEtat('erreur');
      return;
    }
    // Compté comme écouté dès le début : pas de deuxième écoute, même si on coupe en route.
    ecoutes.add(id);
    url.current = URL.createObjectURL(son);
    const audio = new Audio(url.current);
    lecteur.current = audio;
    audio.addEventListener('ended', () => {
      liberer();
      setEtat('ecoute');
    });
    try {
      await audio.play();
      setEtat('lecture');
    } catch {
      liberer();
      setEtat('erreur');
    }
  }

  const duree = formaterDuree(vocal.dureeMs);
  if (moi) {
    return (
      <p className="message__vocal message__vocal--moi">
        <IconeMicro taille={18} />
        <span>Vocal · {duree}</span>
      </p>
    );
  }
  const libelle = {
    pret: `Écouter · ${duree}`,
    chargement: 'Vocal…',
    lecture: 'Lecture…',
    ecoute: 'Écouté',
    erreur: 'Vocal illisible',
  }[etat];
  return (
    <button
      type="button"
      className="message__vocal"
      disabled={etat !== 'pret'}
      onClick={() => void ecouter()}
    >
      {etat === 'pret' ? <IconeLecture /> : <IconeMicro taille={18} />}
      <span>{libelle}</span>
    </button>
  );
}

/** Bouton micro + barre d'enregistrement. `envoyer` reçoit le son quand on touche la flèche. */
export function Enregistreur({
  actif,
  onEnregistre,
  onErreur,
  onEnCours,
}: {
  actif: boolean;
  onEnregistre: (vocal: VocalEnregistre) => void;
  onErreur: (message: string) => void;
  onEnCours: (enCours: boolean) => void;
}) {
  const [enCours, setEnCours] = useState(false);
  const [ecoule, setEcoule] = useState(0);
  const enregistrement = useRef<Enregistrement | null>(null);
  // Garde-fous : rien ne doit partir ni rester ouvert depuis une bulle quittée, ni deux micros à la fois.
  const monte = useRef(true);
  const demarrage = useRef(false);

  function changer(valeur: boolean) {
    setEnCours(valeur);
    onEnCours(valeur);
  }

  useEffect(() => {
    if (!enCours) return;
    const debut = Date.now();
    const minuterie = setInterval(() => setEcoule(Date.now() - debut), 250);
    return () => clearInterval(minuterie);
  }, [enCours]);

  // On quitte la bulle en enregistrant : on jette tout et on relâche le micro.
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
      enregistrement.current?.annuler();
      enregistrement.current = null;
    };
  }, []);

  // L'appli passe derrière (ou se verrouille) : le micro ne reste JAMAIS ouvert, le vocal est jeté.
  useEffect(() => {
    if (!enCours) return;
    const surVisibilite = () => {
      if (document.hidden) annuler();
    };
    document.addEventListener('visibilitychange', surVisibilite);
    const poignee = App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) annuler();
    }).catch(() => null);
    return () => {
      document.removeEventListener('visibilitychange', surVisibilite);
      void poignee.then((p) => p?.remove());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- annuler ne lit que des refs et des setters stables
  }, [enCours]);

  async function commencer() {
    if (!actif || enCours || demarrage.current) return;
    demarrage.current = true;
    try {
      const nouveau = await demarrerEnregistrement(DUREE_VOCAL_MAX_MS, () => void terminer());
      if (!monte.current || document.hidden) {
        nouveau.annuler(); // bulle quittée ou appli passée derrière pendant l'ouverture du micro
        return;
      }
      enregistrement.current = nouveau;
      setEcoule(0);
      changer(true);
    } catch {
      if (monte.current) onErreur(MICRO_REFUSE);
    } finally {
      demarrage.current = false;
    }
  }

  async function terminer() {
    const courant = enregistrement.current;
    enregistrement.current = null;
    changer(false);
    if (!courant) return;
    const vocal = await courant.arreter();
    // Jamais d'envoi depuis une bulle quittée : seul un toucher sur la flèche (ou la fin des 60 s ici) envoie.
    if (vocal && monte.current) onEnregistre(vocal);
  }

  function annuler() {
    enregistrement.current?.annuler();
    enregistrement.current = null;
    changer(false);
  }

  if (!microDisponible()) return null;
  if (!enCours) {
    return (
      <button
        type="button"
        className="bulle__photo"
        aria-label="Enregistrer un vocal"
        disabled={!actif}
        onClick={() => void commencer()}
      >
        <IconeMicro />
      </button>
    );
  }
  return (
    <div className="bulle__enregistrement" role="status">
      <button
        type="button"
        className="bulle__photo"
        aria-label="Annuler le vocal"
        onClick={annuler}
      >
        <IconeCroix />
      </button>
      <span className="bulle__enregistrement-point" aria-hidden="true" />
      <span className="bulle__enregistrement-temps">
        {formaterDuree(ecoule)} / {formaterDuree(DUREE_VOCAL_MAX_MS)}
      </span>
      <button
        type="button"
        className="bulle__envoyer"
        aria-label="Envoyer le vocal"
        onClick={() => void terminer()}
      >
        <IconeEnvoyer />
      </button>
    </div>
  );
}
