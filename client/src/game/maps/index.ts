import { Color, Group, Matrix4, Mesh, MeshStandardMaterial, Scene, type BufferGeometry, type Object3D, type Texture, type Vector3 } from 'three';
import { MAPS } from '@shared/maps/index.ts';
import { groundHeight, isFree } from '@shared/sim/movement.ts';
import type { MapDef, MapId, ObjectState, PropPlacement } from '@shared/types/index.ts';
import type { CreateMapView, MapView, Quality } from '../contracts.ts';
import { Atmosphere } from './atmosphere.ts';
import { Atlas } from './kit/atlas.ts';
import { createMapMaterial, makeUniforms, setMaterialQuality, type MapUniforms } from './kit/material.ts';
import { ContactMap } from './kit/contact.ts';
import { castWithProxy, Mesher, poseMatrix } from './kit/mesher.ts';
import { acquirePatterns, releasePatterns } from './kit/patterns.ts';
import { PropBuild, type V3 } from './kit/propBuild.ts';
import { ObjectStates } from './objects.ts';
import { PROP_BUILDERS } from './props/index.ts';
import { buildShell, buildZones, paintFloor } from './shell.ts';
import { THEMES, type MapTheme } from './themes.ts';

const DECK_Y = 0.28;
const GROUND = new Set(['platform', 'step', 'ramp']);

/** Where something knocked off or over this prop comes to rest, in the prop's local space. */
function dropSpot(map: MapDef, p: PropPlacement): V3 {
  const onFloor = p.pos.y < 0.05 || Math.abs(p.pos.y - DECK_Y) < 0.02;
  let best: { d: number; x: number; y: number; z: number } | null = null;
  for (let i = 0; i < 24; i++) {
    const a = p.rotY + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12), sx = Math.sin(a), sz = Math.cos(a);
    if (onFloor) {
      // Falls over sideways: prefer the direction with the longest clear run.
      let d = 0.3; while (d < 1 && isFree({ ...map, colliders: map.colliders.filter((c) => c.propId !== p.id) }, p.pos.x + sx * d, p.pos.y + 0.01, p.pos.z + sz * d, 0.2, 0.3)) d += 0.1;
      if (!best || d > -best.d + 0.05) best = { d: -d, x: sx * 0.45, y: 0, z: sz * 0.45 };
    } else for (let d = 0.35; d < 1.5; d += 0.08) {
      const x = p.pos.x + sx * d, z = p.pos.z + sz * d, g = groundHeight(map, x, z, 0.2, p.pos.y);
      if (g > DECK_Y + 0.01 || !isFree(map, x, g + 0.01, z, 0.2, 0.2)) continue;
      if (!best || d < best.d) best = { d, x: sx * d, y: g - p.pos.y, z: sz * d };
      break;
    }
  }
  if (!best) return [0, 0, 0.12];
  const s = Math.sin(p.rotY), k = Math.cos(p.rotY);
  return [best.x * k - best.z * s, best.y, best.x * s + best.z * k];
}

const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** Tessellation of the shapes that only cast shadows. */
const PROXY_DETAIL = 0.42;
class Cancelled extends Error {}

/** Geometry of one map at one tessellation level. */
class Content {
  readonly root = new Group();
  readonly objects = new ObjectStates(DECK_Y);
  private readonly geometries: BufferGeometry[] = [];

  private constructor(private readonly mats: Materials) {}

