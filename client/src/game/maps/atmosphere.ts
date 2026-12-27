import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, Group,
  HalfFloatType, HemisphereLight, LinearFilter, LinearSRGBColorSpace, Mesh, Points, RGBAFormat, ShaderMaterial, Vector3,
} from 'three';
import type { MapDef } from '@shared/types/index.ts';
import type { Quality } from '../contracts.ts';
import type { MapUniforms } from './kit/material.ts';
import { makeRng } from './kit/rng.ts';
import type { MapTheme, Opening } from './themes.ts';

/** Wall plane of an opening: axis 0 = constant x, 1 = constant z. */
function wallOf(def: MapDef, side: Opening['side']): { axis: 0 | 1; at: number; out: number } {
  const b = def.bounds;
  return side === 'E' ? { axis: 0, at: b.maxX, out: 1 } : side === 'W' ? { axis: 0, at: b.minX, out: -1 } : side === 'S' ? { axis: 1, at: b.maxZ, out: 1 } : { axis: 1, at: b.minZ, out: -1 };
}

/** Sun, sky fill, reflections, light shafts and dust of one map. */
export class Atmosphere {
  readonly root = new Group();
  readonly environment: DataTexture;
  readonly sky: Color;
  private readonly sun: DirectionalLight;
  private readonly shafts: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly dust: Points<BufferGeometry, ShaderMaterial>;
  private readonly time = { value: 0 };

  constructor(def: MapDef, theme: MapTheme, u: MapUniforms) {
    const l = theme.light, dir = new Vector3(...l.sun).normalize(), b = def.bounds, w = b.maxX - b.minX, d = b.maxZ - b.minZ;
    this.sky = new Color(0xcdeaf7);
    u.uSun.value.copy(dir); u.uCeil.value = b.height - 0.05;

    this.sun = new DirectionalLight(l.sunColor, l.sunPower);
    // The light covers the whole room: the ceiling and walls do not cast, the material darkens what the windows would not light.
    const r = Math.hypot(w, d) / 2 + 0.5, cam = this.sun.shadow.camera;
    this.sun.position.set((b.minX + b.maxX) / 2, 0.8, (b.minZ + b.maxZ) / 2).addScaledVector(dir, r + 4);
    this.sun.target.position.set((b.minX + b.maxX) / 2, 0.8, (b.minZ + b.maxZ) / 2);
    cam.left = -r; cam.right = r; cam.top = r * 0.86; cam.bottom = -r * 0.86; cam.near = 1; cam.far = r * 2 + 8;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.022; this.sun.shadow.radius = 3.2;
    this.root.add(this.sun, this.sun.target, new HemisphereLight(l.sky, l.ground, l.fill));

    const lit = theme.openings.filter((o) => { const q = wallOf(def, o.side); return (q.axis === 0 ? dir.x : dir.z) * q.out > 0.05; });
    lit.slice(0, u.uWinRect.value.length).forEach((o, i) => {
      const q = wallOf(def, o.side), y0 = Math.max(0.3, o.y0);
      u.uWinRect.value[i]!.set(o.c, (y0 + o.y1) / 2, o.w / 2 - 0.03, (o.y1 - y0) / 2 - 0.03); u.uWinWall.value[i]!.set(q.axis, q.at, o.panes ?? 2, 1);
    });
    this.environment = makeEnvironment(theme, dir);
    this.shafts = makeShafts(def, lit, dir, l.sunColor, this.time);
    this.dust = makeDust(def, this.time);
    this.root.add(this.shafts, this.dust);
  }

  setQuality(q: Quality): void {
    const size = q === 'high' ? 2048 : 1024, s = this.sun.shadow;
    this.sun.castShadow = q !== 'low';
    if (s.mapSize.x !== size) { s.mapSize.set(size, size); s.map?.dispose(); s.map = null; }
    this.shafts.visible = q !== 'low'; this.dust.visible = q === 'high';
  }
  update(dt: number): void { this.time.value += dt; }
  dispose(): void {
    this.sun.shadow.map?.dispose(); this.sun.dispose(); this.environment.dispose();
    for (const o of [this.shafts, this.dust]) { o.geometry.dispose(); o.material.dispose(); }
    this.root.removeFromParent();
  }
}

