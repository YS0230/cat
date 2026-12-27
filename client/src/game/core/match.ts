import { Color, Group, Scene, Vector3 } from 'three';
import { BODY, SKILLS, TICK_DT } from '@shared/constants/index.ts';
import { nearestLook } from '@shared/sim/nearestLook.ts';
import { clearLine } from '@shared/sim/sight.ts';
import { wrapAngle } from '@shared/sim/movement.ts';
import { MAPS } from '@shared/maps/index.ts';
import type { ServerPayloads } from '@shared/protocols/index.ts';
import type {
  Clue, EntityState, InteractableDef, MapDef, MimicAction, MoveInput, ObjectState, Role, SelfState, SkillId, Vec3, WorldEvent,
} from '@shared/types/index.ts';
import { MIMIC_ACTIONS } from '@shared/types/index.ts';
import type { NetClient } from '../../multiplayer/netClient.ts';
import { tickStretch } from '../../multiplayer/interpolation.ts';
import { Predictor, type Pose } from '../../multiplayer/prediction.ts';
import { useGame } from '../../store/gameStore.ts';
import { BodyTurn } from '../camera/bodyTurn.ts';
import { openYaw, SPAWN_PITCH, ThirdPersonCamera } from '../camera/thirdPersonCamera.ts';
import type { AudioSystem, MapView, Quality, VfxSystem } from '../contracts.ts';
import { Markers } from '../interactions/markers.ts';
import { PawTrails } from '../interactions/pawTrails.ts';
import { pickAimed, Suspects } from '../interactions/suspects.ts';
import { sameAction, smartAction, type SmartAction } from '../interactions/smartAction.ts';
import { guideFor, type Guide } from '../interactions/taskGuide.ts';
import { nearestInteractable, pickLockOn, type LockOn } from '../interactions/targeting.ts';
import { EntityManager, type SelfPose } from '../npcs/entityManager.ts';
import { clearOfProps } from '../physics/index.ts';
import type { InputController } from './input.ts';
import { ChaseMusic } from './chaseMusic.ts';
import type { RenderHost } from './renderer.ts';
import { characterFactory, createMapView, createVfx } from './wiring.ts';
import { playWorldEvent, type EventContext } from './worldEvents.ts';

const POSES: ReadonlySet<string> = new Set<MimicAction>(['sit', 'sleep', 'groom', 'eat', 'play']);

export interface MatchServices { net: NetClient; input: InputController; host: RenderHost; audio: AudioSystem; quality: Quality }

/** Input seq keeps rising for the whole page life, so a resumed seat never replays old numbers. */
let nextSeq = 1;

/** One running match: owns its scene and everything in it, and is thrown away afterwards. */
export class Match {
  readonly scene = new Scene();
  readonly map: MapDef;
  role: Role;
  selfId: number;
  loaded = false;
  readonly predictor: Predictor;
  readonly entities: EntityManager;
  readonly camera: ThirdPersonCamera;
  lock: LockOn | null = null;
  private readonly bodies = new Group();
  private readonly vfx: VfxSystem;
  private readonly markers = new Markers();
  readonly pawTrails = new PawTrails();
  private readonly suspects = new Suspects();
  private readonly music: ChaseMusic;
  private view: MapView | null = null;
  private readonly objects = new Map<string, ObjectState>();
  private readonly defs: ReadonlyMap<string, InteractableDef>;
  private allies: Record<string, number> = {};
  private latest: SelfState | null = null;
  private accumulator = 0;
  private lastInput: MoveInput | null = null;
  private uiTimer = 0;
  private lastUiKey = '';
  private highlighted: string | null = null;
  private guide: Guide | null = null;
  private disposed = false;
  private steered = false;
  private shownPose: Pose | null = null;
  private readonly bodyTurn = new BodyTurn();
  private lastPrank: { x: number; z: number; at: number } | null = null;
  private readonly focus = new Vector3();

