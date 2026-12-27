import { type BufferGeometry, LoadingManager, SRGBColorSpace, type SkinnedMesh, Sphere, type Texture, TextureLoader, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type V3 = [number, number, number];

/** Landmarks measured on the sculpt by tools/characters. */
export interface CharacterMeta {
  eyes: { c: V3; x: V3; y: V3; z: V3; r: V3; lid: string }[];
  mouth: V3; mouthR: number;
  bodyR: number;
  tris: number[];
}

export interface JointDef { name: string; parent: number; local: Vector3; world: Vector3 }

export interface CharacterAsset {
  lods: BufferGeometry[];
  joints: JointDef[];
  meta: CharacterMeta;
  map: Texture;
}

const manager = new LoadingManager();
const gltf = new GLTFLoader(manager);
const textures = new TextureLoader(manager);

export async function loadCharacter(base: string, bound: Sphere): Promise<CharacterAsset> {
  const [file, map] = await Promise.all([gltf.loadAsync(`${base}.glb`), textures.loadAsync(`${base}.webp`)]);
  map.colorSpace = SRGBColorSpace;
  // The baker writes v upwards, matching flipY.
  map.anisotropy = 4;
  const meshes: SkinnedMesh[] = [];
  file.scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh); });
  meshes.sort((a, b) => a.name.localeCompare(b.name));
  const first = meshes[0];
  if (!first) throw new Error(`No skinned mesh in ${base}`);
  const bones = first.skeleton.bones;
  const joints: JointDef[] = bones.map((b) => ({ name: b.name, parent: bones.findIndex((q) => q === b.parent), local: b.position.clone(), world: new Vector3() }));
  for (const j of joints) j.world.copy(j.local).add(joints[j.parent]?.world ?? new Vector3());
  const lods = meshes.map((m) => {
    m.geometry.boundingSphere = bound.clone();
    return m.geometry;
  });
  return { lods, joints, meta: file.scene.userData as CharacterMeta, map };
}
