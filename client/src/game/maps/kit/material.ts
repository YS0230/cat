import { Color, DataTexture, FrontSide, MeshStandardMaterial, NoColorSpace, Vector3, Vector4, type DataArrayTexture, type IUniform, type Texture } from 'three';
import type { Quality } from '../../contracts.ts';

const MAX_WINDOWS = 8, MAX_GLOWS = 8;

/** Values shared by all map materials. */
export interface MapUniforms {
  uPatterns: IUniform<DataArrayTexture>;
  uAtlas: IUniform<Texture>;
  /** R: occlusion at floor level, G: on raised decks. */
  uGroundAO: IUniform<Texture>;
  /** minX, minZ, 1/width, 1/depth */
  uRoom: IUniform<Vector4>;
  uDeckY: IUniform<number>;
  uCeil: IUniform<number>;
  /** Toward the sun. */
  uSun: IUniform<Vector3>;
  /** centre along the wall, centre y, half width, half height */
  uWinRect: IUniform<Vector4[]>;
  /** x: 0 = wall at constant x, 1 = constant z; y: wall coordinate; z: panes across; w: 1 = used */
  uWinWall: IUniform<Vector4[]>;
  /** xyz, radius */
  uGlow: IUniform<Vector4[]>;
  uGlowColor: IUniform<Color[]>;
  uTime: IUniform<number>;
}

export function makeUniforms(patterns: DataArrayTexture, atlas: Texture): MapUniforms {
  const white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.colorSpace = NoColorSpace; white.needsUpdate = true;
  return {
    uPatterns: { value: patterns }, uAtlas: { value: atlas }, uGroundAO: { value: white },
    uRoom: { value: new Vector4(0, 0, 1, 1) }, uDeckY: { value: 0.28 }, uCeil: { value: 99 }, uSun: { value: new Vector3(0, 1, 0) },
    uWinRect: { value: Array.from({ length: MAX_WINDOWS }, () => new Vector4()) },
    uWinWall: { value: Array.from({ length: MAX_WINDOWS }, () => new Vector4()) },
    uGlow: { value: Array.from({ length: MAX_GLOWS }, () => new Vector4(0, -99, 0, 1)) },
    uGlowColor: { value: Array.from({ length: MAX_GLOWS }, () => new Color(0)) },
    uTime: { value: 0 },
  };
}

const VERT_PARS = /* glsl */`
attribute vec4 surf;
flat varying vec4 vSurf;
varying vec2 vPUv;
varying vec3 vWPos;
void main() {`;

const VERT_MAIN = /* glsl */`
#include <project_vertex>
{
  vec4 wp = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    wp = batchingMatrix * wp;
  #endif
  vWPos = ( modelMatrix * wp ).xyz;
}
vSurf = surf; vPUv = uv;`;

const FRAG_PARS = /* glsl */`
flat varying vec4 vSurf;
varying vec2 vPUv;
varying vec3 vWPos;
uniform mediump sampler2DArray uPatterns;
uniform sampler2D uAtlas;
uniform sampler2D uGroundAO;
uniform vec4 uRoom;
uniform float uDeckY, uCeil, uTime;
uniform vec3 uSun;
uniform vec4 uWinRect[ ${MAX_WINDOWS} ];
uniform vec4 uWinWall[ ${MAX_WINDOWS} ];
uniform vec4 uGlow[ ${MAX_GLOWS} ];
uniform vec3 uGlowColor[ ${MAX_GLOWS} ];
#ifdef FLOOR_MAP
  uniform sampler2D uFloorMap;
  uniform vec2 uFloorScale;
#endif
// How much of the sun reaches p through a window: follow the ray to the wall and test the panes.
float sunThroughWindows( vec3 p ) {
  float lit = 0.0;
  for ( int i = 0; i < ${MAX_WINDOWS}; i ++ ) {
    vec4 w = uWinWall[ i ], r = uWinRect[ i ];
    if ( w.w < 0.5 ) break;
    float o = w.x < 0.5 ? p.x : p.z, d = w.x < 0.5 ? uSun.x : uSun.z;
    float t = ( w.y - o ) / d;
    if ( t <= 0.0 ) continue;
    vec3 h = p + uSun * t;
    vec2 q = vec2( ( w.x < 0.5 ? h.z : h.x ) - r.x, h.y - r.y );
    float soft = 0.02 + t * 0.012;
    vec2 e = smoothstep( vec2( -soft ), vec2( soft ), r.zw - abs( q ) );
    float bar = r.z * 2.0 / w.z, bx = abs( fract( q.x / bar + 0.5 * mod( w.z, 2.0 ) ) - 0.5 );
    float m = smoothstep( 0.03 - soft, 0.03 + soft, ( 0.5 - bx ) * bar ) * smoothstep( 0.025 - soft, 0.025 + soft, abs( q.y - r.w * 0.35 ) );
    lit += e.x * e.y * mix( 0.45, 1.0, m );
  }
  return min( lit, 1.0 );
}
void main() {`;

