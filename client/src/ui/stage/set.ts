import {
  BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PlaneGeometry, RepeatWrapping, Scene, SRGBColorSpace, type BufferGeometry, type Material, type Texture,
} from 'three';

/** Same hues as styles/tokens.css, pre-compensated for ACES tone mapping. */
export const HUE = { wall: 0x2fae9b, line: '#25968a', floor: 0xffab52, rug: 0x2a9d8d, mango: 0xffa51c, milk: 0xfff6e6, bean: 0xff5f7e, blue: 0x3877d6, ink: 0x1f2a30 } as const;

/** Collects what a scene allocates, so leaving a screen frees all of it. */
export class Bin {
  private readonly items: (BufferGeometry | Material | Texture)[] = [];
  add<T extends BufferGeometry | Material | Texture>(x: T): T { this.items.push(x); return x; }
  mat(color: number, roughness = 0.75): MeshStandardMaterial { return this.add(new MeshStandardMaterial({ color, roughness })); }
  empty(): void { for (const x of this.items) x.dispose(); this.items.length = 0; }
}

/** Height lines of a police line-up, in centimetres because the suspects are cats. */
function chartTexture(): CanvasTexture {
  const c = document.createElement('canvas'), PX = 640;
  c.width = 1.5 * PX; c.height = 3 * PX;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#2fae9b';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = HUE.line;
  g.font = `800 ${0.062 * PX}px 'Cat GoRound', sans-serif`;
  for (let cm = 0; cm < 300; cm += 10) {
    const y = c.height - (cm / 100) * PX, bold = cm % 50 === 0;
    g.fillRect(0, y - (bold ? 5 : 2), c.width, bold ? 10 : 4);
    if (cm) g.fillText(String(cm), 0.72 * PX, y - 0.018 * PX);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** The line-up room every menu scene plays in. */
export function buildSet(scene: Scene, bin: Bin): void {
  const wallMap = bin.add(chartTexture());
  wallMap.repeat.set(16, 2);
  const wall = new Mesh(bin.add(new PlaneGeometry(24, 6)), bin.add(new MeshStandardMaterial({ map: wallMap, roughness: 0.95 })));
  wall.position.set(0, 3, -1.9);
  wall.receiveShadow = true;
  const floor = new Mesh(bin.add(new PlaneGeometry(24, 14)), bin.mat(HUE.floor, 0.85));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = 5.1;
  floor.receiveShadow = true;
  const skirting = new Mesh(bin.add(new BoxGeometry(24, 0.13, 0.05)), bin.mat(HUE.milk));
  skirting.position.set(0, 0.065, -1.87);
  skirting.receiveShadow = true;
  const sun = new DirectionalLight(0xfff2dc, 2.7);
  sun.position.set(-2.6, 5.2, 4.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -4.2, right: 4.2, top: 3.4, bottom: -3.4, near: 0.5, far: 14 });
  scene.background = new Color(HUE.wall);
  scene.add(wall, floor, skirting, sun, sun.target, new HemisphereLight(0xf2fff9, 0xe8a860, 1.7));
}

export function disc(bin: Bin, radius: number, color: number): Mesh {
  const m = new Mesh(bin.add(new CircleGeometry(radius, 64)), bin.mat(color, 0.9));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  m.receiveShadow = true;
  return m;
}

/** A drum with a lighter lid, used as podium step. */
export function drum(bin: Bin, radius: number, height: number, color: number): Group {
  const g = new Group();
  const side = new Mesh(bin.add(new CylinderGeometry(radius, radius * 1.05, height - 0.05, 56)), bin.mat(color));
  side.position.y = (height - 0.05) / 2;
  const lid = new Mesh(bin.add(new CylinderGeometry(radius + 0.04, radius + 0.04, 0.06, 56)), bin.mat(HUE.milk));
  lid.position.y = height - 0.03;
  for (const m of [side, lid]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return g;
}
