import { useNavigate } from 'react-router-dom';
import { CHEMINS } from '../../chemins';
import { BoutonPrincipal } from '../../ui/BoutonPrincipal';
import { BoutonSecondaire } from '../../ui/BoutonSecondaire';
import { LienRetour } from '../../ui/LienRetour';
import './role.css';

/**
 * E4 Choix du rôle : première connexion d'un ami (son compte a été créé par la personne qui l'invite, sans rôle).
 * Il choisit ce qu'il vient faire, puis remplit le profil qui va avec.
 */
export function ChoixRole() {
  const navigate = useNavigate();
  return (
    <main className="ecran role">
      <LienRetour to={CHEMINS.mur} />
      <h1 className="role__titre">Bienvenue sur SIA</h1>
      <p className="role__phrase">Tu viens pour quoi ?</p>
      <div className="role__choix">
        <BoutonPrincipal onClick={() => navigate(CHEMINS.profilPrestataire)}>
          Je propose un service
        </BoutonPrincipal>
        <p className="role__aide">
          Plombier, coiffeuse, mécanicien… Tu te rends disponible, les clients te trouvent.
        </p>
        <BoutonSecondaire onClick={() => navigate(CHEMINS.profilClient)}>
          Je cherche un service
        </BoutonSecondaire>
        <p className="role__aide">
          Tu publies ce dont tu as besoin, les prestataires te répondent.
        </p>
      </div>
    </main>
  );
}