const FRAG_COLOR = /* glsl */`
#include <color_fragment>
if ( cameraPosition.y > uCeil && vWPos.y > uCeil - 0.55 ) discard;
int layer = int( vSurf.z * 255.0 + 0.5 );
float detail = 0.5;
{
  vec2 gx = dFdx( vPUv ), gy = dFdy( vPUv );
  if ( layer == 255 ) diffuseColor.rgb *= textureGrad( uAtlas, vPUv, gx, gy ).rgb;
  #ifndef LOW_DETAIL
  else if ( layer > 0 ) { detail = textureGrad( uPatterns, vec3( vPUv, float( layer - 1 ) ), gx, gy ).r; diffuseColor.rgb *= detail * 2.0; }
  #endif
}
#ifdef FLOOR_MAP
  diffuseColor.rgb *= texture2D( uFloorMap, vWPos.xz * uFloorScale ).rgb;
  #ifndef LOW_DETAIL
    // Large soft variation hides the tiling.
    diffuseColor.rgb *= 0.86 + 0.28 * textureLod( uPatterns, vec3( vWPos.xz * 0.043, 4.0 ), 4.0 ).r;
  #endif
#endif
{
  vec4 g = textureLod( uGroundAO, ( vWPos.xz - uRoom.xy ) * uRoom.zw, 0.0 );
  float onFloor = 1.0 - smoothstep( 0.02, 0.07, vWPos.y ), onDeck = 1.0 - smoothstep( 0.02, 0.07, abs( vWPos.y - uDeckY ) );
  float a = mix( 1.0, g.r, onFloor ) * mix( 1.0, g.g, onDeck );
  diffuseColor.rgb *= pow( vec3( a ), vec3( 0.85, 1.0, 1.08 ) );
}`;

const FRAG_LIGHTS = /* glsl */`
#include <lights_fragment_end>
{
  #ifndef LOW_DETAIL
    float sun = sunThroughWindows( vWPos );
    vec3 tint = mix( vec3( 0.6, 0.62, 0.7 ), vec3( 2.5, 2.1, 1.55 ), sun );
    reflectedLight.directDiffuse *= tint; reflectedLight.directSpecular *= tint;
    float rim = pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 3.0 );
    // Fabrics (weave, plush) catch light at grazing angles.
    if ( layer == 2 || layer == 3 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * 0.4;
    for ( int i = 0; i < ${MAX_GLOWS}; i ++ ) {
      vec3 to = uGlow[ i ].xyz - vWPos; float d = length( to );
      float att = max( 0.0, 1.0 - d / uGlow[ i ].w );
      if ( att > 0.0 ) reflectedLight.directDiffuse += material.diffuseColor * uGlowColor[ i ] * att * att * ( 0.45 + 0.55 * max( 0.0, dot( normal, ( viewMatrix * vec4( to / d, 0.0 ) ).xyz ) ) );
    }
  #endif
  // Screens and lamps. Strength 1 is well above white so bloom picks it up.
  float flick = vSurf.w > 0.97 ? 0.9 + 0.1 * sin( uTime * 9.0 + sin( uTime * 23.0 ) * 2.0 ) : 1.0;
  totalEmissiveRadiance += diffuseColor.rgb * vSurf.w * 2.2 * flick;
}`;

export interface FloorTexture { map: Texture; tile: number }

/** Standard PBR material driven by per-vertex surface data. */
export function createMapMaterial(u: MapUniforms, floor?: FloorTexture): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, side: FrontSide, envMapIntensity: 1 });
  const extra: Record<string, IUniform> = floor ? { uFloorMap: { value: floor.map }, uFloorScale: { value: { x: 1 / floor.tile, y: 1 / floor.tile } } } : {};
  if (floor) m.defines!.FLOOR_MAP = '';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, extra);
    s.vertexShader = s.vertexShader.replace('void main() {', VERT_PARS).replace('#include <project_vertex>', VERT_MAIN);
    s.fragmentShader = s.fragmentShader.replace('void main() {', FRAG_PARS)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( vSurf.x + ( 0.5 - detail ) * 0.3, 0.05, 1.0 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <lights_fragment_end>', FRAG_LIGHTS);
  };
  m.customProgramCacheKey = () => 'cat-map-uber';
  return m;
}

export function setMaterialQuality(m: MeshStandardMaterial, q: Quality): void {
  const low = q === 'low', had = 'LOW_DETAIL' in m.defines!;
  if (low === had) return;
  if (low) m.defines!.LOW_DETAIL = ''; else delete m.defines!.LOW_DETAIL;
  m.needsUpdate = true;
}
