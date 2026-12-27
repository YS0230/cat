import { Sphere, Vector3 } from 'three';
import type { CatSkinId } from '@shared/types/index.ts';
import type { FaceLook } from './characterMaterial.ts';

/** Generous fixed bounds: cheaper than skinning them every frame and never culls a raised tail. */
export const CAT_BOUND = new Sphere(new Vector3(0, 0.3, 0), 0.85);
export const HUMAN_BOUND = new Sphere(new Vector3(0, 0.95, 0.1), 1.6);

const look = (irisA: number, irisB: number, rim: number, o: Partial<FaceLook> = {}): FaceLook => ({
  irisA, irisB, rim, whisker: 0xfffaf0, fuzz: 0.55, fuzzColor: 0xfff0dc, slit: 0.55, ...o,
});

export const CAT_LOOKS: Record<CatSkinId, FaceLook> = {
  orange: look(0x5f8f1e, 0xc9e04a, 0x5a2a10),
  white: look(0x1f78c8, 0x86d8ff, 0x7a5560, { oddIris: [0xd98a14, 0xffdc5a], whisker: 0xe8dfe0, fuzz: 0.35 }),
  black: look(0xe08a00, 0xffe23c, 0x0d0b12, { slit: 0.34, fuzz: 1.0, fuzzColor: 0x9a90d8, whisker: 0xb9b2c8 }),
  calico: look(0x4c8a3a, 0xb8dc6a, 0x3a2028),
  tabby: look(0x6e8f12, 0xdcee4e, 0x261910, { slit: 0.42 }),
  ragdoll: look(0x2468d8, 0x8ccbff, 0x3c2820, { fuzz: 0.7 }),
  british: look(0xc85a08, 0xffb03a, 0x2a3044, { fuzz: 0.7, fuzzColor: 0xe6eeff }),
  tuxedo: look(0x1f8f5a, 0x7df0a0, 0x0f0d14, { fuzz: 0.8, fuzzColor: 0xb0a8d0 }),
  siamese: look(0x1c62e0, 0x7fd0ff, 0x1c100c, { slit: 0.45 }),
  persian: look(0xb04c0c, 0xffa438, 0x5c3218, { fuzz: 0.8 }),
  cow: look(0xb08a08, 0xffe65a, 0x1c181f, { slit: 0.7 }),
  gray: look(0x3f8a6a, 0xa8ecc0, 0x1f1d24, { fuzz: 0.7, fuzzColor: 0xe4e0e8 }),
};

export const HUMAN_LOOK: FaceLook = look(0x2c6f4e, 0x78c98a, 0x5a2a1e, { human: true, slit: 1, fuzz: 0.35, fuzzColor: 0xffe2c4 });