  constructor(start: ServerPayloads['GAME_STARTED'], private readonly s: MatchServices) {
    this.map = MAPS[start.map];
    this.role = start.role;
    this.selfId = start.entityId;
    this.predictor = new Predictor(BODY[start.role], this.map);
    this.camera = new ThirdPersonCamera(s.host.camera, this.map);
    this.scene.background = new Color(0xffe2bd);
    this.vfx = createVfx(this.scene);
    this.vfx.setQuality(s.quality);
    this.vfx.setMap?.(this.map);
    this.entities = new EntityManager(this.bodies, characterFactory, { vfx: this.vfx, audio: s.audio });
    this.music = new ChaseMusic(s.audio);
    this.defs = new Map(this.map.interactables.map((d) => [d.id, d]));
    this.scene.add(this.bodies, this.markers.root, this.pawTrails.mesh);
    if (!this.vfx.root.parent) this.scene.add(this.vfx.root);
    this.apply(start);
  }

  /** Start with a clear boom and the room ahead. A cat keeps its real facing if it can: others see it. */
  private faceRoom(at: Vec3, facing: number): void {
    this.s.input.yaw = openYaw(this.map, at, this.role, facing);
    this.s.input.pitch = SPAWN_PITCH[this.role];
    this.bodyTurn.reset(this.s.input.yaw);
    this.camera.cut();
  }

  async load(progress: (f: number) => void): Promise<void> {
    await characterFactory.preload();
    progress(0.4);
    const view = await createMapView(this.map.id, this.s.quality);
    if (this.disposed) { view.dispose(); return; }
    this.view = view;
    this.scene.add(view.root);
    for (const [id, state] of this.objects) view.setObjectState(id, state, false);
    progress(0.8);
    // Compile shaders behind the loading screen, not on the first frame.
    await this.s.host.renderer.compileAsync(this.scene, this.s.host.camera).catch(() => {});
    if (this.disposed) return;
    this.loaded = true;
    this.entities.clock.forgetDelays();
    this.s.audio.ambience(this.map.id);
    progress(1);
  }

  /** First start, or a resumed seat in the same match. */
  resume(start: ServerPayloads['GAME_STARTED']): void {
    // The server sends the prints again.
    this.pawTrails.clear();
    this.entities.clear();
    this.predictor.ready = false;
    this.predictor.state = null;
    this.latest = null;
    this.shownPose = null;
    this.steered = this.predictor.external = false;
    this.role = start.role;
    this.apply(start);
  }

  private apply(start: ServerPayloads['GAME_STARTED']): void {
    this.selfId = start.entityId;
    this.setAllies(start.allies);
    for (const d of this.map.interactables) this.setObject(d.id, start.objects[d.id] ?? 'intact', false);
  }

  /* ---------- server messages ---------- */

  onSnapshot(p: ServerPayloads['GAME_STATE']): void {
    if (p.self.entityId !== this.selfId) {
      this.selfId = p.self.entityId;
      this.setAllies(this.allies);
    }
    this.entities.onSnapshot(p, this.s.net.now());
    const first = !this.predictor.ready;
    this.predictor.reconcile(p.self, this.accumulator / TICK_DT);
    if (first) this.faceRoom(p.self.move, p.self.move.yaw);
    this.latest = p.self;
    this.publishSelf(p.self);
  }

  /** The HUD needs scores and cooldowns at once, the rest only a few times a second. */
  private publishSelf(self: SelfState): void {
    const key = `${self.entityId}|${self.score}|${self.teams.cat}|${self.teams.human}|${self.locked}|${self.catches}|${JSON.stringify(self.cooldowns)}|${self.task?.id}${self.task?.progress}${self.task?.done}|${self.pawsDirtyUntil !== undefined}|${Math.round(self.move.stamina * 20)}`;
    if (key === this.lastUiKey) return;
    this.lastUiKey = key;
    useGame.getState().set({ self });
  }

  onMoved(p: ServerPayloads['PLAYER_MOVED']): void {
    this.predictor.snap(p.pos, p.yaw);
    this.shownPose = null;
    this.steered = this.predictor.external = false;
    if (p.reason !== 'correction') this.faceRoom(p.pos, p.yaw);
  }

