import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, type Mesh, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';
import { LAYERS, type Mat } from './mats.ts';

/** UV rectangle inside the atlas. */
export interface Region { u0: number; v0: number; u1: number; v1: number }
export const ATLAS_LAYER = 255;
type V = readonly [number, number, number];

/** Convex stand-in used for ambient occlusion. shape 0 = box, 1 = vertical cylinder, 2 = ellipsoid. */
interface Occluder { inv: Matrix4; h: Vector3; shape: 0 | 1 | 2; c: Vector3; reach: number; scale: number }

const tmpV = new Vector3(), tmpN = new Vector3(), tmpC = new Color(), tmpQ = new Quaternion(), tmpE = new Euler();
const ONE = new Vector3(1, 1, 1);

/**
 * Collects primitives into one vertex-coloured triangle soup.
 * Boxes carry a one-segment bevel with face normals, which shades like a rounded edge at 44 triangles.
 */
export class Mesher {
  /** Scales the tessellation of round shapes; lowered for the low quality level. */
  static detail = 1;
  /** Builds coarse stand-ins that are only drawn into the shadow map: no bevels, no flat labels, nothing tiny. */
  static proxy = false;
  private static seg(n: number, min = 5): number { return Math.max(Math.min(n, min), Math.round(n * Mesher.detail)); }
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly uv: number[] = [];
  readonly surf: number[] = [];
  readonly idx: number[] = [];
  readonly occ: Occluder[] = [];
  /** Vertex -> index of the occluder it belongs to. */
  private readonly own: number[] = [];
  private m = new Matrix4();
  private readonly stack: Matrix4[] = [];
  private seed = 1;

  get vertexCount(): number { return this.pos.length / 3; }

