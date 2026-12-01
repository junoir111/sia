import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CHEMINS } from '../src/chemins';
import { useMatrix } from '../src/coquille/FournisseurMatrix';
import { Alertes } from '../src/ecrans/alertes/Alertes';
import { useMoi } from '../src/ecrans/mur/useMoi';
import { useMur } from '../src/ecrans/mur/useMur';
import {
  ErreurAlerte,
  ajouterMonAlerte,
  lireAlertes,
  retirerMonAlerte,
} from '../src/matrix/alertes';

// Jamais le vrai serveur : alertes, Mur et rôle sont simulés.
vi.mock('../src/coquille/FournisseurMatrix', () => ({ useMatrix: vi.fn() }));
vi.mock('../src/ecrans/mur/useMoi', () => ({ useMoi: vi.fn() }));
vi.mock('../src/ecrans/mur/useMur', () => ({ useMur: vi.fn() }));
vi.mock('../src/matrix/notifications', () => ({
  statutNotifications: () => 'actif',
  surStatutNotifications: () => () => undefined,
}));
vi.mock('../src/matrix/alertes', () => ({
  ErreurAlerte: class ErreurAlerte extends Error {
    constructor(readonly code: 'pleine' | 'deja') {
      super(code);
    }
  },
  lireAlertes: vi.fn(() => []),
  ecouterAlertes: vi.fn(() => () => undefined),
  ajouterMonAlerte: vi.fn(),
  retirerMonAlerte: vi.fn(),
}));

const CLIENT = { simule: true } as never;
const PLUS_TARD = Date.now() + 3_600_000;

function vueMur(statuts: unknown[] = []) {
  vi.mocked(useMur).mockReturnValue({
    statuts: statuts as never,
    demandes: [],
    maintenant: Date.now(),
    pret: true,
    erreur: false,
  });
}

function afficher(adresse: string = CHEMINS.alertes) {
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path={CHEMINS.alertes} element={<Alertes />} />
        <Route path={CHEMINS.mur} element={<p>écran mur</p>} />
        <Route path={CHEMINS.listeMetier} element={<p>écran liste</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Écran « Préviens-moi »', () => {
  beforeEach(() => {
    vi.mocked(useMatrix).mockReturnValue({ client: CLIENT, etat: 'pret' });
    vi.mocked(useMoi).mockReturnValue({
      moi: { role: 'client', pseudo: 'palmier-48', zone: 'Owendo' },
      userId: '@moi:sia',
      chargement: false,
    } as never);
    vi.mocked(lireAlertes).mockReset().mockReturnValue([]);
    vi.mocked(ajouterMonAlerte).mockReset().mockResolvedValue(undefined);
    vi.mocked(retirerMonAlerte).mockReset().mockResolvedValue(undefined);
    vueMur();
  });

  it('reprend le métier et le quartier de l’adresse, puis enregistre l’alerte', async () => {
    afficher('/alertes?metier=Plombier&quartier=Akanda');
    expect(screen.getByLabelText('Métier')).toHaveValue('Plombier');
    expect(screen.getByRole('combobox', { name: 'Quartier' })).toHaveValue('Akanda');
    fireEvent.click(screen.getByRole('button', { name: 'Me prévenir' }));
    await waitFor(() =>
      expect(ajouterMonAlerte).toHaveBeenCalledWith(CLIENT, { metier: 'Plombier', zone: 'Akanda' }),
    );
    await waitFor(() => expect(screen.getByLabelText('Métier')).toHaveValue(''));
  });

  it('sans métier : un message, rien n’est envoyé', () => {
    afficher();
    fireEvent.click(screen.getByRole('button', { name: 'Me prévenir' }));
    expect(screen.getByText(/Écris un métier/)).toBeInTheDocument();
    expect(ajouterMonAlerte).not.toHaveBeenCalled();
  });

  it('une alerte montre qui est disponible et mène à la liste ; « Retirer » l’enlève', async () => {
    vi.mocked(lireAlertes).mockReturnValue([{ metier: 'plombier', zone: 'Owendo' }]);
    vueMur([
      {
        eventId: '$p',
        userId: '@x:sia',
        pseudo: 'baobab',
        metier: 'Plombier',
        zone: 'Owendo',
        fin: PLUS_TARD,
      },
    ]);
    afficher();
    const liste = screen.getByRole('list', { name: 'Mes alertes' });
    expect(within(liste).getByRole('link', { name: '1 disponible maintenant' })).toHaveAttribute(
      'href',
      '/mur/metier/Plombier?quartier=Owendo',
    );
    fireEvent.click(within(liste).getByRole('button', { name: /Retirer l’alerte plombier/ }));
    await waitFor(() =>
      expect(retirerMonAlerte).toHaveBeenCalledWith(CLIENT, { metier: 'plombier', zone: 'Owendo' }),
    );
    expect(screen.queryByRole('list', { name: 'Mes alertes' })).not.toBeInTheDocument();
  });

  it('3 alertes : plus de formulaire, on explique quoi faire', () => {
    vi.mocked(lireAlertes).mockReturnValue([
      { metier: 'A', zone: '' },
      { metier: 'B', zone: '' },
      { metier: 'C', zone: '' },
    ]);
    afficher();
    expect(screen.getByText(/Retire-en une pour en ajouter une autre/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Me prévenir' })).not.toBeInTheDocument();
  });

  it('alerte déjà là : un bandeau clair', async () => {
    vi.mocked(ajouterMonAlerte).mockRejectedValue(new ErreurAlerte('deja'));
    afficher('/alertes?metier=Plombier');
    fireEvent.click(screen.getByRole('button', { name: 'Me prévenir' }));
    expect(await screen.findByText('Tu as déjà cette alerte.')).toBeInTheDocument();
  });

  it('prestataire : on explique que c’est pour les clients, avec un retour au Mur', () => {
    vi.mocked(useMoi).mockReturnValue({
      moi: { role: 'prestataire', pseudo: 'cocotier', zone: 'Akanda' },
      userId: '@moi:sia',
      chargement: false,
    } as never);
    afficher();
    expect(screen.getByText(/Les alertes servent aux clients/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Retour au Mur' }));
    expect(screen.getByText('écran mur')).toBeInTheDocument();
  });

  it('la flèche retour ramène au Mur', () => {
    afficher();
    fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
    expect(screen.getByText('écran mur')).toBeInTheDocument();
  });
});
