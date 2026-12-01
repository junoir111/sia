import { useEffect, useState } from 'react';
import type { MatrixClient } from 'matrix-js-sdk';
import type { Alerte } from '../../logique/alertes';
import { ecouterAlertes, lireAlertes } from '../../matrix/alertes';

/** Mes alertes « Préviens-moi », tenues à jour (liste vide tant que le client Matrix n'est pas prêt). */
export function useAlertes(client: MatrixClient | null): Alerte[] {
  const [etat, setEtat] = useState<{ client: MatrixClient; liste: Alerte[] } | null>(null);

  useEffect(() => {
    if (!client) return;
    return ecouterAlertes(client, (liste) => setEtat({ client, liste }));
  }, [client]);

  if (!client) return [];
  return etat?.client === client ? etat.liste : lireAlertes(client);
}
