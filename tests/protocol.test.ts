import { describe, expect, it } from 'vitest';
import { packEntity, parseClientMessage, unpackEntity } from '@shared/protocols/index.ts';

const env = (t: string, p: unknown) => JSON.stringify({ t, room: '', pid: '', seq: 1, p });

describe('protocol', () => {
  it('accepts valid and rejects malformed messages', () => {
    expect(parseClientMessage(env('READY', { ready: true }))?.t).toBe('READY');
    for (const bad of ['{', '[]', env('READY', { ready: 1 }), env('constructor', {}), env('PLAYER_INPUT', { inputs: [] }),
      env('PLAYER_INPUT', { inputs: [{ seq: 1, mx: 99, mz: 0, yaw: 0, sprint: false, jump: false, crouch: false }] })]) {
      expect(parseClientMessage(bad)).toBeNull();
    }
  });
  it('round-trips an entity', () => {
    const e = { id: 7, kind: 'cat', skin: 'gray', x: 1.25, y: 0, z: -3.5, yaw: 1, action: 'groom', grounded: true, crouch: false, hidden: true, invulnerable: false } as const;
    expect(unpackEntity(packEntity(e))).toEqual(e);
  });
});