  setAllies(allies: Record<string, number> | undefined): void {
    this.allies = allies ?? {};
    // Belt and braces: the server never sends allies to the human.
    this.markers.setAllies(this.role === 'cat' ? Object.values(this.allies).filter((id) => id !== this.selfId) : []);
  }

  setObject(id: string, state: ObjectState, animate: boolean): void {
    this.objects.set(id, state);
    this.view?.setObjectState(id, state, animate);
  }

  onTransformed(p: ServerPayloads['PLAYER_TRANSFORMED']): void {
    this.vfx.play('transform', p.pos);
    this.s.audio.play('transform', p.pos);
  }

  onCaught(p: ServerPayloads['PLAYER_CAUGHT']): void {
    this.vfx.play('caught', { ...p.pos, y: p.pos.y + 0.4 });
    this.s.audio.play('caught', p.pos);
    if (p.entityId === this.selfId) this.camera.addShake(0.6);
  }

  onRespawned(p: ServerPayloads['PLAYER_RESPAWNED']): void {
    if (p.allies) this.setAllies(p.allies);
    if (p.pos) { this.vfx.play('respawn', p.pos); this.s.audio.play('transform', p.pos, 0.6); }
  }

  onClue(clue: Clue): void {
    this.markers.addClue(clue);
    this.s.audio.play('clue');
    for (const m of clue.markers) this.vfx.play('clue_ping', m.pos, { scale: Math.max(1, m.radius) });
  }

  onPawPrints(p: ServerPayloads['PAW_PRINTS']): void { this.pawTrails.add(p.prints); }

  onEvent(ev: WorldEvent): void {
    if (ev.e === 'witness') this.markers.addWitness(clearOfProps(this.map, ev.pos));
    if (ev.e === 'chase_taunt') this.music.excite();
    // A prank arrives as a skill event plus a noise from the same spot; one sound is enough.
    if (ev.e === 'skill' && ev.objectId) this.lastPrank = { ...ev.pos, at: performance.now() };
    const k = this.lastPrank;
    if (ev.e === 'noise' && k && performance.now() - k.at < 250 && Math.hypot(ev.pos.x - k.x, ev.pos.z - k.z) < 0.1) return;
    playWorldEvent(ev, this.eventContext());
  }

  private eventContext(): EventContext {
    return {
      selfId: this.selfId, entities: this.entities, vfx: this.vfx, audio: this.s.audio, objects: this.defs,
      shake: (a) => this.camera.addShake(a), dashed: () => this.camera.dashKick(),
    };
  }

  /* ---------- player intents ---------- */

  private nearest(skill?: SkillId): InteractableDef | null {
    const pos = this.predictor.state;
    return pos && nearestInteractable(this.map.interactables, {
      states: this.objects, pos, role: this.role, hidden: this.own()?.hidden ?? false, preparing: useGame.getState().room?.phase !== 'PLAYING',
    }, skill);
  }
  private own(): EntityState | undefined { return this.entities.entities.get(this.selfId)?.track.latest; }

  interact(): void {
    // Climbing out never depends on what is in reach: the server may have let us in from slightly further away.
    if (this.own()?.hidden) { this.s.net.send('USE_SKILL', { skill: 'hide_box' }); return; }
    const target = this.offered();
    if (target) this.s.net.send('INTERACT_OBJECT', { objectId: target.id });
  }

