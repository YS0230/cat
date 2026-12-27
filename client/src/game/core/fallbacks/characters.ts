import { BoxGeometry, CapsuleGeometry, Color, ConeGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, type BufferGeometry } from 'three';
import type { CatSkinId } from '@shared/types/index.ts';
import type { CharacterFactory, CharacterView } from '../../contracts.ts';

const COLORS: Record<CatSkinId, number> = {
  orange: 0xe8923a, white: 0xf6f1e7, black: 0x2b2a30, calico: 0xe0b48a, tabby: 0x9b7a55, ragdoll: 0xe9ddcb,
  british: 0x7f8da0, tuxedo: 0x3a3a44, siamese: 0xd9c3a3, persian: 0xf2dcc0, cow: 0xdddddd, gray: 0x8b8b92,
};
const geo: Record<'body' | 'head' | 'ear' | 'leg' | 'tail' | 'torso', BufferGeometry> = {
  body: new CapsuleGeometry(0.13, 0.28, 4, 10).rotateX(Math.PI / 2), head: new SphereGeometry(0.13, 14, 10),
  ear: new ConeGeometry(0.045, 0.09, 4), leg: new CapsuleGeometry(0.035, 0.14, 3, 6), tail: new CapsuleGeometry(0.025, 0.26, 3, 6),
  torso: new CapsuleGeometry(0.26, 0.75, 4, 12),
};

/** Blocky stand-ins that still animate from the shared input, so glue code can be judged without real models. */
function build(kind: 'cat' | 'human', skin: CatSkinId | null): CharacterView {
  const root = new Group(), rig = new Group();
  root.add(rig);
  const mat = new MeshStandardMaterial({ color: skin ? COLORS[skin] : 0x4f86c6, roughness: 0.8 });
  const skinMat = new MeshStandardMaterial({ color: 0xf1c7a0 });
  const add = (g: BufferGeometry, m: MeshStandardMaterial, x: number, y: number, z: number) => {
    const mesh = new Mesh(g, m);
    mesh.position.set(x, y, z); mesh.castShadow = true; rig.add(mesh);
    return mesh;
  };
  const legs: Mesh[] = [];
  if (kind === 'cat') {
    add(geo.body, mat, 0, 0.26, 0);
    add(geo.head, mat, 0, 0.42, 0.24);
    add(geo.ear, mat, -0.07, 0.55, 0.24); add(geo.ear, mat, 0.07, 0.55, 0.24);
    add(geo.tail, mat, 0, 0.42, -0.28).rotation.x = -0.4;
    for (const [x, z] of [[-0.08, 0.13], [0.08, 0.13], [-0.08, -0.13], [0.08, -0.13]] as const) legs.push(add(geo.leg, mat, x, 0.1, z));
  } else {
    add(geo.torso, mat, 0, 0.95, 0);
    add(geo.head, skinMat, 0, 1.52, 0.02).scale.setScalar(1.35);
    for (const x of [-0.12, 0.12]) { const l = add(geo.leg, new MeshStandardMaterial({ color: new Color(0x3b4a63) }), x, 0.25, 0); l.scale.set(2.4, 2, 2.4); legs.push(l); }
  }
  let phase = 0;
  return {
    root, kind, skin,
    update(dt, i) {
      phase += dt * (4 + i.speed * 5);
      const swing = Math.min(1, i.speed) * 0.7;
      legs.forEach((l, n) => { l.rotation.x = Math.sin(phase + (n === 0 || n === 3 ? 0 : Math.PI)) * swing; });
      const low = i.action === 'sleep' || i.action === 'hide' ? 0.55 : i.crouch || i.action === 'sneak' ? 0.75 : 1;
      rig.scale.y += (low - rig.scale.y) * Math.min(1, dt * 12);
      rig.rotation.x = i.action === 'sit' ? -0.45 : i.action === 'eat' ? 0.25 : i.grounded ? 0 : -i.vy * 0.05;
      rig.rotation.z = -i.turnRate * 0.03 + (i.action === 'caught' || i.action === 'slip' ? 1.3 : 0);
    },
    setLod() {},
    setOpacity(a) { mat.transparent = a < 0.99; mat.opacity = a; root.visible = a > 0.02; },
    dispose() { mat.dispose(); skinMat.dispose(); root.removeFromParent(); },
  };
}
export const characterFactory: CharacterFactory = {
  preload: () => Promise.resolve(),
  createCat: (skin) => build('cat', skin),
  createHuman: () => build('human', null),
};
