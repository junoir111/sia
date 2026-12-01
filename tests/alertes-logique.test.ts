import { describe, expect, it } from 'vitest';
import { activitesRecentes, FENETRE_ACTIVITE_MS } from '../src/logique/activite';
import {
  ALERTES_MAX,
  ajouterAlerte,
  motifRegle,
  nettoyerAlertes,
  retirerAlerte,
  statutCorrespond,
  verifierAlerte,
} from '../src/logique/alertes';

const MAINTENANT = 1_800_000_000_000;
const statut = (metier: string, zone: string, extra: object = {}) => ({
  eventId: `$${metier}${zone}`,
  userId: '@x:sia',
  pseudo: 'mangue-douce',
  metier,
  zone,
  fin: MAINTENANT + 3_600_000,
  ...extra,
});

describe('fil « en ce moment »', () => {
  const demande = {
    eventId: '$d',
    userId: '@c:sia',
    pseudo: 'palmier-48',
    service: 'Coiffure',
    zone: 'Owendo',
    texte: '',
    budget: 5000,
    fin: MAINTENANT + 3_600_000,
    creeLe: MAINTENANT - 60_000,
  };

  it('du plus récent au plus ancien, sans aucun pseudo', () => {
    const a = activitesRecentes(
      [statut('plombier', 'Akanda', { creeLe: MAINTENANT - 5 * 60_000 })],
      [demande],
      MAINTENANT,
      null,
    );
    expect(a.map((x) => x.texte)).toEqual([
      'Demande : coiffure à Owendo',
      'Plombier disponible à Akanda',
    ]);
    expect(JSON.stringify(a)).not.toContain('mangue');
    expect(JSON.stringify(a)).not.toContain('palmier');
    expect(a[1]?.filtre).toBe('plombier');
  });

  it('ignore les miennes, les trop vieilles et celles sans heure', () => {
    const a = activitesRecentes(
      [
        statut('A', 'Z', { creeLe: MAINTENANT - FENETRE_ACTIVITE_MS - 1 }),
        statut('B', 'Z'),
        statut('C', 'Z', { creeLe: MAINTENANT, userId: '@moi:sia' }),
      ],
      [{ ...demande, userId: '@moi:sia' }],
      MAINTENANT,
      '@moi:sia',
    );
    expect(a).toEqual([]);
  });
});

describe('alertes « Préviens-moi »', () => {
  it('nettoie ce qui est lu : 3 au plus, sans doublon (accents et majuscules confondus)', () => {
    const lues = nettoyerAlertes({
      alertes: [
        { metier: 'Électricien', zone: 'Akanda' },
        { metier: 'electricien', zone: 'akanda' },
        { metier: 42 },
        { metier: 'Plombier' },
        { metier: 'Coiffeuse', zone: '' },
        { metier: 'Maçon', zone: '' },
      ],
    });
    expect(lues).toEqual([
      { metier: 'Électricien', zone: 'Akanda' },
      { metier: 'Plombier', zone: '' },
      { metier: 'Coiffeuse', zone: '' },
    ]);
    expect(nettoyerAlertes(null)).toEqual([]);
    expect(nettoyerAlertes({ alertes: 'x' })).toEqual([]);
  });

  it('ajouter : refuse un doublon et une 4e alerte ; retirer enlève la bonne', () => {
    const une = { metier: 'Plombier', zone: '' };
    expect(ajouterAlerte([], une)).toEqual({ ok: true, liste: [une] });
    expect(ajouterAlerte([une], { metier: 'plombier', zone: '' })).toEqual({
      ok: false,
      erreur: 'deja',
    });
    const pleine = Array.from({ length: ALERTES_MAX }, (_, i) => ({ metier: `M${i}`, zone: '' }));
    expect(ajouterAlerte(pleine, une)).toEqual({ ok: false, erreur: 'pleine' });
    expect(
      retirerAlerte([une, { metier: 'Maçon', zone: '' }], { metier: 'PLOMBIER', zone: '' }),
    ).toEqual([{ metier: 'Maçon', zone: '' }]);
  });

  it('vérifie ce qui est tapé (métier obligatoire, quartier facultatif)', () => {
    expect(verifierAlerte('  plombier ', '')).toEqual({
      ok: true,
      alerte: { metier: 'plombier', zone: '' },
    });
    expect(verifierAlerte(' ', 'Akanda')).toEqual({ ok: false, erreur: 'metier' });
  });

  it('un statut correspond sans tenir compte des accents ; le quartier filtre s’il est donné', () => {
    expect(
      statutCorrespond({ metier: 'electricien', zone: '' }, statut('Électricien', 'Nzeng')),
    ).toBe(true);
    expect(
      statutCorrespond({ metier: 'electricien', zone: 'akanda' }, statut('Électricien', 'Nzeng')),
    ).toBe(false);
    expect(statutCorrespond({ metier: 'plombier', zone: '' }, statut('Maçon', 'Akanda'))).toBe(
      false,
    );
  });

  it('motif du serveur : voyelles et accents remplacés par « ? », signes du glob retirés', () => {
    expect(motifRegle('Électricien')).toBe('*?l??tr????n*');
    expect(motifRegle('plo*mb[i]er?')).toBe('*pl?mb??r*');
  });
});