  /** The object that is outlined and offered: the one Q would take, so E and Q agree. A box in front stays with E. */
  private offered(): InteractableDef | null {
    const near = this.nearest(), a = near?.kind === 'box' ? null : this.smart();
    return a?.do === 'object' ? this.defs.get(a.id) ?? near : near;
  }
  /** What Q does here and now; also what its button says. */
  private smart(): SmartAction | null {
    const own = this.own(), pos = this.predictor.state;
    if (this.role !== 'cat' || !own || !pos || own.action === 'caught' || useGame.getState().room?.phase !== 'PLAYING') return null;
    return smartAction(this.latest?.task ?? null, this.guide, this.map.interactables, { states: this.objects, pos, role: 'cat', hidden: own.hidden, preparing: false });
  }
  act(): void {
    const a = this.smart(), net = this.s.net;
    if (!a) { const { guide, room, toast } = useGame.getState(); if (room?.phase === 'PLAYING' && this.own()?.action !== 'caught') toast(guide?.text ?? '附近沒有可以搗蛋的東西'); return; }
    switch (a.do) {
      case 'object': net.send('INTERACT_OBJECT', { objectId: a.id }); return;
      case 'leave': return this.interact();
      // Pressing again must not break off a pose that is already counting.
      case 'pose': if (!POSES.has(this.own()?.action ?? '')) this.mimic('sit'); return;
      case 'meow': net.send('USE_SKILL', { skill: 'meow' }); return;
      case 'transform': net.send('TRANSFORM', {});
    }
  }

  useSkill(skill: SkillId): void {
    if (SKILLS[skill].targets.length === 0) { this.s.net.send('USE_SKILL', { skill }); return; }
    const t = this.nearest(skill);
    this.s.net.send('USE_SKILL', t ? { skill, objectId: t.id } : { skill });
  }

  /** Slot keys: pressing the held pose again stands up. */
  mimicSlot(slot: number): void {
    const wanted = MIMIC_ACTIONS[slot] ?? 'none';
    this.mimic(this.own()?.action === wanted ? 'none' : wanted);
  }
  mimic(action: MimicAction): void { this.s.net.send('PLAYER_ACTION', { kind: 'mimic', action }); }

  catch(): void {
    if (this.role !== 'human') return;
    const yaw = this.lock?.yaw ?? this.s.input.yaw;
    this.bodyTurn.swing(yaw);
    this.s.net.send('CATCH_ATTEMPT', this.lock ? { targetId: this.lock.id, yaw } : { yaw });
  }

  /** Q as the human: marks the cat under the crosshair, or the one the reticle is locked on. */
  markSuspect(): void {
    if (useGame.getState().room?.phase !== 'PLAYING') return;
    const cam = this.s.host.camera, dir = cam.getWorldDirection(new Vector3());
    const cat = pickAimed(this.visible(), cam.position, dir, (e) => this.inSight(e)) ?? (this.lock ? this.entities.entities.get(this.lock.id)?.shown : undefined);
    if (!cat) { useGame.getState().toast('先把準心對準一隻貓'); return; }
    this.suspects.toggle(cat, this.s.net.now());
    this.s.audio.play('ui_click');
  }
  /** Seen from the camera, not from the body: what counts is what is on the screen. */
  private inSight(e: Vec3): boolean {
    const eye = this.s.host.camera.position;
    return [0.2, 0.5].some((h) => clearLine(this.map.colliders, eye, { x: e.x, y: e.y + h, z: e.z }));
  }
  get shownSuspects(): number[] { return this.markers.suspectIds; }
  get shownWitness(): number { return this.markers.witnessed; }

  /* ---------- frame ---------- */

  update(dt: number): void {
    const { net, input } = this.s, now = net.now(), p = this.predictor;
    const sent: MoveInput[] = [];
    let last: MoveInput | null = null;
    this.accumulator += Math.min(dt, 0.25) / tickStretch(p.pendingCount, net.rtt);
    while (this.accumulator >= TICK_DT) {
      this.accumulator -= TICK_DT;
      if (!p.ready || net.status !== 'open') continue;
      last = input.sample(nextSeq++);
      p.step(last);
      sent.push(last);
    }
    // One message per frame; only a stall makes it carry more than one tick.
    for (let i = 0; i < sent.length; i += 8) net.send('PLAYER_INPUT', { inputs: sent.slice(i, i + 8) });
    if (last) this.lastInput = last;
    p.decay(dt);

    const self = this.updateSelf(dt);
    this.entities.update(dt, now, self, this.s.host.camera);
    this.updateTargets(dt, self);
    this.markers.update(dt, now, (id) => { const v = this.entities.entities.get(id); return v?.view ? v.shown : undefined; }, this.lock);
    if (this.role === 'human') this.updateSuspects(dt, now);
    this.markers.setGuide(this.guide?.goal ? this.goalPos(this.guide.goal) : null, self, this.s.host.camera.position);
    if (!useGame.getState().room?.pause) this.pawTrails.update(dt);
    if (self) {
      this.focus.set(self.x, self.y, self.z);
      this.music.update(dt, this.role, this.selfId, self, this.entities.entities.values());
    }
    this.view?.update(dt, this.focus);
    this.vfx.update(dt, this.s.host.camera);
    this.s.audio.setListener(this.s.host.camera.position, input.yaw);
  }

