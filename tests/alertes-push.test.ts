import { describe, expect, it, vi } from 'vitest';
import { comme, fauxClient } from './faux-matrix';

vi.mock('../src/appareil/push-natif', () => ({ pushNatif: () => null }));
vi.mock('../src/matrix/mur', () => ({
  rejoindreMur: vi.fn(async () => '!mur:sia.tail94dc60.ts.net'),
}));

import { reglerPreventions } from '../src/matrix/notifications';

function client() {
  const addPushRule = vi.fn(async () => ({}));
  const deletePushRule = vi.fn(async () => ({}));
  const c = comme(Object.assign(fauxClient([]), { addPushRule, deletePushRule }) as never);
  return { c, addPushRule, deletePushRule };
}

describe('règles « Préviens-moi » sur le serveur', () => {
  it('client avec une alerte : seulement ce métier dans ce quartier ; la règle large est retirée', async () => {
    const { c, addPushRule, deletePushRule } = client();
    await reglerPreventions(c, true, [{ metier: 'Plombier', zone: 'Akanda' }]);
    expect(addPushRule).toHaveBeenCalledTimes(1);
    expect(addPushRule).toHaveBeenCalledWith('global', 'override', 'sia.alerte.0', {
      conditions: [
        { kind: 'event_match', key: 'type', pattern: 'io.sia.statut' },
        { kind: 'event_match', key: 'room_id', pattern: '!mur:sia.tail94dc60.ts.net' },
        { kind: 'event_match', key: 'content.metier', pattern: '*pl?mb??r*' },
        { kind: 'event_match', key: 'content.zone', pattern: '*?k?nd?*' },
      ],
      actions: ['notify'],
    });
    expect(deletePushRule).toHaveBeenCalledWith('global', 'override', 'sia.alerte.1');
    expect(deletePushRule).toHaveBeenCalledWith('global', 'override', 'sia.alerte.2');
    expect(deletePushRule).toHaveBeenCalledWith('global', 'override', 'sia.prestataires');
  });

  it('alerte « partout » : pas de condition de quartier', async () => {
    const { c, addPushRule } = client();
    await reglerPreventions(c, true, [{ metier: 'Plombier', zone: '' }]);
    const regle = (addPushRule.mock.calls[0] as unknown[] | undefined)?.[3] as unknown as {
      conditions: { key: string }[];
    };
    expect(regle.conditions.map((x) => x.key)).not.toContain('content.zone');
  });

  it('client sans alerte : prévenu pour tout prestataire (règle large), aucune règle d’alerte', async () => {
    const { c, addPushRule, deletePushRule } = client();
    await reglerPreventions(c, true, []);
    expect(addPushRule).toHaveBeenCalledTimes(1);
    expect((addPushRule.mock.calls[0] as unknown[] | undefined)?.[2]).toBe('sia.prestataires');
    expect(deletePushRule).toHaveBeenCalledTimes(3);
  });

  it('prestataire : aucune règle, même s’il reste des alertes sur le compte', async () => {
    const { c, addPushRule, deletePushRule } = client();
    await reglerPreventions(c, false, [{ metier: 'Plombier', zone: '' }]);
    expect(addPushRule).not.toHaveBeenCalled();
    expect(deletePushRule).toHaveBeenCalledTimes(4);
  });

  it('un serveur qui refuse ne fait jamais échouer', async () => {
    const { c, addPushRule, deletePushRule } = client();
    addPushRule.mockRejectedValue(new TypeError('réseau'));
    deletePushRule.mockRejectedValue({ httpStatus: 404 });
    await expect(reglerPreventions(c, true, [{ metier: 'A', zone: '' }])).resolves.toBeUndefined();
  });
});