/** Small painted panorama: warm walls, bright window band toward the sun, floor bounce. */
function makeEnvironment(t: MapTheme, sun: Vector3): DataTexture {
  const W = 64, H = 32, data = new Uint16Array(W * H * 4), wall = new Color(t.wall.upper), low = new Color(t.wall.lower), ceil = new Color(t.ceiling), floor = new Color(t.light.ground), c = new Color(), win = new Color(0xfff3da);
  const sunU = Math.atan2(sun.z, sun.x) / (Math.PI * 2) + 0.5;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // Row 0 is the bottom of the image, i.e. straight down.
    const e = (y + 0.5) / H - 0.5, u = (x + 0.5) / W;
    if (e < -0.12) c.copy(floor).multiplyScalar(0.55); else if (e < 0) c.copy(low).multiplyScalar(0.6); else if (e < 0.2) c.copy(wall).multiplyScalar(0.8); else c.copy(ceil).multiplyScalar(0.85);
    for (const [off, power] of [[0, 7], [0.27, 3], [0.52, 2]] as const) { const du = Math.abs(((u - sunU - off + 1.5) % 1) - 0.5); if (du < 0.055 && e > 0 && e < 0.17 && du % 0.028 > 0.003) c.copy(win).multiplyScalar(power); }
    const k = (y * W + x) * 4; data[k] = DataUtils.toHalfFloat(c.r); data[k + 1] = DataUtils.toHalfFloat(c.g); data[k + 2] = DataUtils.toHalfFloat(c.b); data[k + 3] = DataUtils.toHalfFloat(1);
  }
  const tex = new DataTexture(data, W, H, RGBAFormat, HalfFloatType);
  tex.mapping = EquirectangularReflectionMapping; tex.colorSpace = LinearSRGBColorSpace; tex.magFilter = tex.minFilter = LinearFilter; tex.needsUpdate = true;
  return tex;
}

/** A few translucent sheets per window along the sun direction. */
function makeShafts(def: MapDef, wins: readonly Opening[], sun: Vector3, color: number, time: { value: number }): Mesh<BufferGeometry, ShaderMaterial> {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const o of wins) {
    const q = wallOf(def, o.side), y0 = Math.max(0.3, o.y0), n = Math.max(5, Math.round(o.w * 3.2));
    for (let i = 0; i < n; i++) {
      const c = o.c + ((i + 0.5) / n - 0.5) * o.w * 0.94, k = pos.length / 3;
      for (const [y, v] of [[y0, 0], [o.y1, 1]] as const) for (const end of [0, 1]) {
        // Walk away from the sun until the floor.
        const t = end ? y / sun.y : 0;
        pos.push((q.axis === 0 ? q.at : c) - sun.x * t, y - sun.y * t + 0.01, (q.axis === 0 ? c : q.at) - sun.z * t); uv.push(end, v, i * 7.3 + c);
      }
      idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('shaft', new BufferAttribute(new Float32Array(uv), 3)); g.setIndex(idx);
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uTime: time, uColor: { value: new Color(color) } },
    vertexShader: 'attribute vec3 shaft; varying vec3 vS; varying vec3 vP; void main() { vS = shaft; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vS; varying vec3 vP;
      void main() {
        vec3 n = normalize( cross( dFdx( vP ), dFdy( vP ) ) );
        float facing = abs( dot( n, normalize( vP ) ) );
        float edge = smoothstep( 0.0, 0.35, vS.y ) * smoothstep( 1.0, 0.6, vS.y ) * smoothstep( 0.0, 0.12, vS.x );
        float a = ( 1.0 - vS.x ) * ( 1.0 - vS.x * 0.4 ) * edge * smoothstep( 0.03, 0.5, facing ) * smoothstep( 0.4, 2.2, -vP.z );
        a *= 0.8 + 0.2 * sin( uTime * 0.35 + vS.z );
        gl_FragColor = vec4( uColor * a * 0.03, 1.0 );
      }`,
  });
  const mesh = new Mesh(g, m); mesh.name = 'shafts'; mesh.renderOrder = 5; mesh.frustumCulled = false;
  return mesh;
}

function makeDust(def: MapDef, time: { value: number }): Points<BufferGeometry, ShaderMaterial> {
  const n = 160, b = def.bounds, rng = makeRng(`${def.id}/dust`), p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p[i * 3] = b.minX + rng() * (b.maxX - b.minX); p[i * 3 + 1] = 0.3 + rng() * 2.4; p[i * 3 + 2] = b.minZ + rng() * (b.maxZ - b.minZ); s[i] = rng() * 100; }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('seed', new BufferAttribute(s, 1));
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: time },
    vertexShader: 'attribute float seed; uniform float uTime; varying float vA; void main() { vec3 q = position + vec3( sin( uTime * 0.11 + seed ), sin( uTime * 0.17 + seed * 2.0 ) * 0.5, cos( uTime * 0.13 + seed * 3.0 ) ) * 0.45; vec4 p = modelViewMatrix * vec4( q, 1.0 ); vA = ( 0.5 + 0.5 * sin( uTime * 0.6 + seed * 5.0 ) ) * smoothstep( 0.5, 1.5, -p.z ) * smoothstep( 11.0, 5.0, -p.z ); gl_PointSize = clamp( 16.0 / -p.z, 1.5, 7.0 ); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float vA; void main() { float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vec3( 1.0, 0.9, 0.7 ) * smoothstep( 0.5, 0.0, d ) * vA * 0.3, 1.0 ); }',
  });
  const pts = new Points(g, m); pts.name = 'dust'; pts.frustumCulled = false; pts.renderOrder = 6;
  return pts;
}