  /**
   * Predicted while in control. When the server walks the body itself (act_npc) it is played back like
   * any other cat, because raw 15 Hz snapshots would stutter; both switches are blended.
   */
  private selfPose(): Pose {
    const p = this.predictor, own = this.entities.entities.get(this.selfId), v = this.latest?.move;
    const walked = this.latest?.locked === true && own?.track.latest.action !== 'caught' && v !== undefined
      && (this.steered || (own?.track.latest.action === 'none' && Math.hypot(v.vx, v.vz) > 0.3));
    let pose = p.pose(this.accumulator / TICK_DT);
    const source = (): Pose => {
      if (!walked || !own) { const o = p.offset; return { x: pose.x - o.x, y: pose.y - o.y, z: pose.z - o.z, yaw: pose.yaw - o.yaw }; }
      const t = own.track.smooth(this.entities.clock.time);
      return { x: t.x, y: t.y, z: t.z, yaw: t.yaw };
    };
    if (walked !== this.steered) {
      this.steered = p.external = walked;
      if (this.shownPose) p.blendFrom(this.shownPose, source());
    }
    const base = source(), o = p.offset;
    pose = { x: base.x + o.x, y: base.y + o.y, z: base.z + o.z, yaw: wrapAngle(base.yaw + o.yaw) };
    this.shownPose = pose;
    return pose;
  }

  private updateSelf(dt: number): SelfPose | null {
    const { input } = this.s, state = this.predictor.state;
    if (!state) return null;
    const pose = { ...this.selfPose() };
    const free = !this.latest?.locked, crouch = free && (this.lastInput?.crouch ?? false);
    this.camera.update(dt, {
      ...pose, role: this.role, crouch, aim: input.aim,
      sprinting: Math.hypot(state.vx, state.vz) > BODY[this.role].walk * 1.35,
      focus: this.role === 'human' && useGame.getState().clues.some((c) => c.kind === 'focus'),
    }, input.yaw, input.pitch);
    if (this.role === 'human') {
      const steered = Math.hypot(state.vx, state.vz) > 0.3 || this.latest?.locked === true && this.own()?.action !== 'none';
      pose.yaw = this.bodyTurn.update(dt, pose.yaw, input.yaw, steered);
      if (!steered && free) this.predictor.faceStanding(pose.yaw);
    }
    return { id: this.selfId, ...pose, grounded: state.grounded, crouch, opacity: this.camera.fade };
  }

  private updateTargets(dt: number, self: SelfPose | null): void {
    const phase = useGame.getState().room?.phase;
    const live = phase === 'PLAYING' || phase === 'PREPARATION';
    this.lock = this.role === 'human' && phase === 'PLAYING' && self
      ? pickLockOn(this.visible(), self, this.s.input.yaw, this.lock?.id ?? null) : null;
    this.uiTimer -= dt;
    if (this.uiTimer > 0) return;
    this.uiTimer = 0.12;
    const store = useGame.getState(), now = this.s.net.now(), own = this.own();
    const target = self && live && own && own.action !== 'caught'
      ? this.offered() : null;
    this.publishOwn(own);
    this.updateGuide(self);
    const act = this.smart();
    if (!sameAction(act, store.act)) store.set({ act });
    const id = target?.id ?? null;
    if (id !== this.highlighted) { this.highlighted = id; this.view?.highlight(id); }
    // Inside a box the HUD already says how to leave.
    const offer = own?.hidden ? null : target;
    if ((offer?.id ?? null) !== (store.prompt?.objectId ?? null)) store.set({ prompt: offer ? { objectId: offer.id, label: offer.label } : null });
    if (self && own?.kind === 'cat') {
      // The server's own rule, on the latest positions rather than the smoothed ones, so the hint is what F does.
      const copySkin = nearestLook(this.otherCats(), self, own.skin);
      if (copySkin !== store.copySkin) store.set({ copySkin });
    }
    if (store.clues.some((c) => c.expiresAt <= now)) store.set({ clues: store.clues.filter((c) => c.expiresAt > now) });
  }

