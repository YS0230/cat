import { useGame, commands } from '../../store/gameStore.ts';
import type { GameApp } from './gameApp.ts';

/** Read-only view of what this client already knows, for automated tests. Dev builds or ?debug=1 only. */
export function installDebugHook(app: GameApp): void {
  if (!import.meta.env.DEV && new URLSearchParams(location.search).get('debug') !== '1') return;
  const hook = {
    commands,
    store: () => useGame.getState(),
    self: () => {
      const m = app.match, p = m?.predictor;
      if (!m || !p?.state) return null;
      return {
        entityId: m.selfId, role: m.role, state: { ...p.state }, offset: { ...p.offset }, pending: p.pendingCount, corrections: p.corrections, lastError: p.lastError,
        shown: m.entities.entities.get(m.selfId)?.shown ?? null,
      };
    },
    entities: () => [...(app.match?.entities.entities.values() ?? [])].map((v) => ({
      ...v.shown, latest: { x: v.track.latest.x, y: v.track.latest.y, z: v.track.latest.z }, speed: v.motion.speed, lod: v.lod, drawn: v.view !== null,
    })),
    camera: () => ({ pos: app.host.camera.position.toArray(), yaw: app.input.yaw, pitch: app.input.pitch, fov: app.host.camera.fov, distance: app.match?.camera.distance ?? 0 }),
    look: (yaw: number, pitch: number) => { app.input.yaw = yaw; app.input.pitch = pitch; },
    lock: () => app.match?.lock ?? null,
    /** Suspect marks being drawn, seen pranks being shown, paw prints on the floor. */
    clues: () => ({ suspects: app.match?.shownSuspects ?? [], witnessed: app.match?.shownWitness ?? 0, prints: app.match?.pawTrails.count ?? 0 }),
    loaded: () => app.match?.loaded ?? false,
    stats: () => ({ ...app.stats.summary(), interpDelay: app.match?.entities.clock.delay ?? 0, rtt: app.net.rtt }),
    resetStats: () => app.stats.reset(),
    render: () => {
      const { render, memory, programs } = app.host.renderer.info;
      return { calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? 0 };
    },
  };
  Object.assign(window, { __cat: hook });
}
