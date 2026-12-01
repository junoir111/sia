import { useEffect } from 'react';
import type { MatrixClient } from 'matrix-js-sdk';
import { useAlertes } from '../ecrans/alertes/useAlertes';
import { useMoi } from '../ecrans/mur/useMoi';
import { reglerPreventions } from '../matrix/notifications';
import { lireSession } from '../matrix/session';
import { useMatrix } from './FournisseurMatrix';

/*
 * À chaque ouverture : un CLIENT doit être prévenu quand un prestataire se rend disponible sur le Mur.
 * La règle est posée côté serveur et vit avec le compte : on la (re)pose à l'ouverture, et on la retire si
 * ce compte est devenu prestataire. Avec des alertes « Préviens-moi », seules elles font sonner (reglerPreventions),
 * et les règles sont refaites à chaque changement d'alerte. Rôle inconnu (profil pas encore enregistré, serveur muet) : on ne
 * touche à rien — la publication du profil pose la règle elle-même, et la prochaine ouverture rattrapera.
 * Ne montre rien.
 */

function PourCeCompte({ client }: { client: MatrixClient }) {
  const { moi } = useMoi();
  const role = moi?.role ?? null;
  const alertes = useAlertes(client);
  // Clé stable : la liste est refaite à chaque lecture, on ne relance que si son contenu change.
  const cleAlertes = JSON.stringify(alertes);
  useEffect(() => {
    if (role === null) return;
    void reglerPreventions(client, role === 'client', JSON.parse(cleAlertes) as typeof alertes);
  }, [client, role, cleAlertes]);
  return null;
}

export function ReglesNotifications() {
  const { client } = useMatrix();
  const session = lireSession();
  // Remonté à chaque compte : le rôle est relu pour le nouveau, jamais celui d'avant.
  if (!client || !session) return null;
  return <PourCeCompte key={session.userId} client={client} />;
}
