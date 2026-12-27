import { useEffect } from 'react';
import { useGame } from '../store/gameStore.ts';
import { Dialogs } from './components/panels.tsx';
import { Collection } from './home/Collection.tsx';
import { Home } from './home/Home.tsx';
import { usePassed } from './hooks.ts';
import { Lobby } from './lobby/Lobby.tsx';
import { Hud } from './match/Hud.tsx';
import { Loading, Reveal } from './match/Reveal.tsx';
import { Results } from './results/Results.tsx';
import { ConnectionOverlay } from './shared/ConnectionOverlay.tsx';
import { Toasts } from './shared/Toasts.tsx';
import { StageLayer, type Shot } from './stage/StageLayer.tsx';
import { useUi } from './uiStore.ts';

/** The reveal gives way to the room this long before the countdown ends. */
const REVEAL_LEAD_MS = 1900;

/** Picks the screen from the game state and describes the 3D scene behind it. */
export function App() {
  const room = useGame((s) => s.room), role = useGame((s) => s.role), selfId = useGame((s) => s.selfId), results = useGame((s) => s.results), loading = useGame((s) => s.loading.active);
  const view = useUi((s) => s.view), skin = useUi((s) => s.skin), preview = useUi((s) => s.preview);
  const phase = room?.phase ?? null;
  const revealed = usePassed(phase === 'COUNTDOWN' ? room?.phaseEndsAt ?? 0 : 0, REVEAL_LEAD_MS);

  // An invitation is used up once we are in a room; leaving must lead back to the normal home screen.
  const inRoom = room !== null;
  useEffect(() => {
    if (!inRoom || !useUi.getState().invite) return;
    useUi.getState().set({ invite: '' });
    const url = new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(null, '', url);
  }, [inRoom]);

  let screen, shot: Shot | null = null;
  if (!room || phase === 'CLOSED') {
    screen = view === 'collection' ? <Collection /> : <Home />;
    shot = view === 'collection' ? { kind: 'collection', ...preview } : { kind: 'home' };
  } else if (phase === 'RESULTS') {
    screen = <Results results={results} room={room} />;
    if (results) shot = { kind: 'podium', results };
  } else if (!role) {
    screen = phase === 'WAITING' ? <Lobby room={room} /> : <Loading />;
    if (phase === 'WAITING') shot = { kind: 'lobby', self: selfId, cats: room.players.map(({ id, skin: s, ready }) => ({ id, skin: s, ready })) };
  } else if (phase === 'COUNTDOWN' && !revealed) {
    screen = <Reveal role={role} room={room} />;
    // Any coat but the lobby one would be a guess; the player's own cat is at least theirs.
    shot = { kind: 'reveal', role, skin: room.players.find((p) => p.id === selfId)?.skin ?? skin };
  } else screen = loading ? <Loading /> : <Hud room={room} role={role} counting={phase === 'COUNTDOWN'} />;

  return (
    <div className="app">
      <StageLayer shot={shot} />
      {screen}
      <Toasts />
      <ConnectionOverlay />
      <Dialogs />
    </div>
  );
}