  /** The human walks on between two looks at the task. */
  private goalPos(goal: { id: string; pos: Vec3 }): Vec3 {
    const h = goal.id === 'human' ? this.human() : undefined;
    return h ? { x: h.x, y: h.y + 1.75, z: h.z } : { x: goal.pos.x, y: goal.pos.y + 0.35, z: goal.pos.z };
  }
  private human(): EntityState | undefined { for (const v of this.entities.entities.values()) if (v.shown.kind === 'human') return v.shown; return undefined; }

  private updateGuide(self: SelfPose | null): void {
    const { room, guide, set } = useGame.getState(), task = this.latest?.task, own = this.own();
    this.guide = this.role === 'cat' && self && task && room?.phase === 'PLAYING' && !own?.hidden && own?.action !== 'caught'
      ? guideFor(task, { defs: this.map.interactables, states: this.objects, pos: self, human: this.human() ?? null, current: this.guide?.goal?.id ?? null }) : null;
    const g = this.guide, metres = g?.goal && self ? Math.round(Math.hypot(g.goal.pos.x - self.x, g.goal.pos.z - self.z)) : null;
    if (g?.text !== guide?.text || g?.near !== guide?.near || metres !== (guide?.metres ?? null)) set({ guide: g ? { text: g.text, near: g.near, metres } : null });
  }

  private updateSuspects(dt: number, now: number): void {
    this.suspects.update(now, (id) => this.entities.entities.get(id)?.track.latest);
    const shown: EntityState[] = [];
    for (const id of this.suspects.ids()) { const v = this.entities.entities.get(id); if (v?.view && !v.shown.hidden && this.inSight(v.shown)) shown.push(v.shown); }
    this.markers.setSuspects(shown, dt);
  }

  private publishOwn(e: EntityState | undefined): void {
    const { own, lockTarget, set } = useGame.getState();
    if (e && !(own && own.skin === e.skin && own.action === e.action && own.hidden === e.hidden && own.crouch === e.crouch && own.invulnerable === e.invulnerable)) {
      set({ own: { skin: e.skin, action: e.action, hidden: e.hidden, crouch: e.crouch, invulnerable: e.invulnerable } });
    }
    const cat = this.lock ? this.entities.entities.get(this.lock.id)?.shown : undefined;
    if (cat?.id !== lockTarget?.entityId || cat?.skin !== lockTarget?.skin) set({ lockTarget: cat ? { entityId: cat.id, skin: cat.skin } : null });
  }

  private *otherCats(): Generator<EntityState> { for (const { track: { latest: e } } of this.entities.entities.values()) if (e.kind === 'cat' && e.id !== this.selfId) yield e; }
  private *visible(): Generator<EntityState> { for (const v of this.entities.entities.values()) if (v.view) yield v.shown; }

  setQuality(q: Quality): void { this.s.quality = q; this.view?.setQuality(q); this.vfx.setQuality(q); }

  celebrate(): void { this.vfx.play('confetti', { x: this.focus.x, y: this.focus.y + 1.2, z: this.focus.z }, { scale: 2 }); }

  dispose(): void {
    this.disposed = true;
    this.entities.dispose();
    this.markers.dispose();
    this.pawTrails.dispose();
    this.vfx.dispose();
    this.view?.dispose();
    this.view = null;
    this.s.audio.ambience(null);
    this.scene.clear();
  }
}