  static async build(def: MapDef, theme: MapTheme, atlas: Atlas, mats: Materials, contact: ContactMap, quality: Quality, stale: () => boolean): Promise<Content> {
    const detail = detailFor(quality), shadows = quality !== 'low';
    const out = new Content(mats);
    const usable = new Set(def.interactables.map((i) => i.propId));
    const cx = (def.bounds.minX + def.bounds.maxX) / 2, cz = (def.bounds.minZ + def.bounds.maxZ) / 2;
    const quarters = () => [new Mesher(), new Mesher(), new Mesher(), new Mesher()], chunks = quarters(), casters = quarters(), glass = new Mesher(), goods = [new Mesher(), new Mesher()];
    let slice = performance.now();
    for (const p of def.props) {
      const build = PROP_BUILDERS[p.kind];
      if (!build) throw new Error(`No visual for prop kind ${p.kind}`);
      Mesher.detail = detail;
      const interactive = usable.has(p.id), b = new PropBuild(p, theme, atlas, interactive, interactive ? dropSpot(def, p) : undefined);
      build(b);
      const at = poseMatrix([p.pos.x, p.pos.y, p.pos.z], [0, p.rotY, 0], p.scale ?? 1, new Matrix4());
      const movers = b.parts.map((q) => q.mesh), fixed = b.parts.filter((q) => q.role === 'part').map((q) => q.mesh);
      b.body.bakeAO(fixed);
      if (b.detail.vertexCount) { b.detail.bakeAO([b.body]); goods[p.pos.x > cx ? 1 : 0]!.append(b.detail, at); }
      for (const q of b.parts) { q.mesh.bakeAO(q.role === 'part' ? [b.body] : []); q.mesh.translate(-q.pivot[0], -q.pivot[1], -q.pivot[2]); }
      const quarter = (p.pos.x > cx ? 1 : 0) + (p.pos.z > cz ? 2 : 0);
      // Walkable surfaces are ground themselves.
      if (!GROUND.has(p.kind)) contact.stamp(b.body, at);
      chunks[quarter]!.append(b.body, at);
      if (shadows && b.body.vertexCount) {
        const cheap = new PropBuild(p, theme, atlas, interactive);
        Mesher.detail = PROXY_DETAIL; Mesher.proxy = true;
        try { build(cheap); } finally { Mesher.proxy = false; Mesher.detail = detail; }
        casters[quarter]!.append(cheap.body, at);
      }
      glass.append(b.glass, at);
      if (movers.length) this.register(out, p.id, at, b);
      // Keep the page responsive while loading.
      if (performance.now() - slice > 24) {
        await pause(); slice = performance.now();
        // The atlas and materials may be gone by now.
        if (stale()) { out.objects.dispose(); throw new Cancelled(); }
      }
    }
    Mesher.detail = detail;
    const shell = new Mesher(), floor = new Mesher(), b = def.bounds;
    buildShell(def, theme, atlas, shell, glass); shell.bakeAO(); buildZones(theme, shell);
    floor.at(cx, 0, cz, () => floor.label(b.maxX - b.minX, b.maxZ - b.minZ, 0, 0, 0, { c: 0xffffff, r: theme.floor === 'oak' ? 0.42 : 0.24, me: 0, e: 0, d: 1 }, undefined, -Math.PI / 2));
    contact.finish();
    chunks.forEach((c, i) => out.mesh(`props-${i}`, c, mats.main, true, casters[i]));
    goods.forEach((c, i) => out.mesh(`goods-${i}`, c, mats.main, false));
    out.mesh('shell', shell, mats.main, false); out.mesh('floor', floor, mats.floor, false);
    const g = out.mesh('glass', glass, mats.glass, false); if (g) g.renderOrder = 4;
    out.objects.finish(mats.main, true); out.root.add(out.objects.root);
    return out;
  }

  private static register(out: Content, id: string, at: Matrix4, b: PropBuild): void {
    let body: BufferGeometry | null = null;
    if (b.body.vertexCount) { b.body.append(b.detail, new Matrix4()); body = b.body.geometry(); for (const a of ['color', 'uv', 'surf']) body.deleteAttribute(a); }
    out.objects.add(id, at, body, b.parts);
  }

  private mesh(name: string, m: Mesher, mat: MeshStandardMaterial, cast: boolean, proxy?: Mesher): Mesh | null {
    if (!m.vertexCount) return null;
    const g = proxy?.vertexCount ? m.geometryWithProxy(proxy) : m.geometry(), o = new Mesh(g, mat);
    if (proxy?.vertexCount) castWithProxy(o);
    this.geometries.push(g); o.name = name; o.castShadow = cast; o.receiveShadow = mat !== this.mats.glass; o.matrixAutoUpdate = false;
    this.root.add(o);
    return o;
  }
  dispose(): void { this.objects.dispose(); for (const g of this.geometries) g.dispose(); this.root.removeFromParent(); }
}

interface Materials { main: MeshStandardMaterial; floor: MeshStandardMaterial; glass: MeshStandardMaterial }

const detailFor = (q: Quality): number => (q === 'low' ? 0.55 : q === 'medium' ? 0.8 : 1);

class MapViewImpl implements MapView {
  readonly root = new Group();
  private content: Content | null = null;
  private job = 0;
  private disposed = false;
  private highlighted: string | null = null;
  private scene: Scene | null = null;
  private before: { environment: Texture | null; background: Scene['background']; envIntensity: number } | null = null;

  constructor(
    private readonly def: MapDef, private readonly theme: MapTheme, private quality: Quality,
    private readonly atlas: Atlas, private readonly uniforms: MapUniforms, private readonly mats: Materials,
    private readonly air: Atmosphere, private readonly contact: ContactMap, private readonly textures: readonly Texture[],
  ) {
    this.root.name = `map:${def.id}`;
    this.root.add(air.root);
    this.root.addEventListener('added', () => this.attach());
    this.root.addEventListener('removed', () => this.detach());
  }

  async load(): Promise<void> { await this.build(); this.applyQuality(); }

