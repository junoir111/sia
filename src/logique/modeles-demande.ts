/*
 * « Demandes en un toucher » : des besoins courants tout prêts. Un toucher ouvre la page de demande déjà remplie
 * (métier + phrase) ; il ne reste qu'à choisir son quartier et son budget.
 */

export type ModeleDemande = { libelle: string; service: string; texte: string };

export const MODELES_DEMANDE: readonly ModeleDemande[] = [
  { libelle: 'Fuite d’eau', service: 'Plombier', texte: 'J’ai une fuite d’eau à réparer.' },
  {
    libelle: 'Plus de courant',
    service: 'Électricien',
    texte: 'Je n’ai plus de courant chez moi.',
  },
  { libelle: 'Panne de voiture', service: 'Mécanicien', texte: 'Ma voiture est en panne.' },
  { libelle: 'Coiffure à domicile', service: 'Coiffeuse', texte: 'Une coiffure à la maison.' },
  { libelle: 'Ménage', service: 'Ménage', texte: 'Un ménage de la maison.' },
  { libelle: 'Retouche de vêtement', service: 'Couturière', texte: 'Une retouche de vêtement.' },
];
