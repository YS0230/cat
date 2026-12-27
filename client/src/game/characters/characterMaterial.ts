import { Color, CustomBlending, DoubleSide, MeshDepthMaterial, MeshStandardMaterial, OneFactor, RGBADepthPacking, Vector2, Vector3, Vector4, ZeroFactor, type Texture } from 'three';
import { FRAGMENT_COLOR, FRAGMENT_HEAD, FRAGMENT_LIGHT, SHADOW_VERTEX, VERTEX_BEGIN, VERTEX_HEAD } from './characterShader.ts';
import type { CharacterMeta } from './assets.ts';

export interface FaceLook {
  irisA: number; irisB: number;
  /** Second eye, for odd-eyed cats. */
  oddIris?: [number, number];
  rim: number; whisker: number; fuzz: number; fuzzColor: number;
  /** Pupil width ratio when contracted: 1 round, 0.3 slit. */
  slit: number;
  human?: boolean;
}

/** Shared by every character. */
export const characterDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
characterDepth.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _aux;').replace('#include <project_vertex>', SHADOW_VERTEX);
};
characterDepth.customProgramCacheKey = () => 'can-character-depth';

/** Expression inputs written by the animator every frame. */
export interface FaceState {
  lidL: number; lidR: number; lidLow: number; lidTilt: number;
  pupil: number; lookX: number; lookY: number;
  open: number; smile: number; mouthW: number; smirk: number; grit: number; tear: number; puff: number;
}

const uniformSet = () => ({
  uOpacity: { value: 1 }, uPuff: { value: 0 }, uPupil: { value: 0.5 }, uSlit: { value: 0.5 }, uFuzz: { value: 0.5 }, uHuman: { value: 0 },
  uTear: { value: 0 }, uGrit: { value: 0 }, uMouthR: { value: 0.03 }, uMouthC: { value: new Vector3() },
  uEyeC: { value: [new Vector3(), new Vector3()] }, uEyeX: { value: [new Vector3(), new Vector3()] }, uEyeY: { value: [new Vector3(), new Vector3()] },
  uEyeR: { value: [new Vector2(), new Vector2()] }, uLid: { value: [new Color(), new Color()] },
  uIrisA: { value: [new Color(), new Color()] }, uIrisB: { value: [new Color(), new Color()] }, uRim: { value: new Color() }, uFuzzColor: { value: new Color() }, uWhisker: { value: new Color() },
  uLids: { value: new Vector4() }, uLook: { value: new Vector2() }, uMouth: { value: new Vector4(0, 0, 1, 0) },
});

/**
 * One light instance per view, because the face is per character; texture and compiled program are shared.
 */
export class CharacterMaterial extends MeshStandardMaterial {
  readonly u = uniformSet();

  constructor(map: Texture, meta: CharacterMeta, look: FaceLook) {
    super({ map, roughness: 1, metalness: 0, side: DoubleSide, alphaToCoverage: true });
    // Coverage comes from fragment alpha, but the canvas must keep its own alpha or strand edges turn see-through.
    this.blending = CustomBlending;
    this.blendSrc = OneFactor;
    this.blendDst = ZeroFactor;
    this.blendSrcAlpha = ZeroFactor;
    this.blendDstAlpha = OneFactor;
    const u = this.u;
    meta.eyes.forEach((e, i) => {
      u.uEyeC.value[i]?.fromArray(e.c);
      u.uEyeX.value[i]?.fromArray(e.x);
      u.uEyeY.value[i]?.fromArray(e.y);
      u.uEyeR.value[i]?.fromArray(e.r);
      u.uLid.value[i]?.setStyle(e.lid);
    });
    u.uMouthC.value.fromArray(meta.mouth);
    u.uMouthR.value = meta.mouthR;
    const irises = [[look.irisA, look.irisB], look.oddIris ?? [look.irisA, look.irisB]] as const;
    irises.forEach(([a, b], i) => { u.uIrisA.value[i]?.setHex(a); u.uIrisB.value[i]?.setHex(b); });
    u.uRim.value.setHex(look.rim);
    u.uWhisker.value.setHex(look.whisker);
    u.uFuzzColor.value.setHex(look.fuzzColor);
    u.uFuzz.value = look.fuzz;
    u.uSlit.value = look.slit;
    u.uHuman.value = look.human ? 1 : 0;
    this.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_BEGIN}`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAGMENT_COLOR}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(cShine, 0.08);')
        // Cards and cloth use authored normals on both sides.
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
        .replace('#include <opaque_fragment>', `${FRAGMENT_LIGHT}\n#include <opaque_fragment>`);
    };
    this.customProgramCacheKey = () => 'can-character-1';
  }

  setFace(f: FaceState): void {
    const u = this.u;
    u.uLids.value.set(f.lidL, f.lidR, f.lidLow, f.lidTilt);
    u.uPupil.value = Math.min(1, Math.max(0, f.pupil));
    u.uLook.value.set(f.lookX, f.lookY);
    u.uMouth.value.set(Math.max(0, f.open), f.smile, f.mouthW, f.smirk);
    u.uGrit.value = f.grit;
    u.uTear.value = f.tear;
    u.uPuff.value = f.puff;
  }
}
