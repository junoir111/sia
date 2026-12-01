/*
 * Enregistrement d'un message vocal avec le micro du téléphone (MediaRecorder du navigateur / de la WebView).
 * Rien n'est gardé sur le téléphone : le son reste en mémoire jusqu'à l'envoi (chiffré) ou l'annulation.
 * Le micro est relâché dès la fin (le voyant du téléphone s'éteint).
 */

/** Formats essayés dans l'ordre : Opus est léger et lu partout (Android, Chrome, Firefox). */
const FORMATS = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];

export type VocalEnregistre = { son: Blob; dureeMs: number };

export type Enregistrement = {
  /** Arrête et rend le son (null s'il est vide). */
  arreter: () => Promise<VocalEnregistre | null>;
  /** Arrête et jette tout. */
  annuler: () => void;
};

function formatDisponible(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  return FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
}

/** Vrai si ce téléphone / navigateur sait enregistrer du son. */
export function microDisponible(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  );
}

/**
 * Ouvre le micro et commence à enregistrer. Rejette si le micro est refusé ou absent.
 * `dureeMax` : l'enregistrement s'arrête tout seul et `surFin` est appelé.
 */
export async function demarrerEnregistrement(
  dureeMaxMs: number,
  surFin: () => void,
): Promise<Enregistrement> {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
  const format = formatDisponible();
  let enregistreur: MediaRecorder;
  try {
    enregistreur = format ? new MediaRecorder(flux, { mimeType: format }) : new MediaRecorder(flux);
  } catch (erreur) {
    flux.getTracks().forEach((piste) => piste.stop());
    throw erreur;
  }
  const morceaux: Blob[] = [];
  const debut = Date.now();
  let fin = 0;
  let jete = false;
  const relacher = () => flux.getTracks().forEach((piste) => piste.stop());
  enregistreur.addEventListener('dataavailable', (e) => {
    if (e.data.size > 0) morceaux.push(e.data);
  });
  const arrete = new Promise<void>((resoudre) => {
    enregistreur.addEventListener('stop', () => {
      fin = fin || Date.now();
      relacher();
      resoudre();
    });
  });
  const minuterie = setTimeout(() => {
    if (enregistreur.state === 'recording') {
      fin = Date.now();
      enregistreur.stop();
      surFin();
    }
  }, dureeMaxMs);
  enregistreur.start();

  return {
    async arreter() {
      clearTimeout(minuterie);
      if (enregistreur.state === 'recording') {
        fin = Date.now();
        enregistreur.stop();
      }
      await arrete;
      if (jete || morceaux.length === 0) return null;
      const type = enregistreur.mimeType || format || 'audio/webm';
      const son = new Blob(morceaux, { type });
      return son.size > 0 ? { son, dureeMs: Math.min(fin - debut, dureeMaxMs) } : null;
    },
    annuler() {
      jete = true;
      clearTimeout(minuterie);
      morceaux.length = 0;
      if (enregistreur.state === 'recording') enregistreur.stop();
      else relacher();
    },
  };
}
