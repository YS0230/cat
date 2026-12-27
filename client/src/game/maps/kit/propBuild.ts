import type { PropPlacement } from '@shared/types/index.ts';
import type { MapTheme } from '../themes.ts';
import type { Atlas } from './atlas.ts';
import { Mesher, type Region } from './mesher.ts';
import { makeRng } from './rng.ts';

export type V3 = readonly [number, number, number];
/** Offset from the intact pose. */
export interface Pose { p?: V3; r?: V3; s?: number }

/**
 * part: visible when intact, moves to `to` when disturbed.
 * debris: appears when disturbed.
 */
export interface PartDef {
  role: 'part' | 'debris';
  mesh: Mesher;
  pivot: V3;
  to: Pose;
  delay: number;
  time: number;
  /** Extra height at mid-flight. */
  arc: number;
  /** rad/s around Y while disturbed. */
  spin: number;
}
export interface PartOpts { to?: Pose; delay?: number; time?: number; arc?: number; spin?: number }

/** What a prop builder writes into. The body never moves; parts are animated by object state. */
export class PropBuild {
  readonly body = new Mesher();
  /** Small goods that receive but do not cast shadows: they fill shelves by the hundred. */
  readonly detail = new Mesher();
  /** Transparent panes, merged into one mesh per map. */
  readonly glass = new Mesher();
  readonly parts: PartDef[] = [];
  readonly rng: () => number;

  constructor(readonly def: PropPlacement, readonly theme: MapTheme, private readonly atlas: Atlas, readonly interactive: boolean,
    /** Local offset to a clear spot on the floor beside the prop, for things that get knocked down. */
    readonly drop: V3 = [0, 0, 0.4]) {
    this.rng = makeRng(`${def.kind}/${def.variant ?? ''}`);
  }

  get variant(): string { return this.def.variant ?? ''; }
  art(key: string): Region { return this.atlas.get(key); }

  part(pivot: V3, o: PartOpts, fn: (m: Mesher) => void): void {
    if (!this.interactive) { this.body.at(...pivot, () => fn(this.body)); return; }
    const mesh = new Mesher();
    mesh.at(...pivot, () => fn(mesh));
    this.parts.push({ role: 'part', mesh, pivot, to: o.to ?? {}, delay: o.delay ?? 0, time: o.time ?? 0.45, arc: o.arc ?? 0, spin: o.spin ?? 0 });
  }

  debris(pivot: V3, fn: (m: Mesher) => void, o: Pick<PartOpts, 'delay' | 'time' | 'arc'> = {}): void {
    if (!this.interactive) return;
    const mesh = new Mesher();
    mesh.at(...pivot, () => fn(mesh));
    this.parts.push({ role: 'debris', mesh, pivot, to: {}, delay: o.delay ?? 0.25, time: o.time ?? 0.35, arc: o.arc ?? 0, spin: 0 });
  }
}
export type PropBuilder = (b: PropBuild) => void;
