import { SKILLS } from '../constants/index.ts';
import type {
  InteractableDef, InteractableKind, MapDef, PoiKind, PointOfInterest, PropPlacement, SkillId, Vec3,
} from '../types/index.ts';
import { collidersFor } from './recipes.ts';

const DEG = Math.PI / 180;

export interface PlaceOpts { rot?: number; y?: number; variant?: string; scale?: number; id?: string }
export interface UseOpts { radius?: number; at?: readonly [number, number, number] }

function skillFor(kind: InteractableKind): SkillId {
  for (const s of Object.values(SKILLS)) if (s.targets.includes(kind)) return s.id;
  throw new Error(`No skill targets ${kind}`);
}

/** Small authoring DSL: place props, attach interactables, derive colliders once at the end. */
export class MapBuilder {
  private readonly props: PropPlacement[] = [];
  private readonly interactables: InteractableDef[] = [];
  private readonly pois: PointOfInterest[] = [];
  private readonly spawns: Vec3[] = [];
  private readonly counts = new Map<string, number>();

  /** rot in degrees; front is +Z at 0, +X at 90. */
  place(kind: string, x: number, z: number, o: PlaceOpts = {}): string {
    const n = (this.counts.get(kind) ?? 0) + 1;
    this.counts.set(kind, n);
    const id = o.id ?? `${kind}_${n}`;
    this.props.push({
      id, kind, pos: { x, y: o.y ?? 0, z }, rotY: (o.rot ?? 0) * DEG,
      ...(o.scale ? { scale: o.scale } : {}), ...(o.variant ? { variant: o.variant } : {}),
    });
    return id;
  }

  /** Places a prop that can be disturbed. The interactable shares the prop's id. */
  use(as: InteractableKind, label: string, kind: string, x: number, z: number, o: PlaceOpts & UseOpts = {}): string {
    const id = this.place(kind, x, z, o);
    this.interactables.push({
      id, kind: as, skill: skillFor(as), propId: id, label, radius: o.radius ?? 1.4,
      pos: o.at ? { x: o.at[0], y: o.at[1], z: o.at[2] } : { x, y: o.y ?? 0, z },
    });
    return id;
  }

  poi(kind: PoiKind, x: number, z: number, yawDeg = 0, y = 0): void {
    this.pois.push({ kind, pos: { x, y, z }, yaw: yawDeg * DEG });
  }

  spawn(...points: (readonly [number, number, number?])[]): void {
    for (const [x, z, y] of points) this.spawns.push({ x, y: y ?? 0, z });
  }

  build(meta: Pick<MapDef, 'id' | 'name' | 'description' | 'bounds' | 'humanSpawn' | 'npcCount'>): MapDef {
    const derived = this.props.map(collidersFor);
    return {
      ...meta, props: this.props,
      colliders: derived.flatMap((d) => d.boxes), ramps: derived.flatMap((d) => d.ramps),
      interactables: this.interactables, pois: this.pois, catSpawns: this.spawns,
    };
  }
}
