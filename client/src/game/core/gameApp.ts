import type { ServerPayloads } from '@shared/protocols/index.ts';
import { HUMAN_TOOLS } from '@shared/constants/index.ts';
import type { DetectSkillId, SkillId } from '@shared/types/index.ts';
import { DETECT_SKILL_IDS } from '@shared/types/index.ts';
import { NetClient } from '../../multiplayer/netClient.ts';
import { commands, useGame } from '../../store/gameStore.ts';
import { installDebugHook } from './debugHook.ts';
import { FrameStats } from './frameStats.ts';
import { InputController, type InputCommand } from './input.ts';
import { Match } from './match.ts';
import { PhaseSounds } from './phaseSounds.ts';
import { RenderHost } from './renderer.ts';
import { Session } from './session.ts';
import { createAudio } from './wiring.ts';

/** Top level of the client: owns the loop and decides whether the lobby or a match is on screen. */
export class GameApp {
  readonly net = new NetClient();
  readonly host: RenderHost;
  readonly input: InputController;
  readonly stats = new FrameStats();
  match: Match | null = null;
  private readonly audio = createAudio();
  private readonly phaseSounds = new PhaseSounds(this.audio);
  private readonly session = new Session(this.net);
  private last = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.host = new RenderHost(canvas);
    this.input = new InputController(canvas);
    this.wireNet();
    this.wireCommands();
    this.wireInput();
    this.wireSettings();
    this.host.onContext = (lost) => {
      const { toast } = useGame.getState();
      if (lost) toast('顯示卡暫時中斷，正在恢復畫面…', 'bad'); else toast('畫面已恢復', 'good');
    };
    installDebugHook(this);
    this.showLobby();
    this.host.renderer.setAnimationLoop((t) => this.frame(t));
    this.net.connect();
  }

  /* ---------- network ---------- */

  private wireNet(): void {
    const { net } = this, set = useGame.getState().set;
    net.onStatus = (s) => { set({ net: s }); if (s === 'open') this.session.onOpen(); };
    net.on('PONG', () => set({ rtt: net.rtt, clockOffset: net.now() - Date.now() }));
    net.on('ROOM_STATE', (p) => this.onRoom(p));
    net.on('PLAYER_JOINED', (p) => useGame.getState().toast(`${p.player.name} 加入了房間`));
    net.on('PLAYER_LEFT', (p) => useGame.getState().toast(p.reason === 'disconnected' ? `${p.name} 斷線了` : `${p.name} 離開了`));
    net.on('GAME_STARTED', (p) => this.startMatch(p));
    net.on('GAME_STATE', (p) => this.match?.onSnapshot(p));
    net.on('PLAYER_MOVED', (p) => this.match?.onMoved(p));
    net.on('PLAYER_TRANSFORMED', (p) => this.match?.onTransformed(p));
    net.on('PLAYER_CAUGHT', (p) => { this.match?.onCaught(p); useGame.getState().toast(`${p.name} 被抓到了！`, useGame.getState().role === 'human' ? 'good' : 'bad'); });
    net.on('PLAYER_RESPAWNED', (p) => this.match?.onRespawned(p));
    net.on('OBJECT_UPDATED', (p) => this.match?.setObject(p.id, p.state, true));
    net.on('WORLD_EVENT', (p) => this.match?.onEvent(p));
    net.on('PAW_PRINTS', (p) => this.match?.onPawPrints(p));
    net.on('CLUE', (p) => { this.match?.onClue(p); set({ clues: [...useGame.getState().clues, p] }); });
    net.on('SCORE_UPDATED', (p) => this.onScore(p));
    net.on('TASK_UPDATED', (p) => {
      const { self } = useGame.getState();
      if (self) set({ self: { ...self, task: p.task } });
      if (p.task.done) useGame.getState().toast(`任務完成：${p.task.text}`, 'good');
    });
    net.on('GAME_ENDED', (p) => {
      const role = useGame.getState().role;
      set({ results: p.results, menu: 'none', prompt: null });
      this.input.setActive(false);
      this.audio.music('results');
      this.audio.play(p.results.winner === role ? 'victory' : 'defeat');
      if (p.results.winner === role) this.match?.celebrate();
    });
    net.on('ERROR', () => this.audio.play('ui_error'));
    this.session.onGone = () => { this.endMatch(); set({ room: null, results: null }); };
  }

  private onRoom(p: ServerPayloads['ROOM_STATE']): void {
    const { phase } = p.room;
    if (phase === 'WAITING' || phase === 'CLOSED') { this.endMatch(); useGame.getState().set({ results: null }); }
    if (phase === 'CLOSED') useGame.getState().toast('房間已關閉', 'bad');
    this.input.setActive(this.match?.loaded === true && isLive(phase));
  }

  private onScore(p: ServerPayloads['SCORE_UPDATED']): void {
    const { room, selfId, set, toast } = useGame.getState();
    if (room) set({ room: { ...room, players: room.players.map((x) => (x.id === p.playerId ? { ...x, score: p.score } : x)) } });
    if (p.playerId !== selfId) return;
    if (p.delta === 0) toast(p.reason); else toast(`${p.delta > 0 ? '+' : ''}${p.delta} ${p.reason}`, 'score');
  }

  /* ---------- scenes ---------- */

  /** The lobby scene itself is the UI's `uiStage`. */
  private showLobby(): void { this.audio.music('lobby'); }

  private startMatch(p: ServerPayloads['GAME_STARTED']): void {
    const { set } = useGame.getState();
    set({ role: p.role, results: null, clues: [], prompt: null, copySkin: null, guide: null });
    if (this.match?.map.id === p.map && this.match.role === p.role) { this.match.resume(p); return; }
    this.match?.dispose();
    set({ menu: 'none', self: null, loading: { active: true, progress: 0, text: '貓咪們正在就定位…' } });
    const match = new Match(p, { net: this.net, input: this.input, host: this.host, audio: this.audio, quality: useGame.getState().settings.quality });
    this.match = match;
    const current = () => this.match === match;
    match.load((progress) => { if (current()) set({ loading: { active: progress < 1, progress, text: '貓咪們正在就定位…' } }); }).then(() => {
      if (current()) this.input.setActive(isLive(useGame.getState().room?.phase));
    }).catch((err: unknown) => {
      console.error('[match] load failed', err);
      if (!current()) return;
      set({ loading: { active: false, progress: 0, text: '' } });
      useGame.getState().toast('地圖載入失敗，請重新整理頁面', 'bad');
    });
  }

  private endMatch(): void {
    if (!this.match) return;
    this.input.setActive(false);
    this.match.dispose();
    this.match = null;
    this.host.renderer.renderLists.dispose();
    useGame.getState().set({
      role: null, self: null, own: null, lockTarget: null, clues: [], prompt: null, copySkin: null, guide: null, act: null, menu: 'none', loading: { active: false, progress: 0, text: '' },
    });
    this.showLobby();
  }

  /* ---------- commands, input, settings ---------- */

  private wireCommands(): void {
    const { net, session } = this, { set } = useGame.getState();
    const offline = () => {
      useGame.getState().toast('尚未連上伺服器，請稍候再試', 'bad');
      if (net.status === 'closed') net.connect();
    };
    Object.assign(commands, {
      createRoom: (p) => { session.remember(p.name, p.skin); if (!net.send('CREATE_ROOM', p)) offline(); },
      joinRoom: (p) => { session.remember(p.name, p.skin); if (!net.send('JOIN_ROOM', p)) offline(); },
      leaveRoom: () => session.leave(),
      ready: (ready) => net.send('READY', { ready }),
      setSkin: (skin) => net.send('PLAYER_ACTION', { kind: 'set_skin', skin }),
      setMap: (map) => net.send('PLAYER_ACTION', { kind: 'set_map', map }),
      addBot: () => net.send('PLAYER_ACTION', { kind: 'add_bot' }),
      removeBot: (id) => net.send('PLAYER_ACTION', { kind: 'remove_bot', id }),
      setDifficulty: (difficulty) => net.send('PLAYER_ACTION', { kind: 'set_difficulty', difficulty }),
      setSoloRole: (role) => net.send('PLAYER_ACTION', { kind: 'set_role', role }),
      start: () => net.send('PLAYER_ACTION', { kind: 'start' }),
      playAgain: () => net.send('PLAYER_ACTION', { kind: 'play_again' }),
      useSkill: (p) => {
        if (p.objectId || isDetect(p.skill)) net.send('USE_SKILL', p); else this.match?.useSkill(p.skill);
        set({ menu: 'none' });
      },
      mimic: (action) => { this.match?.mimic(action); set({ menu: 'none' }); },
      resume: () => set({ menu: 'none' }),
      drawsUiStage: true,
      previewMeow: (skin) => this.audio.play(`meow_${skin}`),
      uiSound: (name) => this.audio.play(name),
    } satisfies typeof commands);
  }

  private wireInput(): void {
    this.input.onCommand = (c) => this.onCommand(c);
    this.input.onLockLost = () => useGame.getState().set({ menu: 'pause' });
    for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, () => this.audio.unlock(), { once: true });
  }

  private onCommand(c: InputCommand): void {
    const { menu, set, role } = useGame.getState(), match = this.match;
    if (!match?.loaded) return;
    switch (c) {
      case 'act': return role === 'human' ? match.catch() : match.act();
      case 'interact': return match.interact();
      case 'skills':
        if (role === 'cat') set({ menu: menu === 'skills' ? 'none' : 'skills' });
        else if (HUMAN_TOOLS && menu === 'none') match.markSuspect();
        return;
      case 'transform':
        if (role === 'cat') this.net.send('TRANSFORM', {});
        return;
      case 'pause': return set({ menu: menu === 'none' ? 'pause' : 'none' });
      default: {
        const slot = Number(c.slice(4)), detect = DETECT_SKILL_IDS[slot - 1];
        if (role === 'cat') match.mimicSlot(slot);
        else if (HUMAN_TOOLS && detect) this.net.send('USE_SKILL', { skill: detect });
      }
    }
  }

  private wireSettings(): void {
    const apply = () => {
      const { settings: s } = useGame.getState();
      this.input.sensitivity = s.sensitivity;
      this.audio.setVolumes(s);
      this.host.setQuality(s.quality);
      this.match?.setQuality(s.quality);
    };
    apply();
    useGame.subscribe((now, before) => {
      if (now.settings !== before.settings) apply();
      if (now.menu !== before.menu) this.input.setMenuOpen(now.menu !== 'none');
    });
  }

  /* ---------- loop ---------- */

  private frame(t: number): void {
    const dt = Math.min(0.25, (t - this.last) / 1000), begin = performance.now(), frameMs = t - this.last;
    this.last = t;
    if (dt <= 0) return;
    const match = this.match, { room, uiStage } = useGame.getState();
    this.phaseSounds.update(room?.phase ?? null, room?.phaseEndsAt ?? 0, this.net.now());
    // The match keeps running behind the UI's role reveal and podium.
    if (match?.loaded) match.update(dt);
    if (uiStage) { uiStage.update(dt, this.host.camera); this.host.render(uiStage.scene); }
    else if (match?.loaded) this.host.render(match.scene);
    else this.host.clear(CLEAR_COLOR);
    this.stats.add(frameMs, performance.now() - begin);
    this.host.adapt(dt);
  }
}

const CLEAR_COLOR = 0x46b095;
const isLive = (phase: string | undefined) => phase === 'COUNTDOWN' || phase === 'PREPARATION' || phase === 'PLAYING';
const isDetect = (s: SkillId | DetectSkillId): s is DetectSkillId => (DETECT_SKILL_IDS as readonly string[]).includes(s);