  /** Runs fn inside a translated/rotated frame. Angles in radians, order YXZ. */
  at(x: number, y: number, z: number, fn: () => void, rx = 0, ry = 0, rz = 0, s = 1): void {
    this.stack.push(this.m.clone());
    this.m.multiply(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), new Vector3(s, s, s)));
    fn();
    this.m = this.stack.pop()!;
  }

  private jitter(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  private occlude(shape: 0 | 1 | 2, x: number, y: number, z: number, hx: number, hy: number, hz: number, rot?: Matrix4): number {
    const local = new Matrix4().makeTranslation(x, y, z);
    if (rot) local.multiply(rot);
    const w = this.m.clone().multiply(local), scale = w.getMaxScaleOnAxis();
    this.occ.push({ inv: w.clone().invert(), h: new Vector3(hx, hy, hz), shape, c: new Vector3().setFromMatrixPosition(w), reach: Math.hypot(hx, hy, hz) * scale, scale });
    return this.occ.length - 1;
  }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, mat: Mat, atlas: boolean, own: number): number {
    tmpV.set(x, y, z).applyMatrix4(this.m);
    tmpN.set(nx, ny, nz).transformDirection(this.m);
    tmpC.setHex(mat.c);
    this.pos.push(tmpV.x, tmpV.y, tmpV.z); this.nor.push(tmpN.x, tmpN.y, tmpN.z);
    this.col.push(tmpC.r, tmpC.g, tmpC.b); this.uv.push(u, v);
    this.surf.push(mat.r * 255, mat.me * 255, atlas ? ATLAS_LAYER : mat.p ? LAYERS.indexOf(mat.p) + 1 : 0, mat.e * 255);
    this.own.push(own);
    return this.vertexCount - 1;
  }

  /** Box centred at (x, y, z) with a bevel. Wood grain follows its longest axis. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, mat: Mat, bevel = 0.012): void {
    const H = [w / 2, h / 2, d / 2] as const, P = [x, y, z] as const;
    if (Mesher.proxy) { if (Math.max(w, h, d) > 0.05) this.plainBox(H, P, mat); return; }
    const b = Math.min(bevel, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9);
    const own = this.occlude(0, x, y, z, H[0], H[1], H[2]);
    const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    const ou = this.jitter(), ov = this.jitter();
    const ids: Record<string, number> = {};
    const key = (axis: number, sx: number, sy: number, sz: number) => `${axis}${sx}${sy}${sz}`;
    for (let a = 0; a < 3; a++) {
      const p = (a + 1) % 3, q = (a + 2) % 3;
      const along = p === long ? p : q === long ? q : H[p as 0 | 1 | 2] > H[q as 0 | 1 | 2] ? p : q, across = along === p ? q : p;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const S = [sx, sy, sz] as const, c = [0, 0, 0], n = [0, 0, 0];
        for (let i = 0; i < 3; i++) c[i] = P[i as 0]! + S[i as 0]! * (H[i as 0]! - (i === a ? 0 : b));
        n[a] = S[a as 0]!;
        ids[key(a, sx, sy, sz)] = this.vert(c[0]!, c[1]!, c[2]!, n[0]!, n[1]!, n[2]!, (c[across]! - P[across as 0]!) * mat.d + ou, (c[along]! - P[along as 0]!) * mat.d + ov, mat, false, own);
      }
    }
    const I = (a: number, s: readonly number[]) => ids[key(a, s[0]!, s[1]!, s[2]!)]!;
    for (let a = 0; a < 3; a++) {
      const p = (a + 1) % 3, q = (a + 2) % 3;
      for (const s of [-1, 1]) {
        const c = (sp: number, sq: number) => { const v = [0, 0, 0]; v[a] = s; v[p] = sp; v[q] = sq; return I(a, v); };
        this.quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1), s < 0);
      }
      // Bevel strips between the faces p and q, running along a.
      for (const sp of [-1, 1]) for (const sq of [-1, 1]) {
        const c = (face: number, sa: number) => { const v = [0, 0, 0]; v[a] = sa; v[p] = sp; v[q] = sq; return I(face, v); };
        this.quad(c(p, -1), c(p, 1), c(q, 1), c(q, -1), sp * sq > 0);
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const s = [sx, sy, sz];
      if (sx * sy * sz > 0) this.idx.push(I(0, s), I(1, s), I(2, s)); else this.idx.push(I(0, s), I(2, s), I(1, s));
    }
  }

  private plainBox(H: V, P: V, mat: Mat): void {
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => this.vert(P[0] + (i & 1 ? H[0] : -H[0]), P[1] + (i & 2 ? H[1] : -H[1]), P[2] + (i & 4 ? H[2] : -H[2]), 0, 1, 0, 0, 0, mat, false, -1));
    for (const [i, j, k, l] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3]] as const) this.quad(c[i]!, c[j]!, c[k]!, c[l]!);
  }

  private quad(a: number, b: number, c: number, d: number, flip = false): void {
    if (flip) this.idx.push(a, c, b, a, d, c); else this.idx.push(a, b, c, a, c, d);
  }

  /** Surface of revolution from [radius, y] points, bottom to top. Sharp profile corners are split. */
  lathe(profile: readonly (readonly [number, number])[], x: number, y: number, z: number, mat: Mat, seg = 16, opts: { arc?: number; start?: number; sx?: number; sz?: number; soft?: boolean } = {}): void {
    seg = Mesher.seg(seg, 6);
    let rMax = 0, y0 = Infinity, y1 = -Infinity;
    for (const [r, py] of profile) { rMax = Math.max(rMax, r); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    const ex = opts.sx ?? 1, ez = opts.sz ?? 1;
    const own = this.occlude(1, x, y + (y0 + y1) / 2, z, rMax * ex, Math.max(0.002, (y1 - y0) / 2), rMax * ez);
    const arc = opts.arc ?? Math.PI * 2, start = opts.start ?? 0, ou = this.jitter();
    const dirs = profile.slice(1).map((q, i) => { const p = profile[i]!, dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l] as const; });
    let run = 0;
    for (let i = 0; i < dirs.length; i++) {
      const a = profile[i]!, b = profile[i + 1]!, n = dirs[i]!, prev = dirs[i - 1], next = dirs[i + 1];
      const blend = (o: readonly [number, number] | undefined): readonly [number, number] => {
        if (!o || (!opts.soft && o[0] * n[0] + o[1] * n[1] < 0.55)) return n;
        const s = [n[0] + o[0], n[1] + o[1]] as const, l = Math.hypot(s[0], s[1]) || 1;
        return [s[0] / l, s[1] / l];
      };
      const na = blend(prev), nb = blend(next), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const base = this.vertexCount;
      for (let s = 0; s <= seg; s++) {
        const t = start + (s / seg) * arc, sn = Math.sin(t), cs = Math.cos(t);
        const u = (s / seg) * arc * rMax * mat.d + ou;
        this.vert(x + a[0] * sn * ex, y + a[1], z + a[0] * cs * ez, na[0] * sn / ex, na[1], na[0] * cs / ez, u, run * mat.d, mat, false, own);
        this.vert(x + b[0] * sn * ex, y + b[1], z + b[0] * cs * ez, nb[0] * sn / ex, nb[1], nb[0] * cs / ez, u, (run + len) * mat.d, mat, false, own);
      }
      for (let s = 0; s < seg; s++) {
        const k = base + s * 2;
        if (a[0] > 1e-5) this.idx.push(k, k + 2, k + 1);
        if (b[0] > 1e-5) this.idx.push(k + 1, k + 2, k + 3);
      }
      run += len;
    }
  }

  /** Bevelled cylinder standing on y. */
  cyl(r: number, h: number, x: number, y: number, z: number, mat: Mat, seg = 16, rTop = r, bevel = 0.008): void {
    const b = Math.min(bevel, r * 0.5, rTop * 0.5, h * 0.4);
    this.lathe([[0, 0], [r - b, 0], [r, b], [rTop, h - b], [rTop - b, h], [0, h]], x, y, z, mat, seg);
  }

  /** Ellipsoid centred at (x, y, z). */
  ball(rx: number, ry: number, rz: number, x: number, y: number, z: number, mat: Mat, seg = 12, rings = 8): void {
    if (Mesher.proxy && Math.max(rx, ry, rz) < 0.025) return;
    seg = Mesher.seg(seg); rings = Mesher.seg(rings, 4);
    const own = this.occlude(2, x, y, z, rx, ry, rz), base = this.vertexCount;
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
      const t = (i / rings) * Math.PI, p = (j / seg) * Math.PI * 2, st = Math.sin(t);
      const nx = st * Math.sin(p), ny = Math.cos(t), nz = st * Math.cos(p);
      this.vert(x + nx * rx, y + ny * ry, z + nz * rz, nx / rx, ny / ry, nz / rz, p * rx * mat.d, t * ry * mat.d, mat, false, own);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      if (i > 0) this.idx.push(a, b, a + 1);
      if (i < rings - 1) this.idx.push(a + 1, b, b + 1);
    }
  }

  /** Soft cushion: a rounded box whose faces bulge. (x,y,z) is the centre. */
  pillow(w: number, h: number, d: number, x: number, y: number, z: number, mat: Mat, puff = 0.35, n = 5): void {
    n = Mesher.seg(n, 3);
    const own = this.occlude(0, x, y, z, w * 0.46, h * 0.42, d * 0.46), H = [w / 2, h / 2, d / 2] as const;
    const rad = Math.min(H[0], H[1], H[2]) * 0.72, ou = this.jitter();
    const point = (c: number[], out: Vector3, nrm: Vector3): void => {
      const q = [0, 0, 0], e = [0, 0, 0];
      for (let i = 0; i < 3; i++) { const lim = H[i as 0]! - rad, v = c[i]! * H[i as 0]!; q[i] = Math.max(-lim, Math.min(lim, v)); e[i] = v - q[i]!; }
      nrm.set(e[0]!, e[1]!, e[2]!).normalize();
      out.set(q[0]! + nrm.x * rad, q[1]! + nrm.y * rad, q[2]! + nrm.z * rad);
      const bulge = (1 - c[0]! ** 2 * (Math.abs(c[0]!) < 1 ? 1 : 0)) * (1 - c[1]! ** 2 * (Math.abs(c[1]!) < 1 ? 1 : 0)) * (1 - c[2]! ** 2 * (Math.abs(c[2]!) < 1 ? 1 : 0));
      out.addScaledVector(nrm, bulge * rad * puff);
    };
    const o = new Vector3(), nn = new Vector3(), o2 = new Vector3(), o3 = new Vector3(), n2 = new Vector3();
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const p = (a + 1) % 3, q = (a + 2) % 3, base = this.vertexCount;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
        // Samples cluster toward the edges, where the curvature is.
        const f = (k: number) => { const t = (k / n) * 2 - 1; return Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.5); };
        const c = [0, 0, 0]; c[a] = s; c[p] = f(i); c[q] = f(j);
        point(c, o, nn);
        // Bulged normal from finite differences, kept to the plain one at the rim.
        const e = 0.04, c2 = [...c], c3 = [...c];
        c2[p] = c[p]! + (c[p]! > 0 ? -e : e); c3[q] = c[q]! + (c[q]! > 0 ? -e : e);
        point(c2, o2, n2); point(c3, o3, n2);
        o2.sub(o).multiplyScalar(c[p]! > 0 ? -1 : 1); o3.sub(o).multiplyScalar(c[q]! > 0 ? -1 : 1);
        const g = o2.cross(o3).multiplyScalar(s).normalize();
        if (Math.abs(c[p]!) < 0.999 && Math.abs(c[q]!) < 0.999 && g.dot(nn) > 0.3) nn.lerp(g, 0.8).normalize();
        this.vert(x + o.x, y + o.y, z + o.z, nn.x, nn.y, nn.z, (p === 1 ? o.getComponent(q) : o.getComponent(p)) * mat.d + ou, (p === 1 ? o.y : o.getComponent(q)) * mat.d + ou, mat, false, own);
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = base + i * (n + 1) + j; this.quad(k, k + n + 1, k + n + 2, k + 1, s < 0); }
    }
  }

  torus(R: number, r: number, x: number, y: number, z: number, mat: Mat, seg = 18, sides = 6, arc = Math.PI * 2, rx = 0, ry = 0, rz = 0): void {
    if (Mesher.proxy && r < 0.012) return;
    seg = Mesher.seg(seg, 7); sides = Mesher.seg(sides, 4);
    this.at(x, y, z, () => {
      const base = this.vertexCount;
      for (let i = 0; i <= seg; i++) for (let j = 0; j <= sides; j++) {
        const t = (i / seg) * arc, p = (j / sides) * Math.PI * 2, c = R + r * Math.cos(p);
        this.vert(c * Math.sin(t), r * Math.sin(p), c * Math.cos(t), Math.cos(p) * Math.sin(t), Math.sin(p), Math.cos(p) * Math.cos(t), t * R * mat.d, p * r * mat.d, mat, false, -1);
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const k = base + i * (sides + 1) + j; this.quad(k, k + sides + 1, k + sides + 2, k + 1); }
    }, rx, ry, rz);
  }

  /** Round tube along points, tapering from r0 to r1. */
  tube(pts: readonly (readonly [number, number, number])[], r0: number, mat: Mat, r1 = r0, sides = 6): void {
    if (Mesher.proxy && r0 < 0.008) return;
    sides = Mesher.seg(sides, 4);
    const base = this.vertexCount, dir = new Vector3(), up = new Vector3(), side = new Vector3();
    let run = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, r = r0 + ((r1 - r0) * i) / (pts.length - 1);
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      up.set(0, 1, 0); if (Math.abs(dir.y) > 0.95) up.set(1, 0, 0);
      side.crossVectors(dir, up).normalize(); up.crossVectors(side, dir);
      if (i) { const q = pts[i - 1]!; run += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
      for (let s = 0; s <= sides; s++) {
        const t = (s / sides) * Math.PI * 2, c = Math.cos(t), n = Math.sin(t);
        const nx = side.x * c + up.x * n, ny = side.y * c + up.y * n, nz = side.z * c + up.z * n;
        this.vert(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny, nz, (s / sides) * 6.28 * r0 * mat.d, run * mat.d, mat, false, -1);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sides; s++) { const k = base + i * (sides + 1) + s; this.quad(k, k + 1, k + sides + 2, k + sides + 1); }
  }

  /** Flat rectangle in the XY plane facing +Z, optionally textured from the atlas. */
  label(w: number, h: number, x: number, y: number, z: number, mat: Mat, region?: Region, rx = 0, ry = 0, rz = 0): void {
    if (Mesher.proxy) return;
    this.at(x, y, z, () => {
      const g = region ?? { u0: 0, v0: 0, u1: w * mat.d, v1: h * mat.d }, at = region !== undefined;
      const a = this.vert(-w / 2, -h / 2, 0, 0, 0, 1, g.u0, g.v0, mat, at, -1), b = this.vert(w / 2, -h / 2, 0, 0, 0, 1, g.u1, g.v0, mat, at, -1);
      const c = this.vert(w / 2, h / 2, 0, 0, 0, 1, g.u1, g.v1, mat, at, -1), d = this.vert(-w / 2, h / 2, 0, 0, 0, 1, g.u0, g.v1, mat, at, -1);
      this.quad(a, b, c, d);
    }, rx, ry, rz);
  }

  /** Wall rectangle with explicit pattern coordinates, so neighbouring pieces line up. */
  panel(x0: number, x1: number, y0: number, y1: number, z: number, mat: Mat, uv: Region): void {
    const a = this.vert(x0, y0, z, 0, 0, 1, uv.u0, uv.v0, mat, false, -1), b = this.vert(x1, y0, z, 0, 0, 1, uv.u1, uv.v0, mat, false, -1);
    const c = this.vert(x1, y1, z, 0, 0, 1, uv.u1, uv.v1, mat, false, -1), d = this.vert(x0, y1, z, 0, 0, 1, uv.u0, uv.v1, mat, false, -1);
    this.quad(a, b, c, d);
  }

  /** Atlas image wrapped around a vertical cylinder section. */
  wrap(r: number, h: number, x: number, y: number, z: number, mat: Mat, region: Region, arc = Math.PI * 2, start = -Math.PI, seg = 14, rTop = r): void {
    if (Mesher.proxy) return;
    const base = this.vertexCount;
    for (let s = 0; s <= seg; s++) {
      const k = s / seg, t = start + k * arc, sn = Math.sin(t), cs = Math.cos(t), u = region.u0 + (region.u1 - region.u0) * k;
      this.vert(x + r * sn, y, z + r * cs, sn, 0, cs, u, region.v0, mat, true, -1);
      this.vert(x + rTop * sn, y + h, z + rTop * cs, sn, 0, cs, u, region.v1, mat, true, -1);
    }
    for (let s = 0; s < seg; s++) { const k = base + s * 2; this.quad(k, k + 2, k + 3, k + 1); }
  }

  /** Flat disc facing up. */
  disc(r: number, x: number, y: number, z: number, mat: Mat, region?: Region, seg = 24, sz = 1, wobble = 0): void {
    if (Mesher.proxy) return;
    const uvAt = (dx: number, dz: number): [number, number] => region
      ? [region.u0 + (region.u1 - region.u0) * (0.5 + dx * 0.5), region.v0 + (region.v1 - region.v0) * (0.5 - dz * 0.5)]
      : [dx * r * mat.d, dz * r * mat.d];
    const c = this.vert(x, y, z, 0, 1, 0, ...uvAt(0, 0), mat, region !== undefined, -1);
    for (let s = 0; s <= seg; s++) {
      const t = (s / seg) * Math.PI * 2, k = 1 + wobble * (Math.sin(t * 3 + 1) * 0.6 + Math.sin(t * 5 + 2) * 0.4), dx = Math.sin(t) * k, dz = Math.cos(t) * k;
      this.vert(x + dx * r, y, z + dz * r * sz, 0, 1, 0, ...uvAt(dx, dz), mat, region !== undefined, -1);
    }
    for (let s = 0; s < seg; s++) this.idx.push(c, c + 1 + s, c + 2 + s);
  }

  /** Extrudes a 2D outline (counter-clockwise, XY) by depth along Z, centred on z. */
  prism(pts: readonly (readonly [number, number])[], depth: number, x: number, y: number, z: number, mat: Mat): void {
    const v2 = pts.map(([a, b]) => new Vector2(a, b)), tris = ShapeUtils.triangulateShape(v2, []);
    for (const s of [1, -1]) {
      const base = this.vertexCount;
      for (const [a, b] of pts) this.vert(x + a, y + b, z + (s * depth) / 2, 0, 0, s, a * mat.d, b * mat.d, mat, false, -1);
      for (const t of tris) { const [i, j, k] = t as [number, number, number]; if (s > 0) this.idx.push(base + i, base + j, base + k); else this.idx.push(base + i, base + k, base + j); }
    }
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l;
      const f = (a: readonly [number, number], dz: number) => this.vert(x + a[0], y + a[1], z + dz, nx, ny, 0, dz * mat.d, a[1] * mat.d, mat, false, -1);
      this.quad(f(p, depth / 2), f(p, -depth / 2), f(q, -depth / 2), f(q, depth / 2));
    });
  }

  /** Double-sided curved leaf growing from the origin of the current frame along +Z, bending down. */
  leaf(len: number, width: number, bend: number, mat: Mat, fold = 0.25, n = 5): void {
    n = Mesher.seg(n, 2);
    for (const side of [1, -1]) {
      const base = this.vertexCount;
      for (let i = 0; i <= n; i++) {
        const t = i / n, w = width * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) ** 0.8 * 0.5, a = t * bend;
        const z = (len * Math.sin(a)) / Math.max(0.01, bend), y = -(len * (1 - Math.cos(a))) / Math.max(0.01, bend);
        for (const s of [-1, 0, 1]) this.vert(s * w, y + Math.abs(s) * w * fold, z, -s * fold * side * 0.7, side * Math.cos(a), side * Math.sin(a), s * w * mat.d, t * len * mat.d, mat, false, -1);
      }
      for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const k = base + i * 3 + s; this.quad(k, k + 3, k + 4, k + 1, side < 0); }
    }
  }

  /** Double-sided quad from four corners. */
  sheet(p: readonly [V, V, V, V], mat: Mat): void {
    const a = new Vector3(...p[0]), n = new Vector3(...p[1]).sub(a).cross(new Vector3(...p[3]).sub(a)).normalize(), w = Math.hypot(p[1][0] - p[0][0], p[1][2] - p[0][2]);
    for (const s of [1, -1]) {
      const [i, j, k, l] = p.map((q, c) => this.vert(q[0], q[1], q[2], n.x * s, n.y * s, n.z * s, (c === 1 || c === 2 ? w : 0) * mat.d, q[1] * mat.d, mat, false, -1)) as [number, number, number, number];
      this.quad(i, j, k, l, s < 0);
    }
  }

  /** Double-sided vertical sheet following an XZ polyline, e.g. a pleated curtain. */
  ribbon(pts: readonly (readonly [number, number])[], y0: number, y1: number, mat: Mat): void {
    for (const side of [1, -1]) {
      const base = this.vertexCount;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = (-(b[1] - a[1]) / l) * side, nz = ((b[0] - a[0]) / l) * side;
        for (const y of [y0, y1]) this.vert(p[0], y, p[1], nx, 0, nz, i * 0.03 * mat.d, y * mat.d, mat, false, -1);
      });
      for (let i = 0; i < pts.length - 1; i++) { const k = base + i * 2; this.quad(k, k + 2, k + 3, k + 1, side < 0); }
    }
  }

  /** Multiplies colours by occlusion from nearby parts and from the surface at y = 0. `extra` adds parts of the same prop held elsewhere. */
  bakeAO(extra: readonly Mesher[] = [], floor = true): void {
    const p = new Vector3(), q = new Vector3();
    const steps = [[0.03, 0.4], [0.1, 0.42], [0.26, 0.34]] as const;
    const sets: [readonly Occluder[], boolean][] = [[this.occ, true], ...extra.map((e) => [e.occ, false] as [readonly Occluder[], boolean])];
    for (let i = 0; i < this.vertexCount; i++) {
      if (this.surf[i * 4 + 3]! > 40) continue;
      const px = this.pos[i * 3]!, py = this.pos[i * 3 + 1]!, pz = this.pos[i * 3 + 2]!;
      const nx = this.nor[i * 3]!, ny = this.nor[i * 3 + 1]!, nz = this.nor[i * 3 + 2]!;
      const near: Occluder[] = [];
      for (const [list, mine] of sets) for (let k = 0; k < list.length; k++) {
        const o = list[k]!;
        if (mine && k === this.own[i]) continue;
        const r = o.reach + 0.5;
        if ((o.c.x - px) ** 2 + (o.c.y - py) ** 2 + (o.c.z - pz) ** 2 < r * r) near.push(o);
      }
      let occ = 0;
      for (const [d, w] of steps) {
        p.set(px + nx * d, py + ny * d, pz + nz * d);
        let s = floor ? p.y + 0.004 : 1;
        for (const o of near) {
          q.copy(p).applyMatrix4(o.inv);
          const ax = Math.abs(q.x), ay = Math.abs(q.y), az = Math.abs(q.z);
          let e: number;
          if (o.shape === 0) {
            const x = ax - o.h.x, y = ay - o.h.y, z = az - o.h.z;
            e = Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z));
          } else if (o.shape === 1) {
            const x = Math.hypot(q.x, q.z) - Math.max(o.h.x, o.h.z), y = ay - o.h.y;
            e = Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(0, Math.max(x, y));
          } else e = (Math.hypot(q.x / o.h.x, q.y / o.h.y, q.z / o.h.z) - 1) * Math.min(o.h.x, o.h.y, o.h.z);
          s = Math.min(s, e * o.scale);
        }
        occ += w * Math.max(0, Math.min(1, (d - s) / d));
      }
      const a = 1 - 0.62 * Math.min(1, occ);
      // Occluded creases go warm rather than grey.
      this.col[i * 3]! *= a ** 0.8; this.col[i * 3 + 1]! *= a; this.col[i * 3 + 2]! *= a ** 1.06;
    }
  }

  /** Appends another mesher's result, transformed. Occluders are not copied. */
  append(o: Mesher, mat: Matrix4): void {
    const base = this.vertexCount;
    for (let i = 0; i < o.vertexCount; i++) {
      tmpV.fromArray(o.pos, i * 3).applyMatrix4(mat); tmpN.fromArray(o.nor, i * 3).transformDirection(mat);
      this.pos.push(tmpV.x, tmpV.y, tmpV.z); this.nor.push(tmpN.x, tmpN.y, tmpN.z); this.own.push(-1);
    }
    for (const v of o.col) this.col.push(v);
    for (const v of o.uv) this.uv.push(v);
    for (const v of o.surf) this.surf.push(v);
    for (const v of o.idx) this.idx.push(v + base);
  }

  translate(x: number, y: number, z: number): void {
    for (let i = 0; i < this.pos.length; i += 3) { this.pos[i]! += x; this.pos[i + 1]! += y; this.pos[i + 2]! += z; }
  }

  /** Geometry whose shadow is cast by `shadow` instead. Both share the buffers; see `castWith`. */
  geometryWithProxy(shadow: Mesher): BufferGeometry {
    const start = this.idx.length;
    this.append(shadow, new Matrix4());
    const g = this.geometry();
    g.setDrawRange(0, start); g.userData.main = start;
    return g;
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry(), n = this.vertexCount;
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(Uint16Array.from(this.col, (v) => Math.min(65535, Math.round(v * 65535))), 3, true));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('surf', new BufferAttribute(Uint8Array.from(this.surf, (v) => Math.min(255, Math.round(v))), 4, true));
    g.setIndex(new BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

export function poseMatrix(p: readonly [number, number, number], r: readonly [number, number, number], s: number, out = new Matrix4()): Matrix4 {
  tmpQ.setFromEuler(tmpE.set(r[0], r[1], r[2], 'YXZ'));
  return out.compose(tmpV.set(p[0], p[1], p[2]), tmpQ, ONE.clone().multiplyScalar(s));
}

/** Switches the draw range so the shadow pass renders the proxy and every other pass the real mesh. */
export function castWithProxy(o: Mesh): void {
  const g = o.geometry, main = g.userData.main as number, total = g.getIndex()!.count;
  o.onBeforeShadow = () => g.setDrawRange(main, total - main);
  o.onAfterShadow = () => g.setDrawRange(0, main);
}
