import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CHEMINS } from '../src/chemins';
import { Accueil } from '../src/ecrans/accueil/Accueil';

function afficher() {
  render(
    <MemoryRouter initialEntries={[CHEMINS.accueil]}>
      <Routes>
        <Route path={CHEMINS.accueil} element={<Accueil />} />
        <Route path={CHEMINS.inscription} element={<p>écran inscription</p>} />
        <Route path={CHEMINS.connexion} element={<p>écran connexion</p>} />
        <Route path={CHEMINS.mur} element={<p>écran mur</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Accueil (E1)', () => {
  afterEach(() => localStorage.clear());

  it('déjà connecté : l’appli rouverte mène droit au Mur', () => {
    localStorage.setItem(
      'sia.session',
      JSON.stringify({ userId: '@a:sia', accessToken: 'jeton', deviceId: 'APP' }),
    );
    afficher();
    expect(screen.getByText('écran mur')).toBeInTheDocument();
  });

  it('affiche le nom SIA et la mention « sur invitation »', () => {
    afficher();
    expect(screen.getByRole('heading', { name: 'SIA' })).toBeInTheDocument();
    expect(screen.getByText('Sur invitation seulement.')).toBeInTheDocument();
  });

  it('plus d’inscription libre : un seul bouton « Me connecter », et on dit d’où vient le compte', () => {
    afficher();
    expect(screen.queryByRole('button', { name: 'Créer mon compte' })).not.toBeInTheDocument();
    expect(screen.getByText(/te donne ton pseudo et ton code/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Me connecter' }));
    expect(screen.getByText('écran connexion')).toBeInTheDocument();
  });
});
