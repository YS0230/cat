import { Bone, Group, Matrix4, type Object3D, Skeleton, SkinnedMesh, type Sphere } from 'three';
import type { CatSkinId, Role } from '@shared/types/index.ts';
import type { CharacterAnimInput, CharacterView } from '../contracts.ts';
import { animClock } from '../animation/clock.ts';
import { blendPose, clamp, copyPose, ease, newPose } from '../animation/pose.ts';
import { type AnimState, newMemory, selectState } from '../animation/stateSelect.ts';
import type { CharacterAsset } from './assets.ts';
import { CharacterMaterial, characterDepth, type FaceLook, type FaceState } from './characterMaterial.ts';

const IDENTITY = new Matrix4();
/** Animation rate per LOD in Hz; 0 = every frame. */
const LOD_HZ = [0, 30, 15] as const;

export interface FrameInfo {
  state: AnimState; t: number; clock: number; now: number; dt: number;
  speed: number; vy: number; turn: number; accel: number; phase: number;
}

/** Skeleton, meshes, LODs and the crossfading state machine shared by cats and the human. */
export abstract class BaseView<K extends string> implements CharacterView {
  readonly root: Object3D = new Group();
  abstract readonly kind: Role;
  abstract readonly skin: CatSkinId | null;
  protected readonly bones = new Map<string, Bone>();
  protected readonly material: CharacterMaterial;
  private readonly meshes: SkinnedMesh[];
  private readonly skeleton: Skeleton;
  private readonly memory = newMemory();
  private readonly rest: Record<K, number>;
  private readonly target: Record<K, number>;
  private readonly from: Record<K, number>;
  protected readonly out: Record<K, number>;
  private state: AnimState | null = null;
  private stateTime = 0;
  private fade = 1;
  private fadeDur = 0.15;
  private readonly offset = animClock.random() * 40;
  private readonly blinkEvery = 2.6 + animClock.random() * 2.4;
  private life = 0;
  private phase = animClock.random();
  private lod: 0 | 1 | 2 = 0;
  private pending = 0;
  private lastSpeed = 0;

  constructor(asset: CharacterAsset, look: FaceLook, private readonly keys: readonly K[], bound: Sphere) {
    this.rest = newPose(keys);
    this.target = newPose(keys);
    this.from = newPose(keys);
    this.out = newPose(keys);
    this.material = new CharacterMaterial(asset.map, asset.meta, look);
    const list = asset.joints.map((j) => {
      const b = new Bone();
      b.name = j.name;
      b.position.copy(j.local);
      this.bones.set(j.name, b);
      return b;
    });
    asset.joints.forEach((j, i) => { list[j.parent]?.add(list[i] as Bone); });
    this.root.add(list[0] as Bone);
    this.skeleton = new Skeleton(list, asset.joints.map((j) => new Matrix4().makeTranslation(-j.world.x, -j.world.y, -j.world.z)));
    this.meshes = asset.lods.map((g, i) => {
      const m = new SkinnedMesh(g, this.material);
      m.name = `lod${i}`;
      m.castShadow = i < 2;
      m.receiveShadow = true;
      m.customDepthMaterial = characterDepth;
      m.boundingSphere = bound;
      m.visible = i === 0;
      m.bind(this.skeleton, IDENTITY);
      this.root.add(m);
      return m;
    });
  }

  /** Writes the full pose of a state on top of the rest pose. */
  protected abstract evaluate(p: Record<K, number>, f: FrameInfo): void;
  protected abstract fadeFor(state: AnimState): number;
  protected abstract stride(speed: number): number;
  /** Poses the skeleton, adding secondary motion. */
  protected abstract solve(p: Record<K, number>, f: FrameInfo): void;
  protected abstract face(p: Record<K, number>): FaceState;
  /** Where to start an action that is already running when the character appears. */
  protected entryTime(_state: AnimState): number { return 0; }

  update(dt: number, input: CharacterAnimInput): void {
    const hz = LOD_HZ[this.lod];
    this.pending += dt;
    if (hz && this.pending < 1 / hz && this.state !== null) return;
    this.advance(Math.min(this.pending, 0.25), input);
    this.pending = 0;
  }

  private advance(dt: number, input: CharacterAnimInput): void {
    const state = selectState(this.memory, input, dt);
    this.stateTime += dt;
    this.life += dt;
    if (state !== this.state) {
      if (this.state === null) {
        this.fade = 1;
        this.stateTime = this.entryTime(state);
      } else {
        copyPose(this.keys, this.from, this.out);
        this.fadeDur = this.fadeFor(state);
        this.fade = this.fadeDur > 0 ? 0 : 1;
        this.stateTime = 0;
      }
      this.state = state;
    }
    this.phase = (this.phase + (input.speed * dt) / this.stride(input.speed)) % 1;
    const accel = dt > 0 ? (input.speed - this.lastSpeed) / dt : 0;
    this.lastSpeed = input.speed;
    const f: FrameInfo = {
      state, t: this.stateTime, clock: this.life + this.offset, now: animClock.now(), dt,
      speed: input.speed, vy: input.vy, turn: clamp(input.turnRate, -8, 8), accel: clamp(accel, -30, 30), phase: this.phase,
    };
    copyPose(this.keys, this.target, this.rest);
    this.evaluate(this.target, f);
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      blendPose(this.keys, this.out, this.from, this.target, ease(this.fade));
    } else copyPose(this.keys, this.out, this.target);
    this.solve(this.out, f);
    this.material.setFace(this.blink(this.face(this.out), f.clock));
  }

  private blink(face: FaceState, clock: number): FaceState {
    const u = clock % this.blinkEvery;
    const k = u < 0.16 ? Math.sin((u / 0.16) * Math.PI) : 0;
    if (k > 0) {
      face.lidL += (1.02 - Math.min(1, face.lidL)) * k;
      face.lidR += (1.02 - Math.min(1, face.lidR)) * k;
    }
    return face;
  }

  setLod(level: 0 | 1 | 2): void {
    if (level === this.lod) return;
    this.lod = level;
    this.meshes.forEach((m, i) => { m.visible = i === level; });
  }

  setOpacity(alpha: number): void {
    const a = clamp(alpha);
    this.material.u.uOpacity.value = a;
    this.meshes.forEach((m, i) => { m.castShadow = i < 2 && a > 0.5; m.visible = i === this.lod && a > 0.01; });
  }

  dispose(): void {
    this.root.removeFromParent();
    this.material.dispose();
    // Geometry and textures stay cached in the factory; the bone texture belongs to this view.
    this.skeleton.dispose();
  }
}