  private async build(): Promise<void> {
    const job = ++this.job;
    let next: Content;
    try { next = await Content.build(this.def, this.theme, this.atlas, this.mats, this.contact, this.quality, () => this.disposed || job !== this.job); }
    catch (e) { if (e instanceof Cancelled) return; throw e; }
    this.atlas.upload();
    const old = this.content;
    if (old) { for (const [id, s] of old.objects.states()) next.objects.setState(id, s, false); old.dispose(); }
    this.content = next; this.root.add(next.root);
    next.objects.highlight(this.highlighted);
    next.objects.setShadows(this.quality !== 'low');
  }

  /** Reflections and sky belong to the scene, not to an Object3D, so borrow them while attached. */
  private attach(): void {
    let o: Object3D | null = this.root;
    while (o && !(o instanceof Scene)) o = o.parent;
    if (!(o instanceof Scene) || o === this.scene) return;
    this.scene = o; this.before = { environment: o.environment, background: o.background, envIntensity: o.environmentIntensity };
    o.environment = this.air.environment; o.environmentIntensity = this.theme.light.env; o.background = this.air.sky;
  }
  private detach(): void {
    if (this.scene && this.before) {
      if (this.scene.environment === this.air.environment) { this.scene.environment = this.before.environment; this.scene.environmentIntensity = this.before.envIntensity; }
      if (this.scene.background === this.air.sky) this.scene.background = this.before.background;
    }
    this.scene = null; this.before = null;
  }

  setObjectState(id: string, state: ObjectState, animate: boolean): void { this.content?.objects.setState(id, state, animate); }
  highlight(id: string | null): void { this.highlighted = id; this.content?.objects.highlight(id); }

  update(dt: number, _focus: Vector3): void {
    if (!this.scene) this.attach();
    this.uniforms.uTime.value += dt;
    this.air.update(dt); this.content?.objects.update(dt);
  }

  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q; this.applyQuality();
    void this.build();
  }
  private applyQuality(): void {
    const q = this.quality;
    this.air.setQuality(q); setMaterialQuality(this.mats.main, q); setMaterialQuality(this.mats.floor, q);
    this.atlas.texture.anisotropy = q === 'high' ? 8 : q === 'medium' ? 4 : 1;
    this.content?.objects.setShadows(q !== 'low');
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.detach();
    this.content?.dispose(); this.air.dispose(); this.contact.dispose(); this.atlas.dispose(); releasePatterns();
    for (const m of Object.values(this.mats) as MeshStandardMaterial[]) m.dispose();
    for (const t of this.textures) t.dispose();
    this.root.removeFromParent(); this.root.clear();
  }
}

export const createMapView: CreateMapView = async (id: MapId, quality: Quality): Promise<MapView> => {
  const def = MAPS[id], theme = THEMES[id], atlas = new Atlas(), u = makeUniforms(acquirePatterns(), atlas.texture), b = def.bounds;
  const white = u.uGroundAO.value, contact = new ContactMap(def, DECK_Y), floor = paintFloor(theme.floor);
  white.dispose();
  u.uGroundAO.value = contact.texture; u.uRoom.value.set(b.minX, b.minZ, 1 / (b.maxX - b.minX), 1 / (b.maxZ - b.minZ)); u.uDeckY.value = DECK_Y;
  theme.pendants.filter((p) => p.glow).slice(0, 6).forEach((p, i) => { u.uGlow.value[i]!.set(p.x, p.y - 0.15, p.z, p.kind === 'panel' ? 5 : 3.6); u.uGlowColor.value[i]!.set(p.kind === 'panel' ? 0xfff6e0 : 0xffc070).multiplyScalar(p.kind === 'panel' ? 0.55 : 1.5); });
  let slot = 6;
  for (const p of def.props) if (slot < 8 && (p.kind === 'fireplace' || p.kind === 'floor_lamp')) {
    const fire = p.kind === 'fireplace', f = fire ? 0.7 : 0;
    u.uGlow.value[slot]!.set(p.pos.x + Math.sin(p.rotY) * f, p.pos.y + (fire ? 0.35 : 1.4), p.pos.z + Math.cos(p.rotY) * f, fire ? 3 : 2.8); u.uGlowColor.value[slot]!.set(fire ? 0xff8a3a : 0xffbe70).multiplyScalar(fire ? 1.6 : 1.3); slot++;
  }
  const glass = new MeshStandardMaterial({ color: new Color(0xe9f8ff), transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, depthWrite: false, envMapIntensity: 1.6 });
  const mats: Materials = { main: createMapMaterial(u), floor: createMapMaterial(u, floor), glass };
  const view = new MapViewImpl(def, theme, quality, atlas, u, mats, new Atmosphere(def, theme, u), contact, [floor.map]);
  await view.load();
  return view;
};
